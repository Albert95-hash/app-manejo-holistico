// SPEC 3.2 paso 3 — Composición del rodeo por mes. Cada fila: categoría, estado fisiológico,
// cabezas y peso promedio; el EV unitario sale de la tabla de equivalencias (CM-04) y se puede
// corregir a mano. Un mes sin composición propia usa la del anterior (CM-06).
import { useEffect, useMemo, useState } from 'react'
import { vigentes } from '../../../datos/registros'
import type { EquivalenciaEV } from '../../../motor/tipos'
import { aTexto, leerDecimal, nombreMes, num } from '../../formato'
import type { ContextoPlan } from '../../servicios/contexto'
import {
  completarEv,
  corregirEv,
  ACLARACION_ESTADO,
  estadosConocidos,
  filasDelMes,
  guardarMes,
  igualarAlAnterior,
  mesesDelPlan,
  mesQueRige,
  totalesMes,
  type FilaEditable,
} from '../../servicios/rodeo'
import { useHolos } from '../estado'
import { Cerrar, Mas } from '../iconos'

interface Renglon {
  fila: FilaEditable
  cantidad: string
  peso: string
  ev: string
}

const renglon = (f: FilaEditable): Renglon => ({ fila: f, cantidad: String(f.cantidad), peso: aTexto(f.peso_promedio_kg), ev: f.ev_manual ? aTexto(f.ev_unitario) : '' })

export function EditorRodeo({ ctx, irATabla }: { ctx: ContextoPlan; irATabla: () => void }) {
  const { db, instante, recargar } = useHolos()
  const meses = useMemo(() => mesesDelPlan(ctx.plan), [ctx.plan])
  const mesHoy = instante.fecha.slice(0, 7)
  const [mes, setMes] = useState(meses.includes(mesHoy) ? mesHoy : meses[0])
  const [tabla, setTabla] = useState<EquivalenciaEV[]>([])
  const [renglones, setRenglones] = useState<Renglon[] | null>(null)
  const [hastaElFin, setHastaElFin] = useState(false)
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

  useEffect(() => {
    void vigentes(db.equivalencias).then(setTabla)
  }, [db])

  const ordenCat = (id: string) => ctx.categorias.find((c) => c.id === id)?.orden ?? 999
  const guardado = filasDelMes(ctx.composicion, mes)
  const delMes = { ...guardado, filas: [...guardado.filas].sort((a, b) => ordenCat(a.categoria_id) - ordenCat(b.categoria_id) || a.estado_fisiologico.localeCompare(b.estado_fisiologico, 'es')) }
  const editando = renglones !== null
  const actuales = renglones ?? delMes.filas.map(renglon)
  const filas = actuales.map((r) => r.fila)
  const totales = totalesMes(filas)
  const estados = estadosConocidos(tabla)
  const categorias = [...ctx.categorias].sort((a, b) => a.orden - b.orden)

  const cambiar = (i: number, r: Renglon) => {
    const nuevos = [...actuales]
    nuevos[i] = r
    setRenglones(nuevos)
    setMensaje(null)
  }
  const recalcular = (r: Renglon, cambios: Partial<FilaEditable>): Renglon => ({ ...r, fila: completarEv(tabla, { ...r.fila, ...cambios }) })

  const agregar = () => {
    const ultima = filas[filas.length - 1]
    const fila = completarEv(tabla, {
      categoria_id: ultima?.categoria_id ?? categorias[0]?.id ?? '',
      estado_fisiologico: 'mantenimiento',
      cantidad: 0,
      peso_promedio_kg: ultima?.peso_promedio_kg ?? 0,
      ev_unitario: null,
      ev_manual: false,
    })
    setRenglones([...actuales, { ...renglon(fila), cantidad: '', peso: ultima ? aTexto(ultima.peso_promedio_kg) : '' }])
  }

  const elegirMes = (m: string) => {
    if (editando && !confirm('Hay cambios sin guardar en este mes. ¿Descartarlos?')) return
    setMes(m)
    setRenglones(null)
    setHastaElFin(false)
    setMensaje(null)
  }

  const guardar = async () => {
    try {
      await guardarMes(db, ctx.plan.id, mes, filas, { hastaElFin })
      await recargar()
      setRenglones(null)
      setHastaElFin(false)
      setMensaje({ tipo: 'ok', texto: `Rodeo de ${nombreMes(mes)} guardado${hastaElFin ? ' y aplicado a los meses siguientes' : ''}.` })
    } catch (e) {
      setMensaje({ tipo: 'error', texto: (e as Error).message })
    }
  }

  const igualar = async () => {
    try {
      await igualarAlAnterior(db, ctx.plan.id, mes)
      await recargar()
      setRenglones(null)
      setMensaje({ tipo: 'ok', texto: `${nombreMes(mes)} vuelve a usar el rodeo del mes anterior.` })
    } catch (e) {
      setMensaje({ tipo: 'error', texto: (e as Error).message })
    }
  }

  return (
    <div className="seccion">
      <div className="meses" role="group" aria-label="Mes">
        {meses.map((m) => {
          const origen = mesQueRige(ctx.composicion, m)
          const r = totalesMes(filasDelMes(ctx.composicion, m).filas)
          return (
            <button key={m} aria-pressed={m === mes} onClick={() => elegirMes(m)}>
              <strong>{nombreMes(m, true)}</strong>
              <small>{origen === null ? 'sin cargar' : origen === m ? `${r.cabezas} cab · ${num(r.ev, 1)} EV` : `igual a ${nombreMes(origen, true)}`}</small>
            </button>
          )
        })}
      </div>

      <div className="secundario">
        {delMes.propio
          ? `Rodeo cargado para ${nombreMes(mes)}.`
          : delMes.mes_origen
            ? `${nombreMes(mes)} no tiene rodeo propio: usa el de ${nombreMes(delMes.mes_origen)}. Si lo cambiás, se guarda para este mes y los siguientes que no tengan el suyo.`
            : `Todavía no hay rodeo cargado. Lo que cargues en ${nombreMes(mes)} vale también para los meses siguientes.`}
      </div>

      <div className="filas-rodeo">
        {actuales.map((r, i) => {
          const desdeTabla = !r.fila.ev_manual && r.fila.ev_unitario !== null
          return (
            <div key={i} className="fila-rodeo">
              <label className="campo">
                Categoría
                <select value={r.fila.categoria_id} onChange={(e) => cambiar(i, recalcular(r, { categoria_id: e.target.value }))}>
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label className="campo">
                Estado
                <input list="estados-fisiologicos" value={r.fila.estado_fisiologico} onChange={(e) => cambiar(i, recalcular(r, { estado_fisiologico: e.target.value }))} />
              </label>
              <label className="campo">
                Cabezas
                <input
                  inputMode="numeric"
                  value={r.cantidad}
                  onChange={(e) => {
                    const n = leerDecimal(e.target.value)
                    cambiar(i, { ...r, cantidad: e.target.value, fila: { ...r.fila, cantidad: n ?? NaN } })
                  }}
                />
              </label>
              <label className="campo">
                Peso promedio (kg)
                <input
                  inputMode="decimal"
                  value={r.peso}
                  onChange={(e) => cambiar(i, { ...recalcular(r, { peso_promedio_kg: leerDecimal(e.target.value) ?? 0 }), peso: e.target.value })}
                />
              </label>
              <label className="campo">
                EV unitario
                <input
                  inputMode="decimal"
                  value={r.ev}
                  placeholder={desdeTabla ? num(r.fila.ev_unitario, 3) : 'cargar'}
                  className={r.fila.ev_unitario === null ? 'falta' : undefined}
                  onChange={(e) => cambiar(i, { ...r, ev: e.target.value, fila: corregirEv(tabla, r.fila, leerDecimal(e.target.value)) })}
                />
                <small className="secundario">
                  {r.fila.ev_unitario === null ? 'No está en la tabla: cargalo a mano' : desdeTabla ? 'De la tabla (CM-04)' : 'Cargado a mano'}
                </small>
              </label>
              <div className="campo">
                EV
                <div className="valor-calculado">{num(Number.isFinite(r.fila.cantidad) ? r.fila.cantidad * (r.fila.ev_unitario ?? 0) : null, 2)}</div>
              </div>
              <button
                className="boton boton-icono quitar"
                aria-label="Quitar fila"
                onClick={() => {
                  setRenglones(actuales.filter((_, j) => j !== i))
                  setMensaje(null)
                }}
              >
                <Cerrar />
              </button>
            </div>
          )
        })}
      </div>
      <datalist id="estados-fisiologicos">
        {estados.map((e) => (
          <option key={e} value={e} label={ACLARACION_ESTADO[e] ? `${e} (${ACLARACION_ESTADO[e]})` : e} />
        ))}
      </datalist>

      <div className="entre">
        <button className="boton" onClick={agregar}>
          <Mas /> Agregar categoría
        </button>
        <div className="numero">
          <strong>{Number.isFinite(totales.cabezas) ? totales.cabezas : '—'}</strong> cabezas · <strong>{num(totales.ev, 2)}</strong> EV
        </div>
      </div>

      {editando && (
        <div className="seccion">
          <label className="check-texto">
            <input type="checkbox" checked={hastaElFin} onChange={(e) => setHastaElFin(e.target.checked)} />
            Aplicar también a los meses siguientes (reemplaza lo que tengan cargado)
          </label>
          <div className="acciones">
            <button className="boton boton-principal" onClick={guardar}>
              Guardar rodeo de {nombreMes(mes)}
            </button>
            <button
              className="boton"
              onClick={() => {
                setRenglones(null)
                setMensaje(null)
              }}
            >
              Descartar cambios
            </button>
          </div>
        </div>
      )}
      {!editando && delMes.propio && ctx.composicion.some((c) => c.mes < mes) && (
        <button className="boton" onClick={igualar}>
          Usar el rodeo del mes anterior en {nombreMes(mes)}
        </button>
      )}
      {mensaje && <div className={mensaje.tipo === 'ok' ? 'aviso-ok' : 'error'}>{mensaje.texto}</div>}
      <div className="secundario">
        La tabla de equivalencias es una sola para toda la app.{' '}
        <button className="enlace" onClick={irATabla}>
          Ver o editar la tabla de equivalencias
        </button>
      </div>
    </div>
  )
}

// SPEC 3.2 — Planificación abierta: datos del plan, potreros (incluir, calidad y orden), rodeo,
// resultado (tabla PA con la fórmula de cada número al tocarlo) y calendario. Los números se
// recalculan al instante; "Guardar" replanifica conservando lo ya ocurrido (CA-06).
import { useMemo, useState } from 'react'
import { diasPlan, superficiePotrero } from '../../../motor/comunes'
import type { FilaPlanAbierto, ResultadoPlanAbierto } from '../../../motor/planAbierto'
import type { ModoRecuperacion, PeriodoCalculado } from '../../../motor/tipos'
import { fechaLarga, num, numFijo } from '../../formato'
import { periodosMotor, type FilaPlan } from '../../servicios/contexto'
import {
  calcularReprogramacion,
  calcularTabla,
  guardarPlanAbierto,
  movimientoAbierto,
  resumenRodeo,
  type DatosPlanAbierto,
} from '../../servicios/plan'
import { Calendario } from '../componentes/Calendario'
import { EditorEventos, MuestraTrazo } from '../componentes/EditorEventos'
import { eventosEntre, TIPOS_EVENTO } from '../../servicios/eventos'
import { EditorRodeo } from '../componentes/EditorRodeo'
import { activar } from '../../servicios/campos'
import { useHolos } from '../estado'
import { Abajo, Arriba, Cerrar, Mas, Menos } from '../iconos'

interface Item {
  pp_id: string
  incluido: boolean
  calidad: number | null
  /** Tomar la superficie actual del potrero (cambió en el mapa o en Campos). */
  nueva_sup?: boolean
}

type Celda = { potrero_id: string; campo: 'f' | 'tp_min' | 'tp_max' | 'rec_min' | 'rec_max' } | { potrero_id: null; campo: 'vuelta_min' | 'vuelta_max' | 'pp' }

export function PlanPantalla({ irATabla }: { irATabla: () => void }) {
  const { db, ctx, instante, recargar } = useHolos()
  const inicialDatos = (): DatosPlanAbierto =>
    ctx
      ? {
          nombre: ctx.plan.nombre,
          fecha_inicio: ctx.plan.fecha_inicio,
          fecha_fin: ctx.plan.fecha_fin,
          tr_min_dias: ctx.plan.tr_min_dias,
          tr_max_dias: ctx.plan.tr_max_dias,
          modo_recuperacion: ctx.plan.modo_recuperacion ?? 'garantizada',
          vueltas_rapidas: ctx.plan.vueltas_rapidas ?? 1,
        }
      : ({} as DatosPlanAbierto)
  const inicialItems = (): Item[] => (ctx ? ctx.filas.map((f) => ({ pp_id: f.pp.id, incluido: f.pp.incluido, calidad: f.pp.calidad })) : [])
  const [datos, setDatos] = useState<DatosPlanAbierto>(inicialDatos)
  const [items, setItems] = useState<Item[]>(inicialItems)
  const [celda, setCelda] = useState<Celda | null>(null)
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const [eventoEditado, setEventoEditado] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  // Filas del plan con los cambios sin guardar aplicados (orden = posición entre los incluidos).
  const filas: FilaPlan[] = useMemo(() => {
    if (!ctx) return []
    let orden = 0
    return items.flatMap((it, i) => {
      const f = ctx.filas.find((x) => x.pp.id === it.pp_id)
      if (!f) return []
      const superficie_ha = it.nueva_sup ? (superficiePotrero(f.potrero) ?? f.pp.superficie_ha) : f.pp.superficie_ha
      return [{ ...f, pp: { ...f.pp, incluido: it.incluido, calidad: it.calidad, superficie_ha, orden: it.incluido ? ++orden : 1000 + i } }]
    })
  }, [ctx, items])

  const sucio = useMemo(() => {
    if (!ctx) return false
    const d0 = inicialDatos()
    const i0 = inicialItems()
    return JSON.stringify(d0) !== JSON.stringify(datos) || JSON.stringify(i0) !== JSON.stringify(items)
  }, [ctx, datos, items])

  const calculo = useMemo((): { tabla: ResultadoPlanAbierto | null; error: string | null } => {
    try {
      return { tabla: calcularTabla(datos, filas), error: null }
    } catch (e) {
      return { tabla: null, error: (e as Error).message }
    }
  }, [datos, filas])

  const vistaCalendario = useMemo((): PeriodoCalculado[] => {
    if (!ctx) return []
    if (!sucio) return periodosMotor(ctx)
    if (!calculo.tabla) return []
    try {
      return calcularReprogramacion({ ...ctx, plan: { ...ctx.plan, ...datos }, filas }, datos, calculo.tabla).periodos
    } catch {
      return []
    }
  }, [ctx, sucio, calculo.tabla, datos, filas])

  if (!ctx) return null
  const tabla = calculo.tabla
  const resumen = resumenRodeo(ctx, filas, instante.fecha >= datos.fecha_inicio ? instante.fecha : datos.fecha_inicio)
  const abierto = movimientoAbierto(ctx)

  const mover = (i: number, d: -1 | 1) => {
    const j = i + d
    if (j < 0 || j >= items.length || !items[j].incluido) return
    const nuevo = [...items]
    ;[nuevo[i], nuevo[j]] = [nuevo[j], nuevo[i]]
    setItems(nuevo)
  }
  const cambiarItem = (i: number, cambio: Partial<Item>) => {
    let nuevo = items.map((it, k) => (k === i ? { ...it, ...cambio } : it))
    // Los incluidos quedan arriba, en su orden; los excluidos abajo.
    nuevo = [...nuevo.filter((x) => x.incluido), ...nuevo.filter((x) => !x.incluido)]
    setItems(nuevo)
  }

  const guardar = async () => {
    if (abierto && !confirm('Se replanifica el calendario desde la salida prevista del potrero actual. Lo que ya pasó no cambia. ¿Guardar?')) return
    setGuardando(true)
    setMensaje(null)
    try {
      await guardarPlanAbierto(db, ctx, datos, items.map((it) => ({ plan_potrero_id: it.pp_id, incluido: it.incluido, calidad: it.calidad, actualizar_superficie: it.nueva_sup })))
      await recargar()
      setMensaje({ tipo: 'ok', texto: 'Plan guardado y calendario actualizado.' })
    } catch (e) {
      setMensaje({ tipo: 'error', texto: `No se pudo guardar: ${(e as Error).message}.` })
    } finally {
      setGuardando(false)
    }
  }
  const descartar = () => {
    setDatos(inicialDatos())
    setItems(inicialItems())
    setMensaje(null)
  }

  const nombreDe = (id: string) => filas.find((f) => f.potrero.id === id)?.potrero.nombre ?? id
  const incl = filas.filter((f) => f.pp.incluido)

  return (
    <div className="plan">
      <section className="panel seccion">
        <header>
          <h2>1. Datos del plan abierto</h2>
          <span className="secundario">Estado: {ctx.plan.estado} · calendario versión {ctx.plan.version_calendario}</span>
        </header>
        {ctx.plan.estado === 'borrador' && (
          <div className="alerta">
            <div>
              Este plan está en <strong>borrador</strong>: ajustalo y, cuando esté listo, activalo. Mientras tanto ya podés mover el rodeo en él.
            </div>
            <button
              className="boton boton-principal"
              onClick={async () => {
                try {
                  await activar(db, ctx.plan.id)
                  await recargar()
                  setMensaje({ tipo: 'ok', texto: 'Plan activado.' })
                } catch (e) {
                  setMensaje({ tipo: 'error', texto: (e as Error).message })
                }
              }}
            >
              Activar plan
            </button>
          </div>
        )}
        <div className="formulario">
          <label className="campo">
            Nombre
            <input value={datos.nombre} onChange={(e) => setDatos({ ...datos, nombre: e.target.value })} />
          </label>
          <label className="campo">
            Inicio
            <input type="date" value={datos.fecha_inicio} onChange={(e) => setDatos({ ...datos, fecha_inicio: e.target.value })} />
          </label>
          <label className="campo">
            Fin
            <input type="date" value={datos.fecha_fin} onChange={(e) => setDatos({ ...datos, fecha_fin: e.target.value })} />
          </label>
          <div className="campo">
            Días del plan (CM-01)
            <div className="dato">
              <span className="valor">{datos.fecha_inicio <= datos.fecha_fin ? diasPlan(datos.fecha_inicio, datos.fecha_fin) : '—'}</span>
            </div>
          </div>
          <Paso nombre="TR mínimo (días)" valor={datos.tr_min_dias ?? 0} cambiar={(v) => setDatos({ ...datos, tr_min_dias: v })} paso={5} min={1} />
          <Paso nombre="TR máximo (días)" valor={datos.tr_max_dias ?? 0} cambiar={(v) => setDatos({ ...datos, tr_max_dias: v })} paso={5} min={1} />
          <Paso nombre="Vueltas cortas (PA-10)" valor={datos.vueltas_rapidas ?? 1} cambiar={(v) => setDatos({ ...datos, vueltas_rapidas: v })} min={0} />
          <div className="campo">
            Modo de recuperación
            <div className="segmentado" role="group" aria-label="Modo de recuperación">
              {(['garantizada', 'curso'] as ModoRecuperacion[]).map((m) => (
                <button key={m} aria-pressed={datos.modo_recuperacion === m} onClick={() => setDatos({ ...datos, modo_recuperacion: m })}>
                  {m === 'garantizada' ? 'Garantizada' : 'En curso'}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="secundario">
          Las primeras {datos.vueltas_rapidas ?? 1} vueltas son cortas (TP mínimo, descanso de {datos.tr_min_dias} días); las siguientes, largas (TP
          máximo, descanso de {datos.tr_max_dias} días).
        </div>
      </section>

      <section className="panel seccion">
        <header>
          <h2>2. Potreros y secuencia</h2>
          <span className="secundario">
            {incl.length} incluidos · {num(incl.reduce((s, f) => s + f.pp.superficie_ha, 0))} ha
          </span>
        </header>
        <AvisoSuperficies ctx={ctx} items={items} marcar={(ids) => setItems(items.map((it) => (ids.includes(it.pp_id) ? { ...it, nueva_sup: true } : it)))} />
        <div className="secundario">Tildá los que entran, ajustá la calidad (1 a 10) y ordená la secuencia con las flechas. Los números de abajo cambian al instante.</div>
        <div className="seccion" style={{ gap: 6 }}>
          {items.map((it, i) => {
            const f = filas[i]
            return (
              <div key={it.pp_id} className="potrero-plan" data-incluido={it.incluido}>
                <div className="orden">{it.incluido ? f.pp.orden : '–'}</div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 48 }}>
                  <input type="checkbox" className="check" checked={it.incluido} onChange={(e) => cambiarItem(i, { incluido: e.target.checked, calidad: it.calidad ?? 5 })} />
                  <span>
                    <strong>{f.potrero.nombre}</strong>
                    <br />
                    <span className="secundario">{numFijo(f.pp.superficie_ha)} ha</span>
                  </span>
                </label>
                <div className="paso" aria-label={`Calidad de ${f.potrero.nombre}`}>
                  <button className="boton boton-icono" aria-label="Bajar calidad" disabled={!it.incluido || (it.calidad ?? 1) <= 1} onClick={() => cambiarItem(i, { calidad: (it.calidad ?? 1) - 1 })}>
                    <Menos />
                  </button>
                  <span className="valor">{it.calidad ?? '—'}</span>
                  <button className="boton boton-icono" aria-label="Subir calidad" disabled={!it.incluido || (it.calidad ?? 10) >= 10} onClick={() => cambiarItem(i, { calidad: (it.calidad ?? 0) + 1 })}>
                    <Mas />
                  </button>
                </div>
                <div className="paso">
                  <button className="boton boton-icono" aria-label="Subir en la secuencia" disabled={!it.incluido || i === 0} onClick={() => mover(i, -1)}>
                    <Arriba />
                  </button>
                  <button className="boton boton-icono" aria-label="Bajar en la secuencia" disabled={!it.incluido || !items[i + 1]?.incluido} onClick={() => mover(i, 1)}>
                    <Abajo />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section className="panel seccion">
        <header>
          <h2>3. Rodeo {ctx.rodeo?.nombre}</h2>
          <span className="secundario">Composición por mes · se guarda aparte del plan</span>
        </header>
        <EditorRodeo ctx={ctx} irATabla={irATabla} />
      </section>

      <section className="panel seccion">
        <header>
          <h2>4. Resultado</h2>
          <span className="secundario">Tocá un número subrayado para ver la fórmula</span>
        </header>
        {calculo.error && <div className="error">No se puede calcular: {calculo.error}.</div>}
        {tabla && (
          <>
            <div className="datos-grid">
              <button className="dato" onClick={() => setCelda({ potrero_id: null, campo: 'vuelta_min' })}>
                <div className="secundario">Vuelta corta</div>
                <div className="valor">
                  {num(tabla.vuelta_min_redondeada, 1)} <small>d</small>
                </div>
              </button>
              <button className="dato" onClick={() => setCelda({ potrero_id: null, campo: 'vuelta_max' })}>
                <div className="secundario">Vuelta larga</div>
                <div className="valor">
                  {num(tabla.vuelta_max_redondeada, 1)} <small>d</small>
                </div>
              </button>
              <div className="dato">
                <div className="secundario">Carga (CM-07)</div>
                <div className="valor">
                  {num(resumen.carga)} <small>EV/ha</small>
                </div>
              </div>
              <div className="dato">
                <div className="secundario">Densidad máx.</div>
                <div className="valor">
                  {num(resumen.densidad_max)} <small>EV/ha</small>
                </div>
              </div>
              <div className="dato">
                <div className="secundario">Densidad mín.</div>
                <div className="valor">
                  {num(resumen.densidad_min)} <small>EV/ha</small>
                </div>
              </div>
              <button className="dato" onClick={() => setCelda({ potrero_id: null, campo: 'pp' })}>
                <div className="secundario">PP mín / máx</div>
                <div className="valor">
                  {num(tabla.pp_min, 1)} / {num(tabla.pp_max, 1)} <small>d</small>
                </div>
              </button>
            </div>
            {celda && (
              <div className="formula" role="status">
                <span>{formula(celda, tabla, datos)}</span>
                <button className="boton boton-icono" aria-label="Cerrar fórmula" onClick={() => setCelda(null)}>
                  <Cerrar />
                </button>
              </div>
            )}
            <div className="tabla-caja">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th className="texto">Potrero</th>
                    <th>ha</th>
                    <th>Cal.</th>
                    <th>Factor</th>
                    <th>TP mín</th>
                    <th>TP máx</th>
                    <th>Desc. mín</th>
                    <th>Desc. máx</th>
                  </tr>
                </thead>
                <tbody>
                  {tabla.filas.map((f) => (
                    <tr key={f.potrero_id}>
                      <td>{f.orden}</td>
                      <td className="texto">{f.nombre}</td>
                      <td>{numFijo(f.superficie_ha)}</td>
                      <td>{f.calidad}</td>
                      <Num f={f} campo="f" valor={num(f.f)} elegir={setCelda} />
                      <Num f={f} campo="tp_min" valor={num(f.tp_min, 1)} elegir={setCelda} mal={f.tp_min_calculado < 1} />
                      <Num f={f} campo="tp_max" valor={num(f.tp_max, 1)} elegir={setCelda} mal={f.tp_max_calculado < 1} />
                      <Num f={f} campo="rec_min" valor={num(f.recuperacion_min, 1)} elegir={setCelda} mal={f.recuperacion_min < (datos.tr_min_dias ?? 0)} />
                      <Num f={f} campo="rec_max" valor={num(f.recuperacion_max, 1)} elegir={setCelda} mal={f.recuperacion_max < (datos.tr_max_dias ?? 0)} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {tabla.alertas.length === 0 ? (
              <div className="aviso-ok">Todos los potreros descansan al menos el TR en las dos vueltas.</div>
            ) : (
              tabla.alertas.map((a, i) => (
                <div className="alerta" key={i}>
                  <strong>
                    {a.nombre} · {a.id}
                  </strong>
                  <span>{a.texto}</span>
                </div>
              ))
            )}
          </>
        )}
      </section>

      <section className="panel seccion">
        <header>
          <h2>5. Calendario</h2>
          <span className="secundario">
            {sucio ? 'Vista previa con los cambios sin guardar' : `${fechaLarga(datos.fecha_inicio)} al ${fechaLarga(datos.fecha_fin)}`}
          </span>
        </header>
        <div className="fila secundario" style={{ gap: 14 }}>
          <span className="leyenda-item">
            <span className="cuadro" style={{ background: 'var(--corta)' }} /> Vuelta corta
          </span>
          <span className="leyenda-item">
            <span className="cuadro" style={{ background: 'var(--larga)' }} /> Vuelta larga
          </span>
          <span className="leyenda-item">
            <span className="cuadro" style={{ background: 'var(--text)', height: 5 }} /> Real
          </span>
          <span className="leyenda-item">
            <span className="cuadro" style={{ background: 'var(--rojo)', width: 3 }} /> Hoy
          </span>
          {[...new Set(eventosEntre(ctx.eventos, datos.fecha_inicio, datos.fecha_fin).map((e) => e.tipo))].map((t) => (
            <span key={t} className="leyenda-item">
              <MuestraTrazo tipo={t} /> {TIPOS_EVENTO[t].nombre}
            </span>
          ))}
        </div>
        <Calendario
          potreros={incl.map((f) => ({ id: f.potrero.id, nombre: f.potrero.nombre }))}
          periodos={vistaCalendario}
          reales={ctx.movimientos.map((m) => ({
            potrero_id: m.potrero_id,
            entrada: { fecha: m.fecha_entrada, turno: m.turno_entrada },
            salida: m.fecha_salida && m.turno_salida ? { fecha: m.fecha_salida, turno: m.turno_salida } : null,
          }))}
          inicio={datos.fecha_inicio}
          fin={datos.fecha_fin}
          hoy={instante}
          eventos={ctx.eventos}
          alTocarEvento={setEventoEditado}
        />
        <EditorEventos ctx={ctx} editando={eventoEditado} setEditando={setEventoEditado} />
      </section>

      {(sucio || mensaje) && (
        <div className="pie-guardar">
          {mensaje && <span className={mensaje.tipo === 'ok' ? 'aviso-ok' : 'error'}>{mensaje.texto}</span>}
          {sucio && (
            <>
              <span className="secundario">Hay cambios sin guardar{abierto ? `; se replanifica desde la salida de ${nombreDe(abierto.potrero_id)}` : ''}.</span>
              <button className="boton" onClick={descartar}>
                Descartar
              </button>
              <button className="boton boton-principal" disabled={guardando || !tabla} onClick={guardar}>
                Guardar cambios
              </button>
            </>
          )}
          {!sucio && mensaje && (
            <button className="boton boton-icono" aria-label="Cerrar aviso" onClick={() => setMensaje(null)}>
              <Cerrar />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function Paso({ nombre, valor, cambiar, paso = 1, min = 0 }: { nombre: string; valor: number; cambiar: (v: number) => void; paso?: number; min?: number }) {
  return (
    <div className="campo">
      {nombre}
      <div className="paso">
        <button className="boton boton-icono" aria-label={`Bajar ${nombre}`} disabled={valor - paso < min} onClick={() => cambiar(valor - paso)}>
          <Menos />
        </button>
        <input
          aria-label={nombre}
          inputMode="numeric"
          value={valor}
          onChange={(e) => {
            const n = Number(e.target.value)
            if (Number.isInteger(n) && n >= min) cambiar(n)
          }}
          style={{ width: 72, textAlign: 'center', minHeight: 48, borderRadius: 10, border: '1px solid var(--line)', background: 'var(--chip)', fontSize: 18, fontWeight: 600 }}
        />
        <button className="boton boton-icono" aria-label={`Subir ${nombre}`} onClick={() => cambiar(valor + paso)}>
          <Mas />
        </button>
      </div>
    </div>
  )
}

function Num({ f, campo, valor, elegir, mal }: { f: FilaPlanAbierto; campo: 'f' | 'tp_min' | 'tp_max' | 'rec_min' | 'rec_max'; valor: string; elegir: (c: Celda) => void; mal?: boolean }) {
  return (
    <td className={`numero-tocable${mal ? ' mal' : ''}`} onClick={() => elegir({ potrero_id: f.potrero_id, campo })}>
      {valor}
    </td>
  )
}

/** SPEC 8.3 — La fórmula de cada resultado, con los valores usados. */
function formula(c: Celda, t: ResultadoPlanAbierto, d: DatosPlanAbierto): string {
  const modo = t.modo === 'garantizada' ? `n − f máx = ${t.n} − ${num(t.f_max)}` : `n − 1 = ${t.n} − 1`
  if (c.potrero_id === null) {
    if (c.campo === 'pp')
      return `PA-05 · Período de pastoreo promedio = TR ÷ (${modo}). Mínimo: ${d.tr_min_dias} ÷ ${num(t.n - (t.modo === 'garantizada' ? t.f_max : 1))} = ${num(t.pp_min)} días. Máximo: ${d.tr_max_dias} ÷ ${num(t.n - (t.modo === 'garantizada' ? t.f_max : 1))} = ${num(t.pp_max)} días.`
    const corta = c.campo === 'vuelta_min'
    return `PA-07 · Vuelta ${corta ? 'corta' : 'larga'} = suma de los TP ${corta ? 'mínimos' : 'máximos'} redondeados = ${num(corta ? t.vuelta_min_redondeada : t.vuelta_max_redondeada, 1)} días (sin redondear: ${num(corta ? t.vuelta_min_calculada : t.vuelta_max_calculada)}).`
  }
  const f = t.filas.find((x) => x.potrero_id === c.potrero_id)
  if (!f) return ''
  switch (c.campo) {
    case 'f':
      return `PA-04 · Factor = calidad ponderada ÷ promedio = (${num(f.superficie_ha)} ha × ${f.calidad}) ÷ ${num(t.cpm)} = ${num(f.cp)} ÷ ${num(t.cpm)} = ${num(f.f)}.`
    case 'tp_min':
    case 'tp_max': {
      const min = c.campo === 'tp_min'
      const calc = min ? f.tp_min_calculado : f.tp_max_calculado
      const manual = min ? f.tp_min_es_manual : f.tp_max_es_manual
      if (manual) return `PA-06 · TP ${min ? 'mínimo' : 'máximo'} cargado a mano: ${num(calc)} días → redondeado (CM-09) ${num(min ? f.tp_min : f.tp_max, 1)}.`
      return `PA-06 · TP ${min ? 'mínimo' : 'máximo'} = factor × PP ${min ? 'mín' : 'máx'} = ${num(f.f)} × ${num(min ? t.pp_min : t.pp_max)} = ${num(calc)} días → redondeado (CM-09) ${num(min ? f.tp_min : f.tp_max, 1)}.`
    }
    case 'rec_min':
    case 'rec_max': {
      const min = c.campo === 'rec_min'
      const v = min ? t.vuelta_min_redondeada : t.vuelta_max_redondeada
      const tp = min ? f.tp_min : f.tp_max
      const r = min ? f.recuperacion_min : f.recuperacion_max
      const tr = min ? d.tr_min_dias : d.tr_max_dias
      return `PA-08 · Descanso previsto = vuelta − TP = ${num(v, 1)} − ${num(tp, 1)} = ${num(r, 1)} días. Necesita ${tr}: ${r + 1e-9 >= (tr ?? 0) ? 'cumple' : 'no cumple (AL-01)'}.`
    }
  }
}

/** CM-03: el plan guarda la superficie de cada potrero al incluirlo. Si después cambió (dibujo en el mapa, Campos), avisa y deja usar la nueva. */
function AvisoSuperficies({ ctx, items, marcar }: { ctx: NonNullable<ReturnType<typeof useHolos>['ctx']>; items: Item[]; marcar: (ids: string[]) => void }) {
  const distintas = items.flatMap((it) => {
    const f = ctx.filas.find((x) => x.pp.id === it.pp_id)
    const actual = f ? superficiePotrero(f.potrero) : null
    return it.incluido && !it.nueva_sup && f && actual != null && Math.abs(actual - f.pp.superficie_ha) > 0.005 ? [{ id: it.pp_id, f, actual }] : []
  })
  if (distintas.length === 0) return null
  return (
    <div className="alerta">
      <div>
        <strong>{distintas.length === 1 ? '1 potrero cambió' : `${distintas.length} potreros cambiaron`} de superficie</strong> (por el dibujo en el mapa o en
        Campos). El plan sigue con la que tenían al incluirlos: {distintas.map((d) => `${d.f.potrero.nombre} ${num(d.f.pp.superficie_ha)} → ${num(d.actual)} ha`).join(' · ')}.
      </div>
      <button className="boton" onClick={() => marcar(distintas.map((d) => d.id))}>
        Usar la superficie actual
      </button>
    </div>
  )
}

// Pantalla Hoy (SPEC 3.0, DISENO.md 4): mapa con HUD, ficha del rodeo, indicadores, próximos
// movimientos y el botón Mover rodeo con las alertas.
import { useEffect, useMemo, useState } from 'react'
import { dias, instanteCorto, num, numFijo } from '../../formato'
import { atrasado, resumenHoy } from '../../servicios/hoy'
import { deshacerUltimoMovimiento } from '../../servicios/movimientos'
import type { Pantalla } from '../App'
import { MapaCampo, type PotreroEnMapa } from '../componentes/MapaCampo'
import { MapaEsquema } from '../componentes/MapaEsquema'
import { TESELAS_POR_DEFECTO, urlTeselas } from '../../servicios/mapa'
import { MoverRodeo } from '../componentes/MoverRodeo'
import { colorTasa, ESTADOS, nombreTasa } from '../estados'
import { useHolos } from '../estado'
import { Flecha } from '../iconos'

export function Hoy({ ir }: { ir: (p: Pantalla) => void }) {
  const { db, ctx, instante, recargar } = useHolos()
  const [moviendo, setMoviendo] = useState(false)
  const [seleccionado, setSeleccionado] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const r = useMemo(() => (ctx ? resumenHoy(ctx, instante) : null), [ctx, instante])
  const [teselas, setTeselas] = useState(TESELAS_POR_DEFECTO)
  useEffect(() => {
    void urlTeselas(db).then(setTeselas)
  }, [db])
  // Mapa satelital si todos los potreros del plan están dibujados; si no, el esquema.
  const enMapa = useMemo((): PotreroEnMapa[] | null => {
    if (!ctx || !r) return null
    const lista = r.estados.map((e) => {
      const g = ctx.filas.find((x) => x.potrero.id === e.potrero_id)?.potrero.geometria
      return g ? { id: e.potrero_id, nombre: e.nombre, geometria: g, superficie_ha: e.superficie_ha, estado: e.estado, tp_min: e.tp_min, tp_max: e.tp_max } : null
    })
    return lista.length > 0 && lista.every(Boolean) ? (lista as PotreroEnMapa[]) : null
  }, [ctx, r])
  if (!ctx || !r) return null

  const actual = r.actual
  const diaDelPlan =
    r.fuera_de_fechas === 'antes' ? 'El plan todavía no empezó' : r.fuera_de_fechas === 'despues' ? 'El plan terminó' : `Día ${r.dia_del_plan} / ${r.dias_plan}`
  const prox = r.proximos[0]
  const pasado = atrasado(r, instante)
  const avance = actual?.dias_planificados ? Math.min(1, actual.dias_transcurridos / actual.dias_planificados) : 0
  const elegido = seleccionado ? r.estados.find((e) => e.potrero_id === seleccionado) : null

  // Escala de recuperación: de 0 a 1,25 × TR máx.
  const topeEscala = Math.max(r.tr_max * 1.25, (r.descanso_proximo?.dias ?? 0) * 1.05, 1)
  const pos = (x: number) => `${Math.min(100, (x / topeEscala) * 100)}%`

  const deshacer = async () => {
    if (!confirm('¿Borrar el último movimiento registrado? El anterior vuelve a quedar abierto.')) return
    try {
      await deshacerUltimoMovimiento(db, ctx)
      await recargar()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <div className="fila">
      <div className="hoy-principal" style={{ flex: '1 1 100%' }}>
        {enMapa ? (
          <MapaCampo
            potreros={enMapa}
            urlTeselas={teselas}
            seleccionado={seleccionado}
            alTocar={(id) => setSeleccionado(id === seleccionado ? null : id)}
            rodeo={r.actual ? { potrero_id: r.actual.potrero_id, nombre: r.rodeo } : null}
            arribaDerecha={diaDelPlan}
          />
        ) : (
          <MapaEsquema
            estados={r.estados}
            rodeo={r.rodeo}
            seleccionado={seleccionado}
            alTocar={(id) => setSeleccionado(id === seleccionado ? null : id)}
            arribaDerecha={diaDelPlan}
          />
        )}

        <aside className="panel ficha">
          {elegido ? (
            <FichaPotrero
              nombre={elegido.nombre}
              sup={elegido.superficie_ha}
              estado={ESTADOS[elegido.estado].nombre}
              descanso={elegido.dias_descanso}
              tr={elegido.tr_vigente}
              tpMin={elegido.tp_min}
              tpMax={elegido.tp_max}
              proxima={r.proximos.find((p) => p.potrero_id === elegido.potrero_id)?.entrada ?? null}
              cerrar={() => setSeleccionado(null)}
            />
          ) : (
            <>
              <div>
                <div className="etiqueta">
                  Rodeo {r.rodeo} · {num(r.resumen.cabezas, 0)} cabezas
                </div>
                <h1>{actual ? actual.nombre : 'Sin entrar a un potrero'}</h1>
                {actual && (
                  <div className="secundario">
                    {numFijo(actual.superficie_ha)} ha · {num(actual.densidad)} EV/ha
                  </div>
                )}
              </div>

              {actual && (
                <div className="seccion" style={{ gap: 8 }}>
                  <div className="entre">
                    <span>Días en el potrero</span>
                    <strong>
                      {num(actual.dias_transcurridos, 1)}
                      {actual.dias_planificados != null && ` de ${num(actual.dias_planificados, 1)}`}
                    </strong>
                  </div>
                  <div className="barra-progreso" data-pasado={pasado}>
                    <div style={{ width: `${Math.round(avance * 100)}%` }} />
                  </div>
                  <div className="secundario">
                    Entró {instanteCorto(actual.entrada)}
                    {actual.salida_prevista ? ` · sale ${instanteCorto(actual.salida_prevista)}` : ' · entrada no planificada'}
                    {pasado && ' · ya tendría que haber salido'}
                  </div>
                </div>
              )}

              {r.vuelta && (
                <div>
                  <div>
                    <span className="tasa" style={{ background: colorTasa(r.vuelta.tasa) }} />
                    Vuelta {r.vuelta.numero} · <strong>{nombreTasa(r.vuelta.tasa)}</strong>
                  </div>
                  <div className="secundario">
                    {r.vuelta.tasa === 'rapida' ? `TP mínimo · descanso de ${r.tr_min} días` : `TP máximo · descanso de ${r.tr_max} días`}
                  </div>
                </div>
              )}

              {prox && r.descanso_proximo && (
                <div className="seccion" style={{ gap: 8 }}>
                  <div>Descanso de {prox.nombre} al entrar</div>
                  <div className="escala" aria-hidden="true">
                    <div className="linea" />
                    <div className="tramo" style={{ left: pos(r.tr_min), width: `calc(${pos(r.tr_max)} - ${pos(r.tr_min)})` }} />
                    <div className="tope" style={{ left: pos(r.tr_min) }} />
                    <div className="tope" style={{ left: pos(r.tr_max) }} />
                    {r.descanso_proximo.dias != null && <div className="marca" style={{ left: pos(r.descanso_proximo.dias) }} />}
                  </div>
                  <div className="entre secundario">
                    <span>TR mín {r.tr_min} d</span>
                    <span>TR máx {r.tr_max} d</span>
                  </div>
                  <div className="secundario">
                    {r.descanso_proximo.dias != null
                      ? `Va a llegar con ${num(r.descanso_proximo.dias, 1)} días de descanso (necesita ${r.descanso_proximo.tr}).`
                      : 'Todavía no se pastoreó en este plan.'}
                  </div>
                </div>
              )}
            </>
          )}
        </aside>

        <section className="panel seccion accion" style={{ flex: "1 1 280px" }} aria-label="Acción">
          <button className="boton boton-principal boton-grande" onClick={() => setMoviendo(true)}>
            Mover rodeo{prox ? ` → ${prox.nombre}` : ''}
          </button>
          {r.salteados.length > 0 && (
            <div className="alerta">
              <strong>Salteados</strong>
              <span>{r.salteados.join(', ')}: su descanso sigue sumando hasta que el rodeo vuelva.</span>
            </div>
          )}
          {r.alertas.slice(0, 4).map((a, i) => (
            <div className="alerta" key={i}>
              <strong>
                {a.nombre} · {a.id}
              </strong>
              <span>{a.texto}</span>
            </div>
          ))}
          {r.alertas.length > 4 && (
            <button className="boton" onClick={() => ir('plan')}>
              Ver las {r.alertas.length} alertas en el plan
            </button>
          )}
          {r.alertas.length === 0 && r.salteados.length === 0 && <div className="aviso-ok">Sin alertas.</div>}
          {error && <div className="error">{error}</div>}
          {ctx.movimientos.length > 0 && (
            <button className="boton" onClick={deshacer}>
              Deshacer el último movimiento
            </button>
          )}
        </section>

        <section className="panel seccion" style={{ flex: '1 1 320px' }} aria-label="Próximos movimientos">
          <header>
            <h2>Próximos movimientos</h2>
            <button className="boton" onClick={() => ir('plan')}>
              Calendario <Flecha />
            </button>
          </header>
          <div className="lista-movimientos">
            {r.proximos.map((p) => (
              <div className="item" key={p.periodo_id}>
                <span style={{ fontWeight: 600 }}>
                  <span className="tasa" style={{ background: colorTasa(p.tasa) }} />
                  {p.nombre}
                </span>
                <span className="secundario">{instanteCorto(p.entrada)}</span>
                <span>{dias(p.duracion)}</span>
              </div>
            ))}
            {r.proximos.length === 0 && <div className="secundario">No quedan movimientos planificados.</div>}
          </div>
        </section>

        <section className="panel seccion" style={{ flex: '2 1 420px' }} aria-label="Indicadores">
          <h2>Indicadores</h2>
          <div className="datos-grid datos-3">
            <Dato nombre="EV del rodeo" valor={num(r.resumen.ev, 1)} />
            <Dato nombre="Carga" valor={num(r.resumen.carga)} unidad="EV/ha" />
            <Dato nombre="Densidad" valor={actual ? num(actual.densidad) : '—'} unidad="EV/ha" />
            <Dato nombre="Vuelta" valor={r.duracion_vuelta != null ? num(r.duracion_vuelta, 1) : '—'} unidad="d" />
            <Dato nombre="Potreros" valor={String(r.estados.filter((e) => e.estado !== 'fuera_de_plan').length)} />
            <Dato nombre="Superficie" valor={num(r.resumen.sup_total)} unidad="ha" />
          </div>
        </section>
      </div>

      {moviendo && <MoverRodeo propuesto={prox?.potrero_id ?? null} cerrar={() => setMoviendo(false)} />}
    </div>
  )
}

function Dato({ nombre, valor, unidad }: { nombre: string; valor: string; unidad?: string }) {
  return (
    <div className="dato">
      <div className="secundario">{nombre}</div>
      <div className="valor">
        {valor} {unidad && <small>{unidad}</small>}
      </div>
    </div>
  )
}

/** SPEC 3.1 — Ficha del potrero (versión reducida hasta que esté el mapa). */
function FichaPotrero(p: {
  nombre: string
  sup: number
  estado: string
  descanso: number | null
  tr: number | null
  tpMin: number | null
  tpMax: number | null
  proxima: { fecha: string; turno: 'AM' | 'PM' } | null
  cerrar: () => void
}) {
  return (
    <>
      <div>
        <div className="etiqueta">Potrero · {p.estado}</div>
        <h1>{p.nombre}</h1>
        <div className="secundario">{numFijo(p.sup)} ha</div>
      </div>
      <div className="datos-grid">
        <Dato nombre="TP mínimo" valor={p.tpMin != null ? num(p.tpMin, 1) : '—'} unidad="d" />
        <Dato nombre="TP máximo" valor={p.tpMax != null ? num(p.tpMax, 1) : '—'} unidad="d" />
        <Dato nombre="Días de descanso" valor={p.descanso != null ? num(p.descanso, 1) : '—'} />
        <Dato nombre="TR exigido" valor={p.tr != null ? String(p.tr) : '—'} unidad="d" />
      </div>
      <div className="secundario">{p.proxima ? `Próxima entrada planificada: ${instanteCorto(p.proxima)}` : 'Sin entrada planificada entre los próximos movimientos.'}</div>
      <button className="boton" onClick={p.cerrar}>
        Volver a la ficha del rodeo
      </button>
    </>
  )
}

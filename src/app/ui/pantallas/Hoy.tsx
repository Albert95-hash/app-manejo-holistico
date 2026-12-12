// Pantalla Hoy (SPEC 3.0, DISENO.md 4): esquema del campo o calendario cercano, ficha del rodeo,
// indicadores, próximos movimientos y el botón Mover rodeo con las alertas. El mapa satelital
// tiene su propia pantalla (Mapa).
import { useMemo, useState, type ReactNode } from 'react'
import { sumarDias } from '../../../motor/comunes'
import type { EspecieAnimal } from '../../../motor/tipos'
import { dias, instanteCorto, num, numFijo } from '../../formato'
import { especiesEnFecha, periodosMotor, type ContextoPlan } from '../../servicios/contexto'
import { eventosEntre, TIPOS_EVENTO } from '../../servicios/eventos'
import { atrasado, resumenHoy } from '../../servicios/hoy'
import { deshacerUltimoMovimiento } from '../../servicios/movimientos'
import type { Pantalla } from '../App'
import { Calendario } from '../componentes/Calendario'
import { MuestraTrazo } from '../componentes/EditorEventos'
import { MapaEsquema } from '../componentes/MapaEsquema'
import { MoverRodeo } from '../componentes/MoverRodeo'
import { PuntoColor } from '../componentes/SelectorCelula'
import { colorTasa, ESTADOS, nombreTasa } from '../estados'
import { useHolos } from '../estado'
import { Flecha } from '../iconos'

type Vista = 'esquema' | 'calendario'
const CLAVE_VISTA = 'holos.vista-hoy'

const ESPECIES: Record<EspecieAnimal, string> = { bovino: 'bovinos', ovino: 'ovinos', equino: 'equinos', porcino: 'porcinos', ave: 'aves', otro: 'otros' }

function leerVista(): Vista {
  try {
    return localStorage.getItem(CLAVE_VISTA) === 'calendario' ? 'calendario' : 'esquema'
  } catch {
    return 'esquema'
  }
}

export function Hoy({ ir }: { ir: (p: Pantalla) => void }) {
  const { db, ctx, instante, recargar } = useHolos()
  const [moviendo, setMoviendo] = useState(false)
  const [seleccionado, setSeleccionado] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [vista, setVistaEstado] = useState<Vista>(leerVista)
  const r = useMemo(() => (ctx ? resumenHoy(ctx, instante) : null), [ctx, instante])
  const especies = useMemo(() => (ctx ? especiesEnFecha(ctx, instante.fecha) : []), [ctx, instante.fecha])
  if (!ctx || !r) return null

  const setVista = (v: Vista) => {
    setVistaEstado(v)
    try {
      localStorage.setItem(CLAVE_VISTA, v)
    } catch {
      // Sin almacenamiento: la elección dura hasta cerrar la app.
    }
  }

  const actual = r.actual
  const diaDelPlan =
    r.fuera_de_fechas === 'antes' ? 'El plan todavía no empezó' : r.fuera_de_fechas === 'despues' ? 'El plan terminó' : `Día ${r.dia_del_plan} / ${r.dias_plan}`
  const prox = r.proximos[0]
  const pasado = atrasado(r, instante)
  const avance = actual?.dias_planificados ? Math.min(1, actual.dias_transcurridos / actual.dias_planificados) : 0
  const elegido = seleccionado ? r.estados.find((e) => e.potrero_id === seleccionado) : null
  const rodeoTexto = {
    celula: ctx.celula,
    rodeo: r.rodeo,
    cabezas: r.resumen.cabezas,
    especies: especies.map((e) => ESPECIES[e]).join(' y '),
  }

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

  const selector = (
    <div className="segmentado vista-hoy" role="group" aria-label="Vista">
      <button aria-pressed={vista === 'esquema'} onClick={() => setVista('esquema')}>
        Esquema
      </button>
      <button aria-pressed={vista === 'calendario'} onClick={() => setVista('calendario')}>
        Calendario
      </button>
    </div>
  )

  return (
    <div className="fila">
      <div className="hoy-principal" style={{ flex: '1 1 100%' }}>
        {vista === 'esquema' ? (
          <MapaEsquema
            estados={r.estados}
            rodeo={r.rodeo}
            seleccionado={seleccionado}
            alTocar={(id) => setSeleccionado(id === seleccionado ? null : id)}
            arribaIzquierda={selector}
            arribaDerecha={diaDelPlan}
          />
        ) : (
          <CalendarioCercano ctx={ctx} selector={selector} arribaDerecha={diaDelPlan} />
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
              rodeo={<LineaRodeo {...rodeoTexto} />}
              ocupado={elegido.estado === 'ocupado'}
              cerrar={() => setSeleccionado(null)}
            />
          ) : (
            <>
              <div>
                <LineaRodeo {...rodeoTexto} />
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

/** Célula, rodeo, cabezas y especie: "● Célula 1 · Rodeo R1 · 190 cabezas · bovinos". */
function LineaRodeo(p: { celula: ContextoPlan['celula']; rodeo: string; cabezas: number; especies: string }) {
  return (
    <div className="etiqueta linea-rodeo">
      <PuntoColor color={p.celula.color} />
      <span>
        {p.celula.nombre} · Rodeo {p.rodeo} · {num(p.cabezas, 0)} cabezas{p.especies && ` · ${p.especies}`}
      </span>
    </div>
  )
}

/** Calendario de dos semanas atrás a dos meses y medio adelante, con los eventos del campo. */
function CalendarioCercano({ ctx, selector, arribaDerecha }: { ctx: ContextoPlan; selector: ReactNode; arribaDerecha: ReactNode }) {
  const { instante } = useHolos()
  const ini = ctx.plan.fecha_inicio
  const fin = ctx.plan.fecha_fin
  let desde = sumarDias({ fecha: instante.fecha, turno: 'AM' }, -14).fecha
  if (desde < ini) desde = ini
  let hasta = sumarDias({ fecha: desde, turno: 'AM' }, 89).fecha
  if (hasta > fin) {
    hasta = fin
    const atras = sumarDias({ fecha: fin, turno: 'AM' }, -89).fecha
    desde = atras < ini ? ini : atras
  }
  const tipos = [...new Set(eventosEntre(ctx.eventos, desde, hasta).map((e) => e.tipo))]
  return (
    <section className="mapa vista-calendario" aria-label="Calendario cercano">
      <div className="hud-fila">
        {selector}
        <div className="hud">{arribaDerecha}</div>
      </div>
      <Calendario
        potreros={ctx.filas.filter((f) => f.pp.incluido).map((f) => ({ id: f.potrero.id, nombre: f.potrero.nombre }))}
        periodos={periodosMotor(ctx)}
        reales={ctx.movimientos.map((m) => ({
          potrero_id: m.potrero_id,
          entrada: { fecha: m.fecha_entrada, turno: m.turno_entrada },
          salida: m.fecha_salida && m.turno_salida ? { fecha: m.fecha_salida, turno: m.turno_salida } : null,
        }))}
        inicio={desde}
        fin={hasta}
        hoy={instante}
        eventos={ctx.eventos}
        escala={6}
      />
      <div className="fila secundario leyenda-calendario">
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
        {tipos.map((t) => (
          <span key={t} className="leyenda-item">
            <MuestraTrazo tipo={t} /> {TIPOS_EVENTO[t].nombre}
          </span>
        ))}
      </div>
    </section>
  )
}

/** SPEC 3.1 — Ficha del potrero. */
function FichaPotrero(p: {
  nombre: string
  sup: number
  estado: string
  descanso: number | null
  tr: number | null
  tpMin: number | null
  tpMax: number | null
  proxima: { fecha: string; turno: 'AM' | 'PM' } | null
  rodeo: ReactNode
  ocupado: boolean
  cerrar: () => void
}) {
  return (
    <>
      <div>
        <div className="etiqueta">Potrero · {p.estado}</div>
        <h1>{p.nombre}</h1>
        <div className="secundario">{numFijo(p.sup)} ha</div>
      </div>
      <div className="caja-rodeo">
        <div className="secundario">{p.ocupado ? 'Ahora está el rodeo' : 'Rodeo de la célula'}</div>
        {p.rodeo}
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

// SPEC 3.2 paso 5 y 3.4 — Calendario: una fila por potrero y el eje horizontal de fechas, como la
// planilla Savory. Barra de color = planificado (naranja vuelta corta, celeste vuelta larga);
// trazo oscuro debajo = lo que pasó en realidad; línea roja = hoy. Los eventos del campo (servicio,
// esquila…) van como líneas cortadas verticales, con un trazo distinto para cada tipo.
import type { ReactNode } from 'react'
import { fondoTrazo, TIPOS_EVENTO } from '../../servicios/eventos'
import { diasEntre, fechaADia, mesesPlan, sumarDias } from '../../../motor/comunes'
import type { Evento, Fecha, Instante, PeriodoCalculado } from '../../../motor/tipos'
import { fechaCorta, instanteCorto, num } from '../../formato'
import { colorTasa, nombreTasa } from '../estados'

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

interface Props {
  potreros: { id: string; nombre: string }[]
  periodos: PeriodoCalculado[]
  reales?: { potrero_id: string; entrada: Instante; salida: Instante | null }[]
  inicio: Fecha
  fin: Fecha
  hoy?: Instante
  eventos?: Evento[]
  alTocarEvento?: (id: string) => void
  /** Píxeles por día. */
  escala?: number
}

const ANCHO_NOMBRE = 150
const ALTO_FILA = 36

export function Calendario({ potreros, periodos, reales = [], inicio, fin, hoy, eventos = [], alTocarEvento, escala = 6 }: Props) {
  const total = fechaADia(fin) - fechaADia(inicio) + 1
  const x = (i: Instante) => diasEntre({ fecha: inicio, turno: 'AM' }, i) * escala
  const ancho = total * escala
  const clip = (v: number) => Math.max(0, Math.min(ancho, v))
  const visibles = eventos.filter((e) => e.fecha_hasta >= inicio && e.fecha_desde <= fin)
  const deCampo = visibles.filter((e) => e.potrero_ids.length === 0)
  const altoCabeza = visibles.length > 0 ? 46 : 28
  return (
    <div className="calendario">
      <div className="cal-grilla" style={{ gridTemplateColumns: `${ANCHO_NOMBRE}px ${ancho}px` }}>
        <div className="cal-nombre" style={{ height: altoCabeza }} />
        <div className="cal-meses" style={{ height: altoCabeza }}>
          {visibles.map((e) => {
            const a = clip(x({ fecha: e.fecha_desde, turno: 'AM' }))
            return (
              <button
                key={e.id}
                className="cal-evento-etiqueta"
                style={{ left: a, color: TIPOS_EVENTO[e.tipo].color }}
                onClick={() => alTocarEvento?.(e.id)}
                title={textoEvento(e)}
              >
                {e.titulo}
              </button>
            )
          })}
          {mesesPlan(inicio, fin).map((m, i, todos) => {
            const desde = m.mes + '-01' < inicio ? inicio : m.mes + '-01'
            const izq = x({ fecha: desde, turno: 'AM' })
            const sig = todos[i + 1] ? x({ fecha: todos[i + 1].mes + '-01', turno: 'AM' }) : ancho
            // Un pedazo de mes muy angosto: la línea sí, el nombre no (se pisaría con el siguiente).
            const angosto = sig - izq < 48
            return (
              <div key={m.mes} className="cal-mes" style={{ left: izq }}>
                {angosto ? null : <>
                {MESES[Number(m.mes.slice(5)) - 1]} {m.mes.slice(2, 4)}
                </>}
              </div>
            )
          })}
        </div>
        {potreros.map((p) => (
          <Fila key={p.id} nombre={p.nombre}>
            {periodos
              .filter((q) => q.potrero_id === p.id && q.vigente)
              .map((q, i) => {
                const e = { fecha: q.fecha_entrada, turno: q.turno_entrada }
                const s = sumarDias(e, q.duracion_dias)
                return (
                  <div
                    key={i}
                    className="cal-barra"
                    style={{ left: x(e), width: Math.max(2, x(s) - x(e)), background: colorTasa(q.tasa_aplicada) }}
                    title={`${p.nombre}: entra ${instanteCorto(e)}, ${num(q.duracion_dias, 1)} días, vuelta ${q.vuelta ?? ''} ${nombreTasa(q.tasa_aplicada)}`}
                  />
                )
              })}
            {reales
              .filter((m) => m.potrero_id === p.id)
              .map((m, i) => {
                const a = clip(x(m.entrada))
                const b = clip(x(m.salida ?? hoy ?? m.entrada))
                return b > a ? <div key={i} className="cal-real" style={{ left: a, width: Math.max(2, b - a) }} title={`Real: entró ${instanteCorto(m.entrada)}${m.salida ? `, salió ${instanteCorto(m.salida)}` : ''}`} /> : null
              })}
            {hoy && x(hoy) >= 0 && x(hoy) <= ancho && <div className="cal-hoy" style={{ left: x(hoy) }} title={`Hoy ${fechaCorta(hoy.fecha)}`} />}
            {visibles
              .filter((e) => e.potrero_ids.includes(p.id))
              .map((e) => (
                <LineasEvento key={e.id} e={e} x={x} clip={clip} />
              ))}
          </Fila>
        ))}
        {deCampo.length > 0 && (
          <div className="cal-eventos-campo" style={{ left: ANCHO_NOMBRE, width: ancho, top: altoCabeza }} aria-hidden="true">
            {deCampo.map((e) => (
              <LineasEvento key={e.id} e={e} x={x} clip={clip} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function textoEvento(e: Evento): string {
  const fechas = e.fecha_hasta > e.fecha_desde ? `del ${fechaCorta(e.fecha_desde)} al ${fechaCorta(e.fecha_hasta)}` : `el ${fechaCorta(e.fecha_desde)}`
  return `${TIPOS_EVENTO[e.tipo].nombre}: ${e.titulo}, ${fechas}${e.bloquea_pastoreo ? ' · no se puede pastorear' : ''}`
}

/** Línea al empezar y, si dura más de un día, otra al terminar, con una franja suave en el medio. */
function LineasEvento({ e, x, clip }: { e: Evento; x: (i: Instante) => number; clip: (v: number) => number }) {
  const t = TIPOS_EVENTO[e.tipo]
  const crudoA = x({ fecha: e.fecha_desde, turno: 'AM' })
  const crudoB = x({ fecha: sumarDias({ fecha: e.fecha_hasta, turno: 'AM' }, 1).fecha, turno: 'AM' })
  const a = clip(crudoA)
  const b = clip(crudoB)
  const largo = e.fecha_hasta > e.fecha_desde
  const linea = { background: fondoTrazo(t) }
  return (
    <>
      {largo && b > a && <div className="cal-evento-franja" style={{ left: a, width: b - a, background: t.color }} title={textoEvento(e)} />}
      {crudoA === a && <div className="cal-evento" style={{ left: a, ...linea }} title={textoEvento(e)} />}
      {largo && crudoB === b && <div className="cal-evento" style={{ left: b - 3, ...linea }} title={textoEvento(e)} />}
    </>
  )
}

function Fila({ nombre, children }: { nombre: string; children: ReactNode }) {
  return (
    <>
      <div className="cal-nombre" style={{ height: ALTO_FILA }} title={nombre}>
        {nombre}
      </div>
      <div className="cal-pista" style={{ height: ALTO_FILA }}>
        {children}
      </div>
    </>
  )
}

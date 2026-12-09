// SPEC 3.2 paso 5 y 3.4 — Calendario: una fila por potrero y el eje horizontal de fechas, como la
// planilla Savory. Barra de color = planificado (naranja vuelta corta, celeste vuelta larga);
// trazo oscuro debajo = lo que pasó en realidad; línea roja = hoy.
import type { ReactNode } from 'react'
import { diasEntre, fechaADia, mesesPlan, sumarDias } from '../../../motor/comunes'
import type { Fecha, Instante, PeriodoCalculado } from '../../../motor/tipos'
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
  /** Píxeles por día. */
  escala?: number
}

const ANCHO_NOMBRE = 150
const ALTO_FILA = 36

export function Calendario({ potreros, periodos, reales = [], inicio, fin, hoy, escala = 6 }: Props) {
  const total = fechaADia(fin) - fechaADia(inicio) + 1
  const x = (i: Instante) => diasEntre({ fecha: inicio, turno: 'AM' }, i) * escala
  const ancho = total * escala
  const clip = (v: number) => Math.max(0, Math.min(ancho, v))
  return (
    <div className="calendario">
      <div className="cal-grilla" style={{ gridTemplateColumns: `${ANCHO_NOMBRE}px ${ancho}px` }}>
        <div className="cal-nombre" style={{ height: 28 }} />
        <div className="cal-meses">
          {mesesPlan(inicio, fin).map((m) => {
            const desde = m.mes + '-01' < inicio ? inicio : m.mes + '-01'
            return (
              <div key={m.mes} className="cal-mes" style={{ left: x({ fecha: desde, turno: 'AM' }) }}>
                {MESES[Number(m.mes.slice(5)) - 1]} {m.mes.slice(2, 4)}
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
          </Fila>
        ))}
      </div>
    </div>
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

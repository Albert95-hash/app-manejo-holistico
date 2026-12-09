// SPEC 3.4 — Registro plan vs. real. Por ahora: historial de movimientos con días reales,
// planificados y desvío (RG-02, RG-03). El resto (clima, eventos, cosecha) viene después.
import { desvio, diasReales } from '../../../motor/registro'
import { instanteCorto, num } from '../../formato'
import { movimientosMotor, periodosMotor } from '../../servicios/contexto'
import { useHolos } from '../estado'

const signo = (x: number) => (x > 0 ? `+${num(x, 1)}` : num(x, 1))

export function Registro() {
  const { ctx, instante } = useHolos()
  if (!ctx) return null
  const periodos = periodosMotor(ctx)
  const nombre = (id: string) => ctx.filas.find((f) => f.potrero.id === id)?.potrero.nombre ?? id
  const movs = movimientosMotor(ctx).reverse()
  return (
    <div className="fila">
      <section className="panel seccion" style={{ flex: '1 1 100%' }}>
        <header>
          <h2>Historial de movimientos</h2>
          <span className="secundario">{movs.length} movimientos · el más reciente arriba</span>
        </header>
        <div className="secundario">
          Desvío de días: positivo = se quedó más de lo planificado. Desvío de entrada: positivo = entró más tarde que lo planificado.
        </div>
        <div className="tabla-caja">
          <table>
            <thead>
              <tr>
                <th className="texto">Potrero</th>
                <th className="texto">Entrada</th>
                <th className="texto">Salida</th>
                <th>Días reales</th>
                <th>Días plan</th>
                <th>Desvío días</th>
                <th>Desvío entrada</th>
                <th>EV</th>
                <th className="texto">Observaciones</th>
              </tr>
            </thead>
            <tbody>
              {movs.map((m) => {
                const p = m.periodo_pastoreo_id ? periodos.find((x) => x.id === m.periodo_pastoreo_id) : undefined
                const d = p ? desvio(m, p, instante) : null
                return (
                  <tr key={m.id}>
                    <td className="texto">{nombre(m.potrero_id)}</td>
                    <td className="texto">{instanteCorto({ fecha: m.fecha_entrada, turno: m.turno_entrada })}</td>
                    <td className="texto">{m.fecha_salida && m.turno_salida ? instanteCorto({ fecha: m.fecha_salida, turno: m.turno_salida }) : 'en curso'}</td>
                    <td>{num(diasReales(m, instante), 1)}</td>
                    <td>{p ? num(p.duracion_dias, 1) : 'no planificado'}</td>
                    <td>{d ? signo(d.desvio_dias) : '—'}</td>
                    <td>{d ? signo(d.desvio_entrada) : '—'}</td>
                    <td>{num(m.ev_rodeo, 1)}</td>
                    <td className="texto">{m.observaciones ?? ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel seccion" style={{ flex: '1 1 100%' }}>
        <h2>Próximamente en Registro</h2>
        <div className="secundario">Calendario comparado, descansos reales por potrero (RG-04), cosecha (RG-05), clima, eventos y replanificar a mano.</div>
      </section>
    </div>
  )
}

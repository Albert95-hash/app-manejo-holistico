// SPEC 3.4 — Mover rodeo: en tres toques desde Hoy (SPEC 8.3): 1) "Mover rodeo", 2) el potrero
// (ya viene elegido el que propone el plan), 3) "Guardar". Si la entrada no sigue el plan, muestra
// los salteados y propone replanificar desde la salida prevista, con la opción de probar otra fecha
// (CA-06, CA-07).
import { useMemo, useState } from 'react'
import type { Instante, Turno } from '../../../motor/tipos'
import { dias, fechaLarga, instanteCorto, instanteLargo } from '../../formato'
import { leerContexto, type ContextoPlan } from '../../servicios/contexto'
import { moverRodeo, previsualizarReplan, replanificar, type ResultadoMovimiento } from '../../servicios/movimientos'
import { incluidas, movimientoAbierto } from '../../servicios/plan'
import { colorTasa } from '../estados'
import { useHolos } from '../estado'
import { Cerrar } from '../iconos'

export function MoverRodeo({ propuesto, cerrar }: { propuesto: string | null; cerrar: () => void }) {
  const { db, ctx, instante, recargar } = useHolos()
  const [destino, setDestino] = useState<string | null>(propuesto)
  const [fecha, setFecha] = useState(instante.fecha)
  const [turno, setTurno] = useState<Turno>(instante.turno)
  const [obs, setObs] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [resultado, setResultado] = useState<{ r: ResultadoMovimiento; ctx: ContextoPlan } | null>(null)
  if (!ctx) return null

  const actual = movimientoAbierto(ctx)
  const opciones = incluidas(ctx.filas).filter((f) => f.potrero.id !== actual?.potrero_id)
  const ordenadas = [...opciones.filter((f) => f.potrero.id === propuesto), ...opciones.filter((f) => f.potrero.id !== propuesto)]
  const nombre = (id: string) => ctx.filas.find((f) => f.potrero.id === id)?.potrero.nombre ?? id

  const guardar = async () => {
    if (!destino) return
    setGuardando(true)
    setError(null)
    try {
      const r = await moverRodeo(db, ctx, { potrero_id: destino, instante: { fecha, turno }, observaciones: obs.trim() || null })
      await recargar()
      const nuevo = await leerContexto(db)
      if (r.fuera_de_orden && nuevo) setResultado({ r, ctx: nuevo })
      else cerrar()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="fondo-dialogo" role="dialog" aria-modal="true" aria-label="Mover rodeo" onClick={(e) => e.target === e.currentTarget && cerrar()}>
      <div className="dialogo">
        <div className="entre" style={{ alignItems: 'center' }}>
          <h2>{resultado ? 'Entrada fuera del plan' : `Mover rodeo ${ctx.rodeo?.nombre ?? ''}`}</h2>
          <button className="boton boton-icono" aria-label="Cerrar" onClick={cerrar}>
            <Cerrar />
          </button>
        </div>

        {resultado ? (
          <Replanificar r={resultado.r} ctx={resultado.ctx} destino={nombre(resultado.r.movimiento.potrero_id)} cerrar={cerrar} />
        ) : (
          <>
            {actual && <div className="secundario">Ahora en {nombre(actual.potrero_id)} desde el {instanteCorto({ fecha: actual.fecha_entrada, turno: actual.turno_entrada })}.</div>}
            <div className="seccion" style={{ gap: 8 }}>
              <div className="etiqueta">Potrero de destino</div>
              <div className="opciones-potrero">
                {ordenadas.map((f) => (
                  <button key={f.potrero.id} aria-pressed={destino === f.potrero.id} onClick={() => setDestino(f.potrero.id)}>
                    <span style={{ fontWeight: 600 }}>{f.potrero.nombre}</span>
                    {f.potrero.id === propuesto && <small>Propuesto por el plan</small>}
                  </button>
                ))}
              </div>
            </div>
            <div className="formulario">
              <label className="campo">
                Fecha de entrada
                <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
              </label>
              <div className="campo">
                Turno
                <div className="segmentado" role="group" aria-label="Turno">
                  {(['AM', 'PM'] as const).map((t) => (
                    <button key={t} aria-pressed={turno === t} onClick={() => setTurno(t)}>
                      {t === 'AM' ? 'Mañana (AM)' : 'Tarde (PM)'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <label className="campo">
              Observaciones (opcional)
              <textarea value={obs} onChange={(e) => setObs(e.target.value)} />
            </label>
            {error && <div className="error">No se pudo guardar: {error}.</div>}
            <button className="boton boton-principal boton-grande" disabled={!destino || guardando} onClick={guardar}>
              {destino ? `Guardar: entra a ${nombre(destino)} el ${fechaLarga(fecha)} ${turno}` : 'Elegí un potrero'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

function Replanificar({ r, ctx, destino, cerrar }: { r: ResultadoMovimiento; ctx: ContextoPlan; destino: string; cerrar: () => void }) {
  const { db, recargar } = useHolos()
  const propuesta = r.salida_prevista
  const [fecha, setFecha] = useState(propuesta?.fecha ?? r.movimiento.fecha_entrada)
  const [turno, setTurno] = useState<Turno>(propuesta?.turno ?? r.movimiento.turno_entrada)
  const [error, setError] = useState<string | null>(null)
  const desde: Instante = { fecha, turno }
  const nombre = (id: string) => ctx.filas.find((f) => f.potrero.id === id)?.potrero.nombre ?? id

  const vista = useMemo(() => {
    try {
      return { nuevos: previsualizarReplan(ctx, desde).nuevos.slice(0, 5), error: null }
    } catch (e) {
      return { nuevos: [], error: (e as Error).message }
    }
  }, [ctx, fecha, turno])

  const confirmar = async () => {
    try {
      await replanificar(db, ctx, desde)
      await recargar()
      cerrar()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <>
      <div className="alerta">
        <strong>El rodeo entró a {destino}</strong>
        <span>
          {r.salteados.length > 0
            ? `Quedaron salteados: ${[...new Set(r.salteados.map((p) => nombre(p.potrero_id)))].join(', ')}. Su descanso sigue sumando hasta que el rodeo vuelva.`
            : 'Este potrero no tenía una entrada pendiente en el plan.'}
        </span>
      </div>
      <div className="seccion" style={{ gap: 8 }}>
        <div>
          Propuesta: replanificar desde la salida prevista de {destino}
          {propuesta ? ` (${instanteLargo(propuesta)})` : ''}. Podés probar otra fecha y ver cómo queda antes de confirmar.
        </div>
        <div className="formulario">
          <label className="campo">
            Salida de {destino}
            <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </label>
          <div className="campo">
            Turno
            <div className="segmentado" role="group" aria-label="Turno de salida">
              {(['AM', 'PM'] as const).map((t) => (
                <button key={t} aria-pressed={turno === t} onClick={() => setTurno(t)}>
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="lista-movimientos">
        <div className="etiqueta">Así quedarían los próximos movimientos</div>
        {vista.nuevos.map((p, i) => (
          <div className="item" key={i}>
            <span style={{ fontWeight: 600 }}>
              <span className="tasa" style={{ background: colorTasa(p.tasa_aplicada) }} />
              {nombre(p.potrero_id)}
            </span>
            <span className="secundario">{instanteCorto({ fecha: p.fecha_entrada, turno: p.turno_entrada })}</span>
            <span>{dias(p.duracion_dias)}</span>
          </div>
        ))}
        {vista.error && <div className="error">{vista.error}</div>}
      </div>
      {error && <div className="error">{error}</div>}
      <div className="fila">
        <button className="boton" style={{ flex: '1 1 160px' }} onClick={cerrar}>
          Ahora no
        </button>
        <button className="boton boton-principal" style={{ flex: '2 1 220px' }} onClick={confirmar}>
          Replanificar desde {instanteCorto(desde)}
        </button>
      </div>
    </>
  )
}

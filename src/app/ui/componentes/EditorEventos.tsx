// Eventos del campo (SPEC 5.3 Evento): lista con la muestra del trazo de cada tipo y el diálogo para
// cargarlos. Son del campo entero: los ven todas las células.
import { useState } from 'react'
import type { Evento, TipoEvento } from '../../../motor/tipos'
import { fechaCorta } from '../../formato'
import type { ContextoPlan } from '../../servicios/contexto'
import { borrarEvento, eventosEntre, fondoTrazo, guardarEvento, ORDEN_TIPOS, TIPOS_EVENTO } from '../../servicios/eventos'
import { useHolos } from '../estado'
import { Dialogo } from '../pantallas/Campos'

/** Muestra del trazo, para leyendas. */
export function MuestraTrazo({ tipo }: { tipo: TipoEvento }) {
  return <span className="muestra-trazo" style={{ background: fondoTrazo(TIPOS_EVENTO[tipo]) }} aria-hidden />
}

export function EditorEventos({ ctx, editando, setEditando }: { ctx: ContextoPlan; editando: string | 'nuevo' | null; setEditando: (id: string | 'nuevo' | null) => void }) {
  const { db, recargar } = useHolos()
  const [error, setError] = useState<string | null>(null)
  const lista = eventosEntre(ctx.eventos, ctx.plan.fecha_inicio, ctx.plan.fecha_fin)
  const otros = ctx.eventos.length - lista.length
  const nombre = new Map(ctx.filas.map((f) => [f.potrero.id, f.potrero.nombre]))
  const actual = editando && editando !== 'nuevo' ? (ctx.eventos.find((e) => e.id === editando) ?? null) : null

  const hacer = async (accion: () => Promise<unknown>) => {
    try {
      setError(null)
      await accion()
      await recargar()
      setEditando(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <div className="seccion" style={{ gap: 8 }}>
      <div className="entre">
        <h3>Eventos del campo</h3>
        <button className="boton" onClick={() => setEditando('nuevo')}>
          Agregar evento
        </button>
      </div>
      {lista.length === 0 && <div className="secundario">Todavía no hay eventos en las fechas del plan. Ej.: servicio, parición, esquila, marcación.</div>}
      {lista.map((e) => (
        <button key={e.id} className="item-evento" onClick={() => setEditando(e.id)}>
          <MuestraTrazo tipo={e.tipo} />
          <strong style={{ color: TIPOS_EVENTO[e.tipo].color }}>{e.titulo}</strong>
          <span className="secundario">
            {e.fecha_hasta > e.fecha_desde ? `${fechaCorta(e.fecha_desde)} al ${fechaCorta(e.fecha_hasta)}` : fechaCorta(e.fecha_desde)}
            {' · '}
            {e.potrero_ids.length === 0 ? 'todo el campo' : e.potrero_ids.map((id) => nombre.get(id) ?? 'otro potrero').join(', ')}
            {e.bloquea_pastoreo && ' · no se pastorea'}
          </span>
        </button>
      ))}
      {otros > 0 && <div className="secundario">Hay {otros === 1 ? 'otro evento' : `${otros} eventos más`} fuera de las fechas del plan.</div>}
      {editando && (
        <Dialogo titulo={actual ? 'Editar evento' : 'Nuevo evento'} cerrar={() => setEditando(null)}>
          <FormEvento
            ctx={ctx}
            evento={actual}
            error={error}
            guardar={(d) => hacer(() => guardarEvento(db, ctx.campo.id, d, actual?.id ?? null))}
            borrar={
              actual
                ? () => {
                    if (confirm(`¿Borrar el evento "${actual.titulo}"?`)) void hacer(() => borrarEvento(db, actual.id))
                  }
                : undefined
            }
          />
        </Dialogo>
      )}
    </div>
  )
}

function FormEvento({
  ctx,
  evento,
  error,
  guardar,
  borrar,
}: {
  ctx: ContextoPlan
  evento: Evento | null
  error: string | null
  guardar: (d: Parameters<typeof guardarEvento>[2]) => void
  borrar?: () => void
}) {
  const [tipo, setTipo] = useState<TipoEvento>(evento?.tipo ?? 'servicio')
  const [titulo, setTitulo] = useState(evento?.titulo ?? '')
  const [desde, setDesde] = useState(evento?.fecha_desde ?? ctx.plan.fecha_inicio)
  const [hasta, setHasta] = useState(evento && evento.fecha_hasta !== evento.fecha_desde ? evento.fecha_hasta : '')
  const [potreros, setPotreros] = useState<string[]>(evento?.potrero_ids ?? [])
  const [bloquea, setBloquea] = useState(evento?.bloquea_pastoreo ?? false)
  const [notas, setNotas] = useState(evento?.notas ?? '')
  const incluidos = ctx.filas.filter((f) => f.pp.incluido)

  return (
    <form
      className="seccion"
      onSubmit={(e) => {
        e.preventDefault()
        guardar({ tipo, titulo, fecha_desde: desde, fecha_hasta: hasta || null, potrero_ids: potreros, bloquea_pastoreo: bloquea, notas })
      }}
    >
      <div className="campo">
        Tipo
        <div className="chips-tipo" role="group" aria-label="Tipo de evento">
          {ORDEN_TIPOS.map((t) => (
            <button
              type="button"
              key={t}
              className="chip"
              aria-pressed={t === tipo}
              onClick={() => {
                setTipo(t)
                if (!evento) setBloquea(TIPOS_EVENTO[t].bloquea)
              }}
            >
              <MuestraTrazo tipo={t} />
              {TIPOS_EVENTO[t].nombre}
            </button>
          ))}
        </div>
      </div>
      <div className="formulario">
        <label className="campo">
          Nombre
          <input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder={TIPOS_EVENTO[tipo].nombre} />
        </label>
        <label className="campo">
          Desde
          <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} required />
        </label>
        <label className="campo">
          Hasta (si dura más de un día)
          <input type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} />
        </label>
      </div>
      <div className="campo">
        Potreros (sin marcar ninguno = todo el campo)
        <div className="chips-tipo" role="group" aria-label="Potreros">
          {incluidos.map((f) => {
            const marcado = potreros.includes(f.potrero.id)
            return (
              <button
                type="button"
                key={f.potrero.id}
                className="chip"
                aria-pressed={marcado}
                onClick={() => setPotreros(marcado ? potreros.filter((x) => x !== f.potrero.id) : [...potreros, f.potrero.id])}
              >
                {f.potrero.nombre}
              </button>
            )
          })}
        </div>
      </div>
      <label className="check-texto">
        <input type="checkbox" checked={bloquea} onChange={(e) => setBloquea(e.target.checked)} />
        No se puede pastorear durante el evento (el plan avisa si cae un pastoreo ahí)
      </label>
      <label className="campo">
        Notas
        <textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={2} />
      </label>
      {error && <div className="error">{error}</div>}
      <div className="acciones">
        <button className="boton boton-principal" type="submit">
          Guardar
        </button>
        {borrar && (
          <button className="boton boton-peligro" type="button" onClick={borrar}>
            Borrar evento
          </button>
        )}
      </div>
    </form>
  )
}

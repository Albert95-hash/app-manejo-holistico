// Administración de campos (decisión v1.2, SPEC 11): cada campo es independiente, con sus células
// (cada una con su rodeo y su plan) y sus potreros. Los potreros se cargan con superficie declarada;
// el dibujo en el mapa llega con la pantalla Mapa.
import { useState, type ReactNode } from 'react'
import { fechaLarga, num } from '../../formato'
import {
  COLORES_CELULA,
  activar,
  borrarCampo,
  borrarCelula,
  borrarPotrero,
  crearCampo,
  crearCelula,
  crearPlanAbierto,
  editarCelula,
  finalizarPlan,
  guardarPotreroSimple,
  planesDeCelula,
  renombrarCampo,
  type CampoResumen,
  type CelulaResumen,
} from '../../servicios/campos'
import type { Plan, Potrero } from '../../../motor/tipos'
import { superficiePotrero } from '../../../motor/comunes'
import { PuntoColor } from '../componentes/SelectorCelula'
import { useHolos } from '../estado'
import { Cerrar } from '../iconos'

type Edicion =
  | { que: 'campo'; campo?: CampoResumen }
  | { que: 'celula'; campo: CampoResumen; celula?: CelulaResumen }
  | { que: 'potrero'; campo: CampoResumen; potrero?: Potrero }
  | { que: 'planes'; celula: CelulaResumen }

const ESTADO_PLAN: Record<string, string> = { activo: 'Activo', borrador: 'Borrador', finalizado: 'Finalizado' }

export function Campos({ verCelula }: { verCelula: () => void }) {
  const { db, campos, celulaId, elegir, recargar } = useHolos()
  const [edicion, setEdicion] = useState<Edicion | null>(null)
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

  const hacer = async (accion: () => Promise<unknown>, ok?: string) => {
    try {
      await accion()
      await recargar()
      setMensaje(ok ? { tipo: 'ok', texto: ok } : null)
      return true
    } catch (e) {
      setMensaje({ tipo: 'error', texto: (e as Error).message })
      return false
    }
  }

  return (
    <div className="plan">
      <section className="panel seccion">
        <header>
          <h2>Campos</h2>
          <button className="boton boton-principal" onClick={() => setEdicion({ que: 'campo' })}>
            Nuevo campo
          </button>
        </header>
        <div className="secundario">
          Cada campo es independiente: sus potreros, sus células y sus planes no se mezclan con los de otro campo. Una célula es un rodeo con su propio
          circuito de potreros y su propio plan (por ejemplo, madres con cría en una célula y toros en otra).
        </div>
        {mensaje && <div className={mensaje.tipo === 'ok' ? 'aviso-ok' : 'error'}>{mensaje.texto}</div>}
      </section>

      {campos.length === 0 && <section className="panel">Todavía no hay campos. Tocá "Nuevo campo".</section>}

      {campos.map((c) => {
        const sinCelula = c.potreros.filter((p) => !p.celula_id)
        return (
          <section key={c.campo.id} className="panel seccion">
            <header>
              <h2>{c.campo.nombre}</h2>
              <div className="acciones">
                <button className="boton" onClick={() => setEdicion({ que: 'campo', campo: c })}>
                  Renombrar
                </button>
                <button
                  className="boton boton-peligro"
                  onClick={() =>
                    confirm(`¿Borrar el campo "${c.campo.nombre}" con sus ${c.celulas.length} células, ${c.potreros.length} potreros y sus planes?`) &&
                    hacer(() => borrarCampo(db, c.campo.id), 'Campo borrado.')
                  }
                >
                  Borrar
                </button>
              </div>
            </header>

            <div className="entre">
              <div className="etiqueta">Células</div>
              <button className="boton" onClick={() => setEdicion({ que: 'celula', campo: c })}>
                Nueva célula
              </button>
            </div>
            {c.celulas.length === 0 && <div className="secundario">Sin células. Creá una para armar el plan de un rodeo.</div>}
            <div className="lista-movimientos">
              {c.celulas.map((cel) => (
                <div key={cel.celula.id} className="item item-celula">
                  <div>
                    <PuntoColor color={cel.celula.color} /> <strong>{cel.celula.nombre}</strong>
                    {cel.rodeo && <> · rodeo {cel.rodeo.nombre}</>}
                    <div className="secundario">
                      {cel.potreros} potreros · {cel.plan ? `${cel.plan.nombre} (${ESTADO_PLAN[cel.plan.estado].toLowerCase()})` : 'sin plan'}
                      {cel.celula.id === celulaId && ' · en pantalla'}
                    </div>
                  </div>
                  <div className="acciones">
                    <button
                      className="boton boton-principal"
                      onClick={async () => {
                        await elegir(cel.celula.id)
                        verCelula()
                      }}
                    >
                      Ver
                    </button>
                    <button className="boton" onClick={() => setEdicion({ que: 'planes', celula: cel })}>
                      Planes
                    </button>
                    <button className="boton" onClick={() => setEdicion({ que: 'celula', campo: c, celula: cel })}>
                      Editar
                    </button>
                    <button
                      className="boton boton-peligro"
                      onClick={() =>
                        confirm(`¿Borrar la célula "${cel.celula.nombre}" con su rodeo y sus planes? Sus potreros quedan en el campo, sin célula.`) &&
                        hacer(() => borrarCelula(db, cel.celula.id), 'Célula borrada.')
                      }
                    >
                      Borrar
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="entre">
              <div className="etiqueta">
                Potreros · {c.potreros.length} · {num(c.potreros.reduce((s, p) => s + (superficiePotrero(p) ?? 0), 0))} ha
              </div>
              <button className="boton" onClick={() => setEdicion({ que: 'potrero', campo: c })}>
                Agregar potrero
              </button>
            </div>
            {c.potreros.length === 0 && <div className="secundario">Sin potreros. Agregalos con su superficie; el dibujo en el mapa viene después.</div>}
            <div className="tabla-caja">
              <table>
                <tbody>
                  {c.potreros.map((p) => {
                    const cel = c.celulas.find((x) => x.celula.id === p.celula_id)
                    return (
                      <tr key={p.id}>
                        <td>
                          <strong>{p.nombre}</strong>
                        </td>
                        <td className="numero">{num(superficiePotrero(p) ?? 0)} ha</td>
                        <td>{cel ? <><PuntoColor color={cel.celula.color} /> {cel.celula.nombre}</> : <span className="secundario">sin célula</span>}</td>
                        <td style={{ textAlign: 'right' }}>
                          <button className="boton" onClick={() => setEdicion({ que: 'potrero', campo: c, potrero: p })}>
                            Editar
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {sinCelula.length > 0 && c.celulas.length > 0 && (
              <div className="secundario">{sinCelula.length} potreros sin célula: no entran en ningún plan hasta que les asignes una.</div>
            )}
          </section>
        )
      })}

      {edicion && (
        <Dialogo titulo={tituloEdicion(edicion)} cerrar={() => setEdicion(null)}>
          {edicion.que === 'campo' && (
            <FormCampo
              inicial={edicion.campo?.campo.nombre ?? ''}
              guardar={async (nombre) => {
                const ed = edicion
                const ok = await hacer(
                  async () => {
                    if (ed.campo) await renombrarCampo(db, ed.campo.campo.id, nombre)
                    else await crearCampo(db, nombre)
                  },
                  ed.campo ? 'Campo renombrado.' : `Campo "${nombre.trim()}" creado. Ahora agregale una célula y sus potreros.`,
                )
                if (ok) setEdicion(null)
              }}
            />
          )}
          {edicion.que === 'celula' && (
            <FormCelula
              edicion={edicion}
              guardar={async (d) => {
                const ed = edicion
                let nuevaId: string | null = null
                const ok = await hacer(
                  async () => {
                    if (ed.celula) await editarCelula(db, ed.celula.celula.id, d)
                    else nuevaId = (await crearCelula(db, ed.campo.campo.id, d)).id
                  },
                  ed.celula ? 'Célula guardada.' : `Célula "${d.nombre.trim()}" creada.`,
                )
                if (ok) {
                  setEdicion(null)
                  if (nuevaId && !celulaId) await elegir(nuevaId)
                }
              }}
            />
          )}
          {edicion.que === 'potrero' && (
            <FormPotrero
              edicion={edicion}
              guardar={async (d) => {
                const ok = await hacer(() => guardarPotreroSimple(db, d), edicion.potrero ? 'Potrero guardado.' : `Potrero "${d.nombre.trim()}" agregado.`)
                if (ok) setEdicion(null)
              }}
              borrar={
                edicion.potrero
                  ? async () => {
                      const p = edicion.potrero!
                      if (!confirm(`¿Borrar el potrero "${p.nombre}"?`)) return
                      if (await hacer(() => borrarPotrero(db, p.id), 'Potrero borrado.')) setEdicion(null)
                    }
                  : undefined
              }
            />
          )}
          {edicion.que === 'planes' && <PlanesCelula celula={edicion.celula} hacer={hacer} />}
          {mensaje?.tipo === 'error' && <div className="error">{mensaje.texto}</div>}
        </Dialogo>
      )}
    </div>
  )
}

function tituloEdicion(e: Edicion): string {
  if (e.que === 'campo') return e.campo ? 'Renombrar campo' : 'Nuevo campo'
  if (e.que === 'celula') return e.celula ? `Editar ${e.celula.celula.nombre}` : `Nueva célula en ${e.campo.campo.nombre}`
  if (e.que === 'potrero') return e.potrero ? `Editar potrero ${e.potrero.nombre}` : `Nuevo potrero en ${e.campo.campo.nombre}`
  return `Planes de ${e.celula.celula.nombre}`
}

export function Dialogo({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: ReactNode }) {
  return (
    <div className="fondo-dialogo" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.target === e.currentTarget && cerrar()}>
      <div className="dialogo">
        <div className="entre">
          <h2>{titulo}</h2>
          <button className="boton boton-icono" aria-label="Cerrar" onClick={cerrar}>
            <Cerrar />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

function FormCampo({ inicial, guardar }: { inicial: string; guardar: (nombre: string) => void }) {
  const [nombre, setNombre] = useState(inicial)
  return (
    <form
      className="seccion"
      onSubmit={(e) => {
        e.preventDefault()
        guardar(nombre)
      }}
    >
      <label className="campo">
        Nombre del campo
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: La Esperanza" autoFocus />
      </label>
      <button className="boton boton-principal" type="submit">
        Guardar
      </button>
    </form>
  )
}

function FormCelula({
  edicion,
  guardar,
}: {
  edicion: Extract<Edicion, { que: 'celula' }>
  guardar: (d: { nombre: string; rodeo: string; color: string }) => void
}) {
  const n = edicion.campo.celulas.length
  const [nombre, setNombre] = useState(edicion.celula?.celula.nombre ?? `Célula ${n + 1}`)
  const [rodeo, setRodeo] = useState(edicion.celula?.rodeo?.nombre ?? '')
  const [color, setColor] = useState(edicion.celula?.celula.color ?? COLORES_CELULA[n % COLORES_CELULA.length])
  return (
    <form
      className="seccion"
      onSubmit={(e) => {
        e.preventDefault()
        guardar({ nombre, rodeo, color })
      }}
    >
      <div className="formulario">
        <label className="campo">
          Nombre de la célula
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>
        <label className="campo">
          Nombre del rodeo
          <input value={rodeo} onChange={(e) => setRodeo(e.target.value)} placeholder="Ej.: Madres con cría" autoFocus />
        </label>
      </div>
      <div className="campo">
        Color en el mapa
        <div className="colores" role="group" aria-label="Color">
          {COLORES_CELULA.map((c) => (
            <button type="button" key={c} aria-pressed={c === color} aria-label={`Color ${c}`} style={{ background: c }} onClick={() => setColor(c)} />
          ))}
        </div>
      </div>
      <button className="boton boton-principal" type="submit">
        Guardar
      </button>
    </form>
  )
}

function FormPotrero({
  edicion,
  guardar,
  borrar,
}: {
  edicion: Extract<Edicion, { que: 'potrero' }>
  guardar: (d: { id?: string; campo_id: string; celula_id: string | null; nombre: string; superficie_declarada_ha: number | null }) => void
  borrar?: () => void
}) {
  const p = edicion.potrero
  const [nombre, setNombre] = useState(p?.nombre ?? '')
  const [ha, setHa] = useState(p?.superficie_declarada_ha != null ? String(p.superficie_declarada_ha).replace('.', ',') : '')
  const [celula, setCelula] = useState<string>(p ? (p.celula_id ?? '') : (edicion.campo.celulas[0]?.celula.id ?? ''))
  return (
    <form
      className="seccion"
      onSubmit={(e) => {
        e.preventDefault()
        const valor = ha.trim() === '' ? null : Number(ha.replace(',', '.'))
        guardar({
          ...(p ? { id: p.id } : {}),
          campo_id: edicion.campo.campo.id,
          celula_id: celula || null,
          nombre,
          superficie_declarada_ha: valor != null && Number.isFinite(valor) ? valor : valor === null ? null : NaN,
        })
      }}
    >
      <div className="formulario">
        <label className="campo">
          Nombre
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Potrero 1" autoFocus />
        </label>
        <label className="campo">
          Superficie (ha)
          <input value={ha} onChange={(e) => setHa(e.target.value)} inputMode="decimal" placeholder="Ej.: 12,5" />
        </label>
        <label className="campo">
          Célula
          <select value={celula} onChange={(e) => setCelula(e.target.value)}>
            <option value="">Sin célula</option>
            {edicion.campo.celulas.map((c) => (
              <option key={c.celula.id} value={c.celula.id}>
                {c.celula.nombre}
                {c.rodeo ? ` (${c.rodeo.nombre})` : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
      {p?.celula_id && celula !== p.celula_id && (
        <div className="secundario">Al cambiarlo de célula, sigue en el plan anterior hasta que lo saques en la pantalla Plan de esa célula.</div>
      )}
      <div className="acciones">
        <button className="boton boton-principal" type="submit">
          Guardar
        </button>
        {borrar && (
          <button className="boton boton-peligro" type="button" onClick={borrar}>
            Borrar potrero
          </button>
        )}
      </div>
    </form>
  )
}

function PlanesCelula({ celula, hacer }: { celula: CelulaResumen; hacer: (a: () => Promise<unknown>, ok?: string) => Promise<boolean> }) {
  const { db } = useHolos()
  const [planes, setPlanes] = useState<Plan[] | null>(null)
  const leer = async () => setPlanes(await planesDeCelula(db, celula.celula.id))
  if (planes === null) void leer()
  const accion = async (a: () => Promise<unknown>, ok: string) => {
    await hacer(a, ok)
    await leer()
  }
  return (
    <div className="seccion">
      <NuevoPlan celulaId={celula.celula.id} alCrear={leer} />
      <div className="lista-movimientos">
        {(planes ?? []).map((p) => (
          <div key={p.id} className="item item-celula">
            <div>
              <strong>{p.nombre}</strong> · {ESTADO_PLAN[p.estado]}
              <div className="secundario">
                Plan {p.tipo} · {fechaLarga(p.fecha_inicio)} al {fechaLarga(p.fecha_fin)}
              </div>
            </div>
            <div className="acciones">
              {p.estado === 'borrador' && (
                <button className="boton" onClick={() => accion(() => activar(db, p.id), `Plan "${p.nombre}" activado.`)}>
                  Activar
                </button>
              )}
              {p.estado === 'activo' && (
                <button
                  className="boton"
                  onClick={() =>
                    confirm(`¿Dar por terminado el plan "${p.nombre}"? Queda guardado con su registro, pero ya no se puede mover el rodeo en él.`) &&
                    accion(() => finalizarPlan(db, p.id), `Plan "${p.nombre}" finalizado.`)
                  }
                >
                  Finalizar
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Formulario corto para crear un plan abierto en borrador (se completa en la pantalla Plan). */
export function NuevoPlan({ celulaId, alCrear }: { celulaId: string; alCrear?: (planId: string) => void }) {
  const { db, instante, recargar } = useHolos()
  const [nombre, setNombre] = useState(`Plan ${instante.fecha.slice(0, 4)}-${String(Number(instante.fecha.slice(0, 4)) + 1).slice(2)}`)
  const [inicio, setInicio] = useState(instante.fecha)
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      className="seccion"
      onSubmit={async (e) => {
        e.preventDefault()
        try {
          const plan = await crearPlanAbierto(db, celulaId, { nombre, fecha_inicio: inicio })
          setError(null)
          await recargar()
          alCrear?.(plan.id)
        } catch (err) {
          setError((err as Error).message)
        }
      }}
    >
      <div className="etiqueta">Nuevo plan abierto</div>
      <div className="formulario">
        <label className="campo">
          Nombre
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>
        <label className="campo">
          Empieza el
          <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
        </label>
      </div>
      <div className="secundario">
        Se crea en borrador por 180 días, con todos los potreros de la célula y valores de partida (recuperación de 60 a 120 días). Después lo ajustás en
        la pantalla Plan y lo activás.
      </div>
      <button className="boton boton-principal" type="submit">
        Crear plan
      </button>
      {error && <div className="error">{error}</div>}
    </form>
  )
}

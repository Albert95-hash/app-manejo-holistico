// Eventos del campo (SPEC 5.3 Evento, 3.2 paso 5, 3.4): servicio, parición, esquila, marcación…
// Se dibujan en el calendario con una línea cortada distinta para cada tipo. Los que bloquean el
// pastoreo los usa el motor (CA-04, AL-09).

import type { HolosDB } from '../../datos/db'
import { actualizar, borrar, crear, ErrorDatos, relojDelSistema, type Reloj } from '../../datos/registros'
import type { Evento, Fecha, TipoEvento } from '../../motor/tipos'

export interface TipoEventoInfo {
  nombre: string
  color: string
  /** Trazo de la línea: largo de cada tramo y de cada hueco, en píxeles (como un SVG dasharray). */
  trazo: number[]
  /** Cómo se ve, para la lista: "— — —", "- · - ·"… */
  dibujo: string
  /** Si al crearlo se propone que bloquee el pastoreo. */
  bloquea: boolean
}

export const TIPOS_EVENTO: Record<TipoEvento, TipoEventoInfo> = {
  servicio: { nombre: 'Servicio', color: '#b0408a', trazo: [8, 5], dibujo: '— — —', bloquea: false },
  paricion: { nombre: 'Parición', color: '#2f7d4f', trazo: [8, 3, 2, 3], dibujo: '— · — ·', bloquea: false },
  marcacion: { nombre: 'Marcación', color: '#a5641a', trazo: [8, 3, 2, 3, 2, 3], dibujo: '— · · —', bloquea: false },
  esquila: { nombre: 'Esquila', color: '#2a6fb0', trazo: [2, 4], dibujo: '· · · ·', bloquea: false },
  destete: { nombre: 'Destete', color: '#6b4fb5', trazo: [4, 4], dibujo: '- - - -', bloquea: false },
  sanidad: { nombre: 'Sanidad', color: '#c0392b', trazo: [14, 4, 2, 4], dibujo: '—— · ——', bloquea: false },
  potrero_no_disponible: { nombre: 'Potrero no disponible', color: '#555555', trazo: [14, 6], dibujo: '—— ——', bloquea: true },
  otro: { nombre: 'Otro', color: '#7a7a7a', trazo: [3, 7], dibujo: '·  ·  ·', bloquea: false },
}

export const ORDEN_TIPOS: TipoEvento[] = ['servicio', 'paricion', 'marcacion', 'esquila', 'destete', 'sanidad', 'potrero_no_disponible', 'otro']

/** Fondo CSS de una línea vertical cortada con el trazo del tipo. */
export function fondoTrazo(t: TipoEventoInfo): string {
  let pos = 0
  const partes: string[] = []
  t.trazo.forEach((largo, i) => {
    const color = i % 2 === 0 ? t.color : 'transparent'
    partes.push(`${color} ${pos}px ${pos + largo}px`)
    pos += largo
  })
  return `repeating-linear-gradient(to bottom, ${partes.join(', ')})`
}

export interface DatosEvento {
  tipo: TipoEvento
  titulo: string
  fecha_desde: Fecha
  /** Vacío = el mismo día. */
  fecha_hasta: Fecha | null
  potrero_ids: string[]
  bloquea_pastoreo: boolean
  notas: string | null
}

function validar(d: DatosEvento): Omit<Evento, 'id' | 'created_at' | 'updated_at' | 'deleted_at' | 'campo_id'> {
  const titulo = d.titulo.trim() || TIPOS_EVENTO[d.tipo].nombre
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha_desde)) throw new ErrorDatos('Falta la fecha del evento.')
  const hasta = d.fecha_hasta || d.fecha_desde
  if (hasta < d.fecha_desde) throw new ErrorDatos('La fecha de fin no puede ser anterior a la de inicio.')
  return { tipo: d.tipo, titulo, fecha_desde: d.fecha_desde, fecha_hasta: hasta, potrero_ids: [...d.potrero_ids], bloquea_pastoreo: d.bloquea_pastoreo, notas: d.notas?.trim() || null }
}

/** Crea o modifica un evento del campo. */
export async function guardarEvento(db: HolosDB, campoId: string, d: DatosEvento, id: string | null, reloj: Reloj = relojDelSistema): Promise<Evento> {
  const datos = validar(d)
  if (id) return actualizar(db.eventos, id, datos, reloj)
  return crear(db.eventos, { campo_id: campoId, ...datos }, reloj)
}

export async function borrarEvento(db: HolosDB, id: string, reloj: Reloj = relojDelSistema): Promise<void> {
  await borrar(db.eventos, id, reloj)
}

/** Eventos que tocan el intervalo [desde, hasta], ordenados por fecha. */
export function eventosEntre(eventos: Evento[], desde: Fecha, hasta: Fecha): Evento[] {
  return eventos.filter((e) => e.fecha_hasta >= desde && e.fecha_desde <= hasta).sort((a, b) => a.fecha_desde.localeCompare(b.fecha_desde))
}

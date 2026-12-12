// SPEC 8.2 — Copia de seguridad: exportar todos los datos a un archivo JSON e importarlo en otro
// dispositivo o en el mismo. La importación reemplaza los datos (la confirmación la pide la interfaz).
// También sirve para pasar los datos de un dispositivo a otro (la v1 no sincroniza, SPEC 9).

import type { RegistroBase } from '../motor/tipos'
import { TABLAS, type HolosDB, type NombreTabla } from './db'
import { relojDelSistema, type Reloj } from './registros'

export const FORMATO_COPIA = 'holos-copia'
/** 2: se agregó la tabla `contextos` (contexto holístico). Las copias de la versión 1 se leen igual. */
export const VERSION_COPIA = 2

export interface CopiaSeguridad {
  formato: typeof FORMATO_COPIA
  version: number
  /** Fecha y hora ISO de la exportación. */
  exportada_en: string
  tablas: Record<NombreTabla, RegistroBase[]>
}

export class ErrorCopia extends Error {
  constructor(mensaje: string) {
    super(mensaje)
    this.name = 'ErrorCopia'
  }
}

// ---------- Fotos (Blob) dentro del JSON ----------

interface BlobEnJson {
  __tipo: 'blob'
  mime: string
  base64: string
}

async function blobABase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binario = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binario)
}

function base64ABlob(base64: string, mime: string): Blob {
  const binario = atob(base64)
  const bytes = new Uint8Array(binario.length)
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

const esBlobEnJson = (v: unknown): v is BlobEnJson =>
  typeof v === 'object' && v !== null && (v as BlobEnJson).__tipo === 'blob' && typeof (v as BlobEnJson).base64 === 'string'

async function serializarRegistro(r: RegistroBase): Promise<RegistroBase> {
  const salida: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(r)) {
    salida[k] = v instanceof Blob ? ({ __tipo: 'blob', mime: v.type, base64: await blobABase64(v) } satisfies BlobEnJson) : v
  }
  return salida as unknown as RegistroBase
}

function deserializarRegistro(r: Record<string, unknown>): RegistroBase {
  const salida: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(r)) salida[k] = esBlobEnJson(v) ? base64ABlob(v.base64, v.mime) : v
  return salida as unknown as RegistroBase
}

// ---------- Exportar ----------

/** Lee todas las tablas (incluidos los registros borrados lógicamente) y arma la copia. */
export async function armarCopia(db: HolosDB, reloj: Reloj = relojDelSistema): Promise<CopiaSeguridad> {
  const tablas = {} as Record<NombreTabla, RegistroBase[]>
  await db.transaction('r', TABLAS.map((t) => db.tablaPorNombre(t)), async () => {
    for (const t of TABLAS) tablas[t] = await db.tablaPorNombre(t).toArray()
  })
  for (const t of TABLAS) tablas[t] = await Promise.all(tablas[t].map(serializarRegistro))
  return { formato: FORMATO_COPIA, version: VERSION_COPIA, exportada_en: reloj.ahora(), tablas }
}

/** Texto JSON de la copia, listo para guardar en un archivo. */
export async function exportarCopia(db: HolosDB, reloj: Reloj = relojDelSistema): Promise<string> {
  return JSON.stringify(await armarCopia(db, reloj))
}

/** Nombre sugerido para el archivo: holos-copia-AAAA-MM-DD.json. */
export function nombreArchivoCopia(fechaHoraIso: string): string {
  return `holos-copia-${fechaHoraIso.slice(0, 10)}.json`
}

// ---------- Importar ----------

/**
 * Lee y valida el texto de un archivo de copia. No toca la base: si algo está mal, lanza ErrorCopia
 * con un mensaje para el usuario.
 */
export function leerCopia(texto: string): CopiaSeguridad {
  let datos: unknown
  try {
    datos = JSON.parse(texto)
  } catch {
    throw new ErrorCopia('el archivo no es una copia de HOLOS (no se pudo leer)')
  }
  const d = datos as Partial<CopiaSeguridad>
  if (typeof d !== 'object' || d === null || d.formato !== FORMATO_COPIA) {
    throw new ErrorCopia('el archivo no es una copia de HOLOS')
  }
  if (typeof d.version !== 'number' || d.version > VERSION_COPIA) {
    throw new ErrorCopia('la copia es de una versión más nueva de HOLOS: actualizá la app antes de importarla')
  }
  if (typeof d.tablas !== 'object' || d.tablas === null) throw new ErrorCopia('la copia está incompleta')
  const tablas = {} as Record<NombreTabla, RegistroBase[]>
  for (const t of TABLAS) {
    const filas = (d.tablas as Record<string, unknown>)[t] ?? []
    if (!Array.isArray(filas)) throw new ErrorCopia(`la copia está dañada (tabla ${t})`)
    tablas[t] = filas.map((f) => {
      if (typeof f !== 'object' || f === null || typeof (f as RegistroBase).id !== 'string') {
        throw new ErrorCopia(`la copia está dañada (un registro de ${t} no tiene id)`)
      }
      return deserializarRegistro(f as Record<string, unknown>)
    })
  }
  const desconocidas = Object.keys(d.tablas).filter((t) => !TABLAS.includes(t as NombreTabla))
  if (desconocidas.length > 0) throw new ErrorCopia(`la copia tiene datos que esta versión no conoce: ${desconocidas.join(', ')}`)
  return { formato: FORMATO_COPIA, version: d.version, exportada_en: String(d.exportada_en ?? ''), tablas }
}

/** Cantidad de registros vigentes por tabla, para mostrar antes de confirmar la importación. */
export function resumenCopia(copia: CopiaSeguridad): Record<NombreTabla, number> {
  const resumen = {} as Record<NombreTabla, number>
  for (const t of TABLAS) resumen[t] = copia.tablas[t].filter((r) => r.deleted_at == null).length
  return resumen
}

/**
 * Reemplaza todos los datos del dispositivo por los de la copia. Es todo o nada: si algo falla en
 * el medio, los datos anteriores quedan como estaban.
 */
export async function importarCopia(db: HolosDB, copia: CopiaSeguridad): Promise<void> {
  await db.transaction('rw', TABLAS.map((t) => db.tablaPorNombre(t)), async () => {
    for (const t of TABLAS) {
      const tabla = db.tablaPorNombre(t)
      await tabla.clear()
      await tabla.bulkAdd(copia.tablas[t])
    }
  })
}

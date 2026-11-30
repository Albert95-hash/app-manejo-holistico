// Operaciones comunes a todos los registros (SPEC 5): id UUID generado en el dispositivo,
// created_at / updated_at y borrado lógico con deleted_at.

import type { Table } from 'dexie'
import type { RegistroBase } from '../motor/tipos'

/**
 * Tabla de Dexie cuya clave es `id`. El tipo de inserción queda abierto porque Dexie lo deriva de
 * cada entidad; los registros se arman completos con `nuevoRegistro`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type TablaDe<T> = Table<T, string, any>

/** Fuente de la hora y de los ids. Se inyecta para poder probar sin depender del reloj real. */
export interface Reloj {
  /** Fecha y hora ISO. */
  ahora(): string
  /** UUID v4. */
  nuevoId(): string
}

export const relojDelSistema: Reloj = {
  ahora: () => new Date().toISOString(),
  nuevoId: () => crypto.randomUUID(),
}

/** Datos de un registro sin los campos que pone el sistema. */
export type Nuevo<T extends RegistroBase> = Omit<T, keyof RegistroBase> & { id?: string }

/** Error de una regla de guardado (SPEC 3, criterios de aceptación). */
export class ErrorDatos extends Error {
  constructor(mensaje: string) {
    super(mensaje)
    this.name = 'ErrorDatos'
  }
}

/** Arma un registro nuevo con id y fechas. */
export function nuevoRegistro<T extends RegistroBase>(datos: Nuevo<T>, reloj: Reloj = relojDelSistema): T {
  const ahora = reloj.ahora()
  return { ...datos, id: datos.id ?? reloj.nuevoId(), created_at: ahora, updated_at: ahora, deleted_at: null } as unknown as T
}

/** Crea y guarda un registro. */
export async function crear<T extends RegistroBase>(tabla: TablaDe<T>, datos: Nuevo<T>, reloj: Reloj = relojDelSistema): Promise<T> {
  const registro = nuevoRegistro<T>(datos, reloj)
  await tabla.add(registro)
  return registro
}

/** Modifica un registro vigente y actualiza updated_at. */
export async function actualizar<T extends RegistroBase>(
  tabla: TablaDe<T>,
  id: string,
  cambios: Partial<Omit<T, keyof RegistroBase>>,
  reloj: Reloj = relojDelSistema,
): Promise<T> {
  const actual = await tabla.get(id)
  if (!actual || actual.deleted_at !== null) throw new ErrorDatos('el registro no existe o está borrado')
  const nuevo = { ...actual, ...cambios, updated_at: reloj.ahora() } as T
  await tabla.put(nuevo)
  return nuevo
}

/** Borrado lógico (SPEC 5): marca deleted_at. La confirmación la pide la interfaz (SPEC 8.2). */
export async function borrar<T extends RegistroBase>(tabla: TablaDe<T>, id: string, reloj: Reloj = relojDelSistema): Promise<void> {
  const actual = await tabla.get(id)
  if (!actual || actual.deleted_at !== null) return
  const ahora = reloj.ahora()
  await tabla.put({ ...actual, deleted_at: ahora, updated_at: ahora })
}

/** Deshace un borrado lógico. */
export async function restaurar<T extends RegistroBase>(tabla: TablaDe<T>, id: string, reloj: Reloj = relojDelSistema): Promise<void> {
  const actual = await tabla.get(id)
  if (!actual || actual.deleted_at === null) return
  await tabla.put({ ...actual, deleted_at: null, updated_at: reloj.ahora() })
}

/** Registros vigentes (no borrados), opcionalmente filtrados por un índice. */
export async function vigentes<T extends RegistroBase>(
  tabla: TablaDe<T>,
  filtro?: { indice: string; valor: string },
): Promise<T[]> {
  const coleccion = filtro ? tabla.where(filtro.indice).equals(filtro.valor) : tabla.toCollection()
  return coleccion.filter((r) => r.deleted_at === null).toArray()
}

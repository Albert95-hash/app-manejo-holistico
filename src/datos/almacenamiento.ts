// SPEC 8.1 — Almacenamiento persistente: se le pide al navegador que no borre los datos de la app
// cuando el dispositivo se queda sin espacio. En Chrome para Android se concede casi siempre si la
// app está instalada en la pantalla de inicio.

export interface EstadoAlmacenamiento {
  /** True si el navegador garantiza no borrar los datos. */
  persistente: boolean
  /** Bytes usados y disponibles (aproximados). Null si el navegador no lo informa. */
  usado: number | null
  disponible: number | null
}

/** Pide almacenamiento persistente. Devuelve true si quedó concedido. */
export async function pedirAlmacenamientoPersistente(): Promise<boolean> {
  const storage = globalThis.navigator?.storage
  if (!storage?.persist) return false
  if (storage.persisted && (await storage.persisted())) return true
  return storage.persist()
}

/** Estado actual del almacenamiento, para mostrarlo en Ajustes. */
export async function estadoAlmacenamiento(): Promise<EstadoAlmacenamiento> {
  const storage = globalThis.navigator?.storage
  const persistente = storage?.persisted ? await storage.persisted() : false
  const estimacion = storage?.estimate ? await storage.estimate() : null
  return { persistente, usado: estimacion?.usage ?? null, disponible: estimacion?.quota ?? null }
}

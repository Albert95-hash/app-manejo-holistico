// Utilidades para probar la capa de datos con una base IndexedDB en memoria.
import { HolosDB, type Reloj } from '../../src/datos'

/** Base nueva y vacía para cada prueba. */
export function baseNueva(): HolosDB {
  return new HolosDB(`prueba-${crypto.randomUUID()}`)
}

/** Reloj de prueba: la hora avanza un minuto por llamada y los ids son correlativos. */
export function relojDePrueba(): Reloj {
  let minuto = 0
  let id = 0
  return {
    ahora: () => new Date(Date.UTC(2026, 10, 30, 12, minuto++)).toISOString(),
    nuevoId: () => `id-${++id}`,
  }
}

// Colores y nombres de los estados del potrero (RG-06). Colores en docs/DISENO.md.
import type { EstadoPotrero } from '../../motor/registro'

export const ESTADOS: Record<EstadoPotrero, { nombre: string; color: string }> = {
  ocupado: { nombre: 'Ocupado', color: 'var(--e-ocupado)' },
  en_recuperacion: { nombre: 'En recuperación', color: 'var(--e-recuperacion)' },
  recuperado: { nombre: 'Recuperado', color: 'var(--e-recuperado)' },
  pendiente: { nombre: 'Pendiente', color: 'var(--e-pendiente)' },
  pastoreado: { nombre: 'Pastoreado', color: 'var(--e-pastoreado)' },
  fuera_de_plan: { nombre: 'Fuera del plan', color: 'var(--e-fuera)' },
  bloqueado: { nombre: 'Bloqueado', color: 'var(--e-bloqueado)' },
}

/** Vuelta corta (TP mínimo) o larga (TP máximo), PA-10. */
export const nombreTasa = (t: 'rapida' | 'lenta' | null | undefined) => (t === 'lenta' ? 'larga' : 'corta')
export const colorTasa = (t: 'rapida' | 'lenta' | null | undefined) => (t === 'lenta' ? 'var(--larga)' : 'var(--corta)')

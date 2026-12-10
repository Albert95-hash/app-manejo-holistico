// Formato para la pantalla (SPEC 8.3): coma decimal y fechas dd/mm/aaaa.
// El motor trabaja con punto decimal y fechas ISO; la conversión se hace solo acá.

import { formatearNumero } from '../motor/comunes'
import type { Fecha, Instante } from '../motor/tipos'

/** Número con coma decimal y hasta `decimales` decimales, sin ceros de relleno. */
export function num(x: number | null | undefined, decimales = 2): string {
  if (x == null || !Number.isFinite(x)) return '—'
  return formatearNumero(x, decimales).replace('.', ',')
}

/** Número con exactamente `decimales` decimales (superficies: SPEC 3.1 pide 2). */
export function numFijo(x: number | null | undefined, decimales = 2): string {
  if (x == null || !Number.isFinite(x)) return '—'
  return x.toFixed(decimales).replace('.', ',')
}

/** dd/mm/aaaa. */
export function fechaLarga(f: Fecha): string {
  const [a, m, d] = f.split('-')
  return `${d}/${m}/${a}`
}

/** dd/mm. */
export function fechaCorta(f: Fecha): string {
  const [, m, d] = f.split('-')
  return `${d}/${m}`
}

/** dd/mm AM. */
export function instanteCorto(i: Instante): string {
  return `${fechaCorta(i.fecha)} ${i.turno}`
}

/** dd/mm/aaaa AM. */
export function instanteLargo(i: Instante): string {
  return `${fechaLarga(i.fecha)} ${i.turno}`
}

/** Fecha local del dispositivo en ISO (no UTC: a la noche en Argentina UTC ya es otro día). */
export function fechaLocal(d: Date): Fecha {
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}

/** Instante actual: AM hasta las 12, PM después. */
export function instanteDe(d: Date): Instante {
  return { fecha: fechaLocal(d), turno: d.getHours() < 12 ? 'AM' : 'PM' }
}

/** hh:mm. */
export function hora(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** "1 día" / "3,5 días". */
export function dias(x: number): string {
  return `${num(x, 1)} ${Math.abs(x - 1) < 1e-9 ? 'día' : 'días'}`
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** `2026-12` → "dic 2026" (corto: "dic"). */
export function nombreMes(mes: string, corto = false): string {
  const [a, m] = mes.split('-')
  const n = MESES[Number(m) - 1]
  return corto ? n : `${n} ${a}`
}

/** Lee un número escrito con coma o punto decimal. Vacío o inválido → null. */
export function leerDecimal(texto: string): number | null {
  const t = texto.trim().replace(/\s/g, '')
  if (t === '') return null
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
  return Number.isFinite(n) ? n : null
}

/** Número para un campo de texto editable (coma decimal, sin redondear de más). */
export function aTexto(x: number | null | undefined): string {
  return x == null ? '' : String(Number(x.toFixed(6))).replace('.', ',')
}

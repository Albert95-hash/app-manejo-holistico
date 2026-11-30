// SPEC 8.2 — Exportar a CSV e importar la tabla de equivalencias EV desde CSV.
// Los CSV se escriben como los abre Excel en español (Argentina): separador punto y coma, coma
// decimal y marca BOM para que respete las tildes.

import { claveNormalizada } from '../motor/monitoreo'
import type { CategoriaAnimal, EquivalenciaEV } from '../motor/tipos'
import type { HolosDB } from './db'
import { crear, relojDelSistema, type Nuevo, type Reloj } from './registros'

const BOM = '﻿'
const SEP = ';'

export interface ColumnaCSV<T> {
  titulo: string
  valor: (fila: T) => string | number | boolean | null | undefined
}

function celda(v: string | number | boolean | null | undefined): string {
  if (v === null || v === undefined) return ''
  const texto = typeof v === 'number' ? String(v).replace('.', ',') : typeof v === 'boolean' ? (v ? 'sí' : 'no') : v
  return /[;"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto
}

/** Arma un CSV con una fila de títulos y una fila por elemento. */
export function aCSV<T>(columnas: ColumnaCSV<T>[], filas: T[]): string {
  const lineas = [columnas.map((c) => celda(c.titulo)).join(SEP), ...filas.map((f) => columnas.map((c) => celda(c.valor(f))).join(SEP))]
  return BOM + lineas.join('\r\n') + '\r\n'
}

/** Lee un CSV separado por punto y coma o por coma (se detecta en la primera línea). */
export function leerCSV(texto: string): string[][] {
  const limpio = texto.replace(/^﻿/, '')
  const primera = limpio.split(/\r?\n/, 1)[0] ?? ''
  const sep = primera.includes(';') ? ';' : ','
  const filas: string[][] = []
  let fila: string[] = []
  let actual = ''
  let entreComillas = false
  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i]
    if (entreComillas) {
      if (c === '"' && limpio[i + 1] === '"') {
        actual += '"'
        i++
      } else if (c === '"') entreComillas = false
      else actual += c
    } else if (c === '"') entreComillas = true
    else if (c === sep) {
      fila.push(actual)
      actual = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && limpio[i + 1] === '\n') i++
      fila.push(actual)
      filas.push(fila)
      fila = []
      actual = ''
    } else actual += c
  }
  if (actual !== '' || fila.length > 0) {
    fila.push(actual)
    filas.push(fila)
  }
  return filas.filter((f) => f.some((c) => c.trim() !== ''))
}

/** Número escrito con coma o punto decimal. Null si no es un número. */
export function leerNumero(texto: string): number | null {
  const t = texto.trim().replace(/\s/g, '')
  if (t === '') return null
  const normal = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t
  const n = Number(normal)
  return Number.isFinite(n) ? n : null
}

// ---------- Equivalencias EV ----------

/** Columnas del CSV de equivalencias (SPEC 5.2: "estas mismas columnas"; la categoría va por nombre). */
export const COLUMNAS_EQUIVALENCIAS = ['categoria', 'estado_fisiologico', 'peso_min_kg', 'peso_max_kg', 'ev', 'fuente'] as const

export interface ErrorLinea {
  /** Número de línea del archivo (la 1 son los títulos). */
  linea: number
  mensaje: string
}

export interface LecturaEquivalencias {
  validas: Nuevo<EquivalenciaEV>[]
  errores: ErrorLinea[]
}

/** Lee y valida un CSV de equivalencias EV. Las filas con errores se informan y no se cargan. */
export function leerEquivalenciasCSV(texto: string, categorias: Pick<CategoriaAnimal, 'id' | 'nombre'>[]): LecturaEquivalencias {
  const filas = leerCSV(texto)
  if (filas.length === 0) return { validas: [], errores: [{ linea: 1, mensaje: 'el archivo está vacío' }] }
  const titulos = filas[0].map((t) => claveNormalizada(t).replace(/ /g, '_'))
  const faltan = COLUMNAS_EQUIVALENCIAS.filter((c) => c !== 'fuente' && !titulos.includes(c))
  if (faltan.length > 0) return { validas: [], errores: [{ linea: 1, mensaje: `faltan columnas: ${faltan.join(', ')}` }] }
  const col = (fila: string[], nombre: string) => (fila[titulos.indexOf(nombre)] ?? '').trim()
  const porClave = new Map(categorias.map((c) => [claveNormalizada(c.nombre), c.id]))

  const validas: Nuevo<EquivalenciaEV>[] = []
  const errores: ErrorLinea[] = []
  filas.slice(1).forEach((fila, i) => {
    const linea = i + 2
    const categoria = col(fila, 'categoria')
    const categoria_id = porClave.get(claveNormalizada(categoria))
    const estado = col(fila, 'estado_fisiologico')
    const min = leerNumero(col(fila, 'peso_min_kg'))
    const max = leerNumero(col(fila, 'peso_max_kg'))
    const ev = leerNumero(col(fila, 'ev'))
    const problemas: string[] = []
    if (!categoria_id) problemas.push(`la categoría "${categoria}" no existe`)
    if (estado === '') problemas.push('falta el estado fisiológico')
    if (min === null || max === null) problemas.push('faltan los pesos')
    else if (!(min < max)) problemas.push('el peso mínimo tiene que ser menor que el máximo')
    if (ev === null || ev <= 0) problemas.push('el EV tiene que ser un número mayor que 0')
    if (problemas.length > 0) {
      errores.push({ linea, mensaje: problemas.join('; ') })
      return
    }
    validas.push({
      categoria_id: categoria_id as string,
      estado_fisiologico: estado,
      peso_min_kg: min as number,
      peso_max_kg: max as number,
      ev: ev as number,
      fuente: col(fila, 'fuente') || null,
    })
  })
  return { validas, errores }
}

/** Importa un CSV de equivalencias EV: guarda las filas válidas y devuelve los errores de las demás. */
export async function importarEquivalenciasCSV(db: HolosDB, texto: string, reloj: Reloj = relojDelSistema): Promise<LecturaEquivalencias> {
  const categorias = (await db.categorias.toArray()).filter((c) => c.deleted_at === null)
  const lectura = leerEquivalenciasCSV(texto, categorias)
  await db.transaction('rw', db.equivalencias, async () => {
    for (const e of lectura.validas) await crear(db.equivalencias, e, reloj)
  })
  return lectura
}

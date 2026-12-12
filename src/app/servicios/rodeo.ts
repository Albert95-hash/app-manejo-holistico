// SPEC 3.2 paso 3 y 5.2/5.3 — Composición del rodeo por mes (CM-04, CM-05, CM-06) y tabla de
// equivalencias EV (única para toda la app, decisión v1.2) con sus categorías.

import type { HolosDB } from '../../datos/db'
import { aCSV, COLUMNAS_EQUIVALENCIAS, importarEquivalenciasCSV, type LecturaEquivalencias } from '../../datos/csv'
import { ErrorDatos, actualizar, borrar, crear, relojDelSistema, vigentes, type Reloj } from '../../datos/registros'
import { evRodeo, evUnitario } from '../../motor/comunes'
import { claveNormalizada } from '../../motor/monitoreo'
import type { CategoriaAnimal, ComposicionRodeo, EquivalenciaEV, EspecieAnimal, Mes, Plan } from '../../motor/tipos'

/**
 * Estados fisiológicos sugeridos (SPEC 5.2: lista editable; se suman los que haya en la tabla).
 * Lista del autor (v1.3). "mantenimiento" es la vaca o la oveja vacía: se conserva la palabra porque
 * es la que usan las tablas de equivalencias.
 */
export const ESTADOS_BASE = ['mantenimiento', 'preñada', 'parida', 'crecimiento', 'terminación']

/** Aclaración que se muestra junto al estado en las listas. */
export const ACLARACION_ESTADO: Record<string, string> = {
  mantenimiento: 'vacía',
  preñada: 'gestación',
  parida: 'lactancia, con cría al pie',
  crecimiento: 'recría',
  terminación: 'engorde',
}

// ---------- Meses ----------

/** Meses `YYYY-MM` que abarca el plan, del inicio al fin. */
export function mesesDelPlan(plan: Pick<Plan, 'fecha_inicio' | 'fecha_fin'>): Mes[] {
  const meses: Mes[] = []
  let [a, m] = plan.fecha_inicio.slice(0, 7).split('-').map(Number)
  const fin = plan.fecha_fin.slice(0, 7)
  for (;;) {
    const mes = `${a}-${String(m).padStart(2, '0')}`
    if (mes > fin) break
    meses.push(mes)
    m++
    if (m > 12) {
      m = 1
      a++
    }
  }
  return meses
}

/**
 * CM-06 — Mes cuya composición rige en `mes`: el mismo si tiene filas, si no el anterior más
 * cercano que tenga. Null si no hay ninguno antes.
 */
export function mesQueRige(composicion: Pick<ComposicionRodeo, 'mes'>[], mes: Mes): Mes | null {
  let usado: Mes | null = null
  for (const c of composicion) if (c.mes <= mes && (usado === null || c.mes > usado)) usado = c.mes
  return usado
}

// ---------- Filas de un mes ----------

export interface FilaEditable {
  /** Id de la fila guardada (si ya existía en ese mes). */
  id?: string
  categoria_id: string
  estado_fisiologico: string
  cantidad: number
  peso_promedio_kg: number
  ev_unitario: number | null
  ev_manual: boolean
}

type Tabla = Pick<EquivalenciaEV, 'categoria_id' | 'estado_fisiologico' | 'peso_min_kg' | 'peso_max_kg' | 'ev'>[]

/**
 * CM-04 — Completa el EV unitario desde la tabla salvo que el usuario lo haya corregido a mano.
 * Si la tabla no tiene fila, queda vacío y `ev_manual = true` (hay que cargarlo).
 */
export function completarEv(tabla: Tabla, fila: FilaEditable): FilaEditable {
  if (fila.ev_manual && fila.ev_unitario !== null) return fila
  const r = evUnitario(tabla, fila.categoria_id, fila.estado_fisiologico, fila.peso_promedio_kg)
  return { ...fila, ev_unitario: r.ev_unitario, ev_manual: r.ev_manual }
}

/** El usuario escribe el EV unitario: queda manual. Vacío → vuelve a buscarse en la tabla. */
export function corregirEv(tabla: Tabla, fila: FilaEditable, ev: number | null): FilaEditable {
  if (ev === null) return completarEv(tabla, { ...fila, ev_unitario: null, ev_manual: false })
  return { ...fila, ev_unitario: ev, ev_manual: true }
}

/** Filas del mes que rige en `mes` (las propias o, si no tiene, una copia de las del mes anterior). */
export function filasDelMes(composicion: ComposicionRodeo[], mes: Mes): { filas: FilaEditable[]; propio: boolean; mes_origen: Mes | null } {
  const origen = mesQueRige(composicion, mes)
  const propio = origen === mes
  const filas = composicion
    .filter((c) => c.mes === origen)
    .map((c) => ({
      ...(propio ? { id: c.id } : {}),
      categoria_id: c.categoria_id,
      estado_fisiologico: c.estado_fisiologico,
      cantidad: c.cantidad,
      peso_promedio_kg: c.peso_promedio_kg,
      ev_unitario: c.ev_unitario,
      ev_manual: c.ev_manual,
    }))
  return { filas, propio, mes_origen: origen }
}

/** CM-05 sobre filas editables. */
export function totalesMes(filas: FilaEditable[]) {
  return evRodeo(filas)
}

function validarFilas(filas: FilaEditable[], categorias: CategoriaAnimal[]): void {
  filas.forEach((f, i) => {
    const n = `Fila ${i + 1}`
    if (!categorias.some((c) => c.id === f.categoria_id)) throw new ErrorDatos(`${n}: elegí la categoría`)
    if (f.estado_fisiologico.trim() === '') throw new ErrorDatos(`${n}: falta el estado fisiológico`)
    if (!Number.isInteger(f.cantidad) || f.cantidad < 0) throw new ErrorDatos(`${n}: la cantidad tiene que ser un número entero de cabezas`)
    if (!(f.peso_promedio_kg > 0)) throw new ErrorDatos(`${n}: el peso promedio tiene que ser mayor que 0`)
    if (f.ev_unitario === null) throw new ErrorDatos(`${n}: la tabla no tiene ese peso para esa categoría y estado; cargá el EV a mano`)
    if (!(f.ev_unitario > 0)) throw new ErrorDatos(`${n}: el EV unitario tiene que ser mayor que 0`)
  })
}

/**
 * Guarda la composición de un mes: reemplaza las filas de ese mes (borrado lógico de las que ya no
 * están). Con `hastaElFin`, además borra la composición propia de los meses siguientes para que
 * rija esta (CM-06: un mes sin composición usa la del anterior más cercano).
 */
export async function guardarMes(
  db: HolosDB,
  planId: string,
  mes: Mes,
  filas: FilaEditable[],
  opciones: { hastaElFin?: boolean } = {},
  reloj: Reloj = relojDelSistema,
): Promise<void> {
  const categorias = await vigentes(db.categorias)
  const limpias = filas.map((f) => ({ ...f, estado_fisiologico: f.estado_fisiologico.trim() }))
  validarFilas(limpias, categorias)
  await db.transaction('rw', db.composiciones, async () => {
    const existentes = await vigentes(db.composiciones, { indice: 'plan_id', valor: planId })
    const delMes = existentes.filter((c) => c.mes === mes)
    const quedan = new Set(limpias.map((f) => f.id).filter(Boolean))
    for (const c of delMes) if (!quedan.has(c.id)) await borrar(db.composiciones, c.id, reloj)
    if (opciones.hastaElFin) for (const c of existentes) if (c.mes > mes) await borrar(db.composiciones, c.id, reloj)
    for (const f of limpias) {
      const { id, ...datos } = f
      if (id && delMes.some((c) => c.id === id)) await actualizar(db.composiciones, id, datos, reloj)
      else await crear<ComposicionRodeo>(db.composiciones, { plan_id: planId, mes, ...datos }, reloj)
    }
  })
}

/** Quita la composición propia del mes: vuelve a regir la del mes anterior (CM-06). */
export async function igualarAlAnterior(db: HolosDB, planId: string, mes: Mes, reloj: Reloj = relojDelSistema): Promise<void> {
  const existentes = await vigentes(db.composiciones, { indice: 'plan_id', valor: planId })
  if (!existentes.some((c) => c.mes < mes)) throw new ErrorDatos('no hay un mes anterior con composición')
  await db.transaction('rw', db.composiciones, async () => {
    for (const c of existentes) if (c.mes === mes) await borrar(db.composiciones, c.id, reloj)
  })
}

// ---------- Tabla de equivalencias y categorías ----------

export interface DatosEquivalencia {
  id?: string
  categoria_id: string
  estado_fisiologico: string
  peso_min_kg: number
  peso_max_kg: number
  ev: number
  fuente: string | null
}

/** Guarda una fila de la tabla (mismas validaciones que la importación CSV). Avisa si se superpone. */
export async function guardarEquivalencia(db: HolosDB, d: DatosEquivalencia, reloj: Reloj = relojDelSistema): Promise<EquivalenciaEV> {
  const estado = d.estado_fisiologico.trim()
  if (!(await db.categorias.get(d.categoria_id))) throw new ErrorDatos('elegí la categoría')
  if (estado === '') throw new ErrorDatos('falta el estado fisiológico')
  if (!(Number.isFinite(d.peso_min_kg) && Number.isFinite(d.peso_max_kg) && d.peso_min_kg >= 0)) throw new ErrorDatos('faltan los pesos')
  if (!(d.peso_min_kg < d.peso_max_kg)) throw new ErrorDatos('el peso mínimo tiene que ser menor que el máximo')
  if (!(d.ev > 0)) throw new ErrorDatos('el EV tiene que ser un número mayor que 0')
  const otras = (await vigentes(db.equivalencias, { indice: 'categoria_id', valor: d.categoria_id })).filter(
    (e) => e.id !== d.id && claveNormalizada(e.estado_fisiologico) === claveNormalizada(estado),
  )
  const choca = otras.find((e) => d.peso_min_kg < e.peso_max_kg && e.peso_min_kg < d.peso_max_kg)
  if (choca) throw new ErrorDatos(`se superpone con la fila de ${choca.peso_min_kg} a ${choca.peso_max_kg} kg del mismo estado`)
  const datos = { categoria_id: d.categoria_id, estado_fisiologico: estado, peso_min_kg: d.peso_min_kg, peso_max_kg: d.peso_max_kg, ev: d.ev, fuente: d.fuente?.trim() || null }
  if (d.id) return actualizar(db.equivalencias, d.id, datos, reloj)
  return crear<EquivalenciaEV>(db.equivalencias, datos, reloj)
}

export async function borrarEquivalencia(db: HolosDB, id: string, reloj: Reloj = relojDelSistema): Promise<void> {
  await borrar(db.equivalencias, id, reloj)
}

export async function crearCategoria(db: HolosDB, nombre: string, especie: EspecieAnimal, reloj: Reloj = relojDelSistema): Promise<CategoriaAnimal> {
  const n = nombre.trim()
  if (n === '') throw new ErrorDatos('la categoría necesita un nombre')
  const todas = await vigentes(db.categorias)
  if (todas.some((c) => claveNormalizada(c.nombre) === claveNormalizada(n))) throw new ErrorDatos(`ya hay una categoría llamada "${n}"`)
  return crear<CategoriaAnimal>(db.categorias, { nombre: n, especie, orden: Math.max(0, ...todas.map((c) => c.orden)) + 1 }, reloj)
}

export async function renombrarCategoria(db: HolosDB, id: string, nombre: string, reloj: Reloj = relojDelSistema): Promise<void> {
  const n = nombre.trim()
  if (n === '') throw new ErrorDatos('la categoría necesita un nombre')
  const todas = await vigentes(db.categorias)
  if (todas.some((c) => c.id !== id && claveNormalizada(c.nombre) === claveNormalizada(n))) throw new ErrorDatos(`ya hay una categoría llamada "${n}"`)
  await actualizar(db.categorias, id, { nombre: n }, reloj)
}

/** Estados fisiológicos para elegir: los sugeridos más los que ya usa la tabla. */
export function estadosConocidos(tabla: Pick<EquivalenciaEV, 'estado_fisiologico'>[]): string[] {
  const vistos = new Map<string, string>()
  for (const e of [...ESTADOS_BASE, ...tabla.map((t) => t.estado_fisiologico)]) if (!vistos.has(claveNormalizada(e))) vistos.set(claveNormalizada(e), e)
  return [...vistos.values()]
}

/** SPEC 8.2 — Tabla de equivalencias en CSV, con las mismas columnas que se importan. */
export async function exportarEquivalenciasCSV(db: HolosDB): Promise<string> {
  const [tabla, categorias] = await Promise.all([vigentes(db.equivalencias), vigentes(db.categorias)])
  const nombre = (id: string) => categorias.find((c) => c.id === id)?.nombre ?? ''
  const titulos = Object.fromEntries(COLUMNAS_EQUIVALENCIAS.map((c) => [c, c])) as Record<(typeof COLUMNAS_EQUIVALENCIAS)[number], string>
  return aCSV<EquivalenciaEV>(
    [
      { titulo: titulos.categoria, valor: (e) => nombre(e.categoria_id) },
      { titulo: titulos.estado_fisiologico, valor: (e) => e.estado_fisiologico },
      { titulo: titulos.peso_min_kg, valor: (e) => e.peso_min_kg },
      { titulo: titulos.peso_max_kg, valor: (e) => e.peso_max_kg },
      { titulo: titulos.ev, valor: (e) => e.ev },
      { titulo: titulos.fuente, valor: (e) => e.fuente },
    ],
    ordenarTabla(tabla, categorias),
  )
}

export function ordenarTabla<T extends Pick<EquivalenciaEV, 'categoria_id' | 'estado_fisiologico' | 'peso_min_kg'>>(tabla: T[], categorias: CategoriaAnimal[]): T[] {
  const orden = (id: string) => categorias.find((c) => c.id === id)?.orden ?? 999
  return [...tabla].sort(
    (a, b) => orden(a.categoria_id) - orden(b.categoria_id) || a.estado_fisiologico.localeCompare(b.estado_fisiologico, 'es') || a.peso_min_kg - b.peso_min_kg,
  )
}

export { importarEquivalenciasCSV, type LecturaEquivalencias }

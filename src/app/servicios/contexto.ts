// Lee de la base todo lo que necesitan las pantallas para el plan de la célula y lo traduce al
// formato del motor. Las pantallas no hablan directo con la base: pasan por estos servicios.

import type { HolosDB } from '../../datos/db'
import { vigentes } from '../../datos/registros'
import { evRodeoEnFecha, type FilaComposicion } from '../../motor/comunes'
import type {
  Campo,
  CategoriaAnimal,
  Celula,
  ComposicionRodeo,
  EspecieAnimal,
  EventoEntrada,
  Evento,
  Fecha,
  MovimientoCalculado,
  MovimientoReal,
  PeriodoCalculado,
  PeriodoPastoreo,
  Plan,
  PlanPotrero,
  Potrero,
  Rodeo,
  RegistroClima,
} from '../../motor/tipos'

export interface FilaPlan {
  pp: PlanPotrero
  potrero: Potrero
}

export interface ContextoPlan {
  campo: Campo
  celula: Celula
  rodeo: Rodeo | null
  plan: Plan
  /** Todos los potreros del plan (incluidos y no), ordenados: incluidos por `orden`, después el resto. */
  filas: FilaPlan[]
  composicion: ComposicionRodeo[]
  categorias: CategoriaAnimal[]
  /** Todos los períodos del plan, vigentes y no vigentes. */
  periodos: PeriodoPastoreo[]
  /** Movimientos reales de la célula, ordenados por entrada. */
  movimientos: MovimientoReal[]
  eventos: Evento[]
  ultimoClima: RegistroClima | null
}

/** Ordena: incluidos por `orden`, después los excluidos por nombre. */
export function ordenarFilas(filas: FilaPlan[]): FilaPlan[] {
  return [...filas].sort((a, b) => {
    if (a.pp.incluido !== b.pp.incluido) return a.pp.incluido ? -1 : 1
    if (a.pp.incluido) return a.pp.orden - b.pp.orden
    return a.potrero.nombre.localeCompare(b.potrero.nombre, 'es')
  })
}

/**
 * Plan de trabajo de una célula: el activo (SPEC 5.3: hay uno como máximo) o, si no hay, el
 * borrador más reciente (o el indicado con `planId`). Sin `celulaId`, la primera célula del primer campo. Null si la célula no
 * existe o todavía no tiene plan.
 */
export async function leerContexto(db: HolosDB, celulaId?: string | null, planId?: string): Promise<ContextoPlan | null> {
  let celula: Celula | undefined
  if (celulaId) {
    celula = await db.celulas.get(celulaId)
    if (celula?.deleted_at !== null) celula = undefined
  } else {
    const primerCampo = (await vigentes(db.campos))[0]
    celula = primerCampo ? (await vigentes(db.celulas, { indice: 'campo_id', valor: primerCampo.id }))[0] : undefined
  }
  if (!celula) return null
  const campo = await db.campos.get(celula.campo_id)
  if (!campo || campo.deleted_at !== null) return null
  const planes = await vigentes(db.planes, { indice: 'celula_id', valor: celula.id })
  const plan = planId
    ? planes.find((p) => p.id === planId)
    : planes.find((p) => p.estado === 'activo') ??
    planes.filter((p) => p.estado === 'borrador').sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
  if (!plan) return null

  const [rodeos, pps, potreros, composicion, categorias, periodos, movimientos, eventos, clima] = await Promise.all([
    vigentes(db.rodeos, { indice: 'celula_id', valor: celula.id }),
    vigentes(db.planPotreros, { indice: 'plan_id', valor: plan.id }),
    vigentes(db.potreros, { indice: 'campo_id', valor: campo.id }),
    vigentes(db.composiciones, { indice: 'plan_id', valor: plan.id }),
    vigentes(db.categorias),
    vigentes(db.periodos, { indice: 'plan_id', valor: plan.id }),
    vigentes(db.movimientos, { indice: 'celula_id', valor: celula.id }),
    vigentes(db.eventos, { indice: 'campo_id', valor: campo.id }),
    vigentes(db.clima, { indice: 'campo_id', valor: campo.id }),
  ])
  const porId = new Map(potreros.map((p) => [p.id, p]))
  const filas = ordenarFilas(
    pps.flatMap((pp) => {
      const potrero = porId.get(pp.potrero_id)
      return potrero ? [{ pp, potrero }] : []
    }),
  )
  movimientos.sort((a, b) =>
    a.fecha_entrada === b.fecha_entrada ? a.turno_entrada.localeCompare(b.turno_entrada) : a.fecha_entrada.localeCompare(b.fecha_entrada),
  )
  const ultimoClima = clima.sort((a, b) => b.fecha.localeCompare(a.fecha))[0] ?? null
  return {
    campo,
    celula,
    rodeo: rodeos[0] ?? null,
    plan,
    filas,
    composicion,
    categorias,
    periodos,
    movimientos,
    eventos,
    ultimoClima,
  }
}

// ---------- Traducción al formato del motor ----------

/** Períodos del plan con el potrero en lugar del PlanPotrero. */
export function periodosMotor(ctx: Pick<ContextoPlan, 'periodos' | 'filas'>): PeriodoCalculado[] {
  const potreroDe = new Map(ctx.filas.map((f) => [f.pp.id, f.potrero.id]))
  return ctx.periodos
    .filter((p) => potreroDe.has(p.plan_potrero_id))
    .map((p) => ({
      id: p.id,
      potrero_id: potreroDe.get(p.plan_potrero_id) as string,
      version: p.version,
      vigente: p.vigente,
      vuelta: p.vuelta,
      numero_seleccion: p.numero_seleccion,
      fecha_entrada: p.fecha_entrada,
      turno_entrada: p.turno_entrada,
      duracion_dias: p.duracion_dias,
      tasa_aplicada: p.tasa_aplicada,
      editado_manual: p.editado_manual,
      recortado: p.recortado,
    }))
    .sort((a, b) =>
      a.fecha_entrada === b.fecha_entrada ? a.turno_entrada.localeCompare(b.turno_entrada) : a.fecha_entrada.localeCompare(b.fecha_entrada),
    )
}

export function movimientosMotor(ctx: Pick<ContextoPlan, 'movimientos'>): MovimientoCalculado[] {
  return ctx.movimientos.map((m) => ({
    id: m.id,
    potrero_id: m.potrero_id,
    periodo_pastoreo_id: m.periodo_pastoreo_id,
    fecha_entrada: m.fecha_entrada,
    turno_entrada: m.turno_entrada,
    fecha_salida: m.fecha_salida,
    turno_salida: m.turno_salida,
    ev_rodeo: m.ev_rodeo,
    cabezas: m.cabezas,
    observaciones: m.observaciones,
  }))
}

export function eventosMotor(ctx: Pick<ContextoPlan, 'eventos'>): EventoEntrada[] {
  return ctx.eventos.map((e) => ({
    id: e.id,
    titulo: e.titulo,
    fecha_desde: e.fecha_desde,
    fecha_hasta: e.fecha_hasta,
    potrero_ids: e.potrero_ids,
    bloquea_pastoreo: e.bloquea_pastoreo,
  }))
}

export function composicionMotor(ctx: Pick<ContextoPlan, 'composicion'>): FilaComposicion[] {
  return ctx.composicion.map((c) => ({ mes: c.mes, cantidad: c.cantidad, ev_unitario: c.ev_unitario ?? 0 }))
}

/** CM-06 — EV y cabezas del rodeo en una fecha. */
export function rodeoEnFecha(ctx: Pick<ContextoPlan, 'composicion' | 'plan'>, fecha: Fecha): { ev: number; cabezas: number } {
  const r = evRodeoEnFecha(composicionMotor(ctx), fecha, ctx.plan.fecha_fin)
  return { ev: r.ev, cabezas: r.cabezas }
}

/** Especies del rodeo en una fecha: las de las categorías con cabezas en el mes que rige (CM-06). */
export function especiesEnFecha(ctx: Pick<ContextoPlan, 'composicion' | 'categorias' | 'plan'>, fecha: Fecha): EspecieAnimal[] {
  const rige = evRodeoEnFecha(composicionMotor(ctx), fecha, ctx.plan.fecha_fin).mes_usado
  const especie = new Map(ctx.categorias.map((c) => [c.id, c]))
  const vistas = ctx.composicion
    .filter((c) => c.mes === rige && c.cantidad > 0)
    .map((c) => especie.get(c.categoria_id))
    .filter((c): c is CategoriaAnimal => !!c)
    .sort((a, b) => a.orden - b.orden)
    .map((c) => c.especie)
  return [...new Set(vistas)]
}

/** Nombre de cada potrero por id (para los textos de las alertas). */
export function nombres(ctx: Pick<ContextoPlan, 'filas'>): Record<string, string> {
  return Object.fromEntries(ctx.filas.map((f) => [f.potrero.id, f.potrero.nombre]))
}

/** Superficie que usa el plan: la copiada en PlanPotrero (SPEC 5.3). */
export function superficieFila(f: FilaPlan): number {
  return f.pp.superficie_ha
}

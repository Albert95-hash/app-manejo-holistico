// Plan abierto: cálculo de la tabla (PA), generación y replanificación del calendario (CA-02, CA-06)
// y guardado de los cambios. Los cálculos son del motor; acá solo se arma la entrada y se guarda.

import type { HolosDB } from '../../datos/db'
import { ErrorDatos, actualizar, nuevoRegistro, relojDelSistema, type Reloj } from '../../datos/registros'
import {
  generarCalendarioAbierto,
  replanificarAbierto,
  type ResultadoReplanificacion,
} from '../../motor/calendario'
import { diasPlan, sumarDias, cargaAnimal, densidad, superficiePotrero } from '../../motor/comunes'
import { calcularPlanAbierto, type ResultadoPlanAbierto } from '../../motor/planAbierto'
import { periodosRegistrados } from '../../motor/registro'
import type { Instante, ModoRecuperacion, PeriodoCalculado, PeriodoPastoreo, Plan } from '../../motor/tipos'
import {
  eventosMotor,
  movimientosMotor,
  periodosMotor,
  rodeoEnFecha,
  type ContextoPlan,
  type FilaPlan,
} from './contexto'

/** Datos editables del plan abierto (SPEC 3.2, paso 1). */
export type DatosPlanAbierto = Pick<
  Plan,
  'nombre' | 'fecha_inicio' | 'fecha_fin' | 'tr_min_dias' | 'tr_max_dias' | 'modo_recuperacion' | 'vueltas_rapidas'
>

/** Potreros incluidos, en el orden de la secuencia. */
export function incluidas(filas: FilaPlan[]): FilaPlan[] {
  return filas.filter((f) => f.pp.incluido).sort((a, b) => a.pp.orden - b.pp.orden)
}

/** PA-01 a PA-09 — Tabla del plan abierto para los datos y potreros dados. Lanza ErrorValidacion. */
export function calcularTabla(datos: DatosPlanAbierto, filas: FilaPlan[]): ResultadoPlanAbierto {
  return calcularPlanAbierto({
    potreros: incluidas(filas).map((f) => ({
      potrero_id: f.potrero.id,
      nombre: f.potrero.nombre,
      orden: f.pp.orden,
      superficie_ha: f.pp.superficie_ha,
      calidad: f.pp.calidad ?? 0,
      tp_min_manual: f.pp.tp_min_manual,
      tp_max_manual: f.pp.tp_max_manual,
    })),
    tr_min: datos.tr_min_dias ?? 0,
    tr_max: datos.tr_max_dias ?? 0,
    modo: (datos.modo_recuperacion ?? 'garantizada') as ModoRecuperacion,
    dias_plan: diasPlan(datos.fecha_inicio, datos.fecha_fin),
  })
}

export interface Resumen {
  ev: number
  cabezas: number
  /** CM-07. */
  carga: number
  sup_total: number
  /** CM-08 en el potrero más chico y en el más grande. */
  densidad_max: number
  densidad_min: number
}

/** SPEC 3.2 paso 4 — Resumen: carga animal y densidades máxima y mínima, con el rodeo de la fecha. */
export function resumenRodeo(ctx: Pick<ContextoPlan, 'composicion' | 'plan'>, filas: FilaPlan[], fecha: string): Resumen {
  const { ev, cabezas } = rodeoEnFecha(ctx, fecha)
  const sups = incluidas(filas).map((f) => f.pp.superficie_ha)
  const carga = sups.length ? cargaAnimal(ev, sups) : { carga: 0, sup_celula: 0 }
  return {
    ev,
    cabezas,
    carga: carga.carga,
    sup_total: carga.sup_celula,
    densidad_max: sups.length ? densidad(ev, cabezas, Math.min(...sups)).ev_ha : 0,
    densidad_min: sups.length ? densidad(ev, cabezas, Math.max(...sups)).ev_ha : 0,
  }
}

/** Movimiento abierto de la célula (hay uno como máximo, SPEC 3.4). */
export function movimientoAbierto(ctx: Pick<ContextoPlan, 'movimientos'>) {
  return ctx.movimientos.find((m) => m.fecha_salida === null) ?? null
}

/**
 * RG-01 — Salida prevista del potrero actual: entrada real + duración del período vinculado.
 * Null si no hay rodeo en un potrero o si el movimiento no está vinculado al plan.
 */
export function salidaPrevista(ctx: Pick<ContextoPlan, 'movimientos' | 'periodos'>): Instante | null {
  const m = movimientoAbierto(ctx)
  if (!m || !m.periodo_pastoreo_id) return null
  const p = ctx.periodos.find((x) => x.id === m.periodo_pastoreo_id)
  return p ? sumarDias({ fecha: m.fecha_entrada, turno: m.turno_entrada }, p.duracion_dias) : null
}

export type Reprogramacion =
  | { tipo: 'inicial'; periodos: PeriodoCalculado[]; nuevos: PeriodoCalculado[]; version_calendario: number }
  | ({ tipo: 'replan' } & ResultadoReplanificacion)

/**
 * CA-02 / CA-06 — Calendario para la tabla dada, sin guardar.
 * - Si el plan todavía no tiene períodos, se genera desde el inicio (CA-02).
 * - Si tiene, se replanifica desde `desde` (CA-06), conservando lo ya ocurrido. Por defecto `desde`
 *   es la salida prevista del potrero actual o, si no hay rodeo en un potrero, el inicio del plan.
 */
export function calcularReprogramacion(
  ctx: ContextoPlan,
  datos: DatosPlanAbierto,
  tabla: ResultadoPlanAbierto,
  desde?: Instante | null,
): Reprogramacion {
  const potreros = tabla.filas.map((f) => ({ potrero_id: f.potrero_id, nombre: f.nombre, tp_min: f.tp_min, tp_max: f.tp_max }))
  const base = {
    potreros,
    fecha_inicio: datos.fecha_inicio,
    fecha_fin: datos.fecha_fin,
    vueltas_rapidas: datos.vueltas_rapidas ?? 1,
    eventos: eventosMotor(ctx),
  }
  const periodos = periodosMotor(ctx)
  if (periodos.length === 0) {
    const r = generarCalendarioAbierto({ ...base, version: 1 })
    return { tipo: 'inicial', periodos: r.periodos, nuevos: r.periodos, version_calendario: 1 }
  }
  const abierto = movimientoAbierto(ctx)
  const ultimaSalida = ctx.movimientos
    .filter((m) => m.fecha_salida !== null)
    .map((m) => ({ fecha: m.fecha_salida as string, turno: m.turno_salida as 'AM' | 'PM' }))
    .sort((a, b) => (a.fecha === b.fecha ? a.turno.localeCompare(b.turno) : a.fecha.localeCompare(b.fecha)))
    .pop()
  const T: Instante =
    desde ?? salidaPrevista(ctx) ?? ultimaSalida ?? (abierto ? { fecha: abierto.fecha_entrada, turno: abierto.turno_entrada } : { fecha: datos.fecha_inicio, turno: 'AM' })
  const r = replanificarAbierto({
    ...base,
    periodos,
    desde: T,
    version_calendario: ctx.plan.version_calendario,
    movimiento_abierto: abierto
      ? { potrero_id: abierto.potrero_id, entrada: { fecha: abierto.fecha_entrada, turno: abierto.turno_entrada }, periodo_pastoreo_id: abierto.periodo_pastoreo_id }
      : null,
    periodos_registrados: [...periodosRegistrados(movimientosMotor(ctx))],
  })
  return { tipo: 'replan', ...r }
}

/** Guarda el resultado de una reprogramación: marca los reemplazados y agrega los nuevos. */
export async function guardarReprogramacion(
  db: HolosDB,
  ctx: ContextoPlan,
  r: Reprogramacion,
  reloj: Reloj = relojDelSistema,
): Promise<void> {
  const ppDe = new Map(ctx.filas.map((f) => [f.potrero.id, f.pp.id]))
  const previos = new Map(ctx.periodos.map((p) => [p.id, p]))
  await db.transaction('rw', [db.periodos, db.planes], async () => {
    for (const p of r.periodos) {
      if (p.id === undefined) continue
      const antes = previos.get(p.id)
      if (antes && antes.vigente !== p.vigente) await actualizar(db.periodos, p.id, { vigente: p.vigente }, reloj)
    }
    const nuevos = r.nuevos.map((p) => {
      const plan_potrero_id = ppDe.get(p.potrero_id)
      if (!plan_potrero_id) throw new ErrorDatos('un período quedó sin potrero del plan')
      return nuevoRegistro<PeriodoPastoreo>(
        {
          plan_id: ctx.plan.id,
          plan_potrero_id,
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
        },
        reloj,
      )
    })
    await db.periodos.bulkAdd(nuevos)
    if (r.version_calendario !== ctx.plan.version_calendario) {
      await actualizar(db.planes, ctx.plan.id, { version_calendario: r.version_calendario }, reloj)
    }
  })
}

/** Cambios de un potrero en el plan (SPEC 3.2, paso 2). */
export interface CambioPotrero {
  plan_potrero_id: string
  incluido: boolean
  calidad: number | null
  /** Volver a copiar la superficie actual del potrero (CM-03), por ejemplo tras dibujarlo en el mapa. */
  actualizar_superficie?: boolean
}

/**
 * SPEC 3.2 — Guarda los datos del plan y los potreros (inclusión, calidad y orden, en el orden
 * recibido) y reprograma el calendario con la tabla nueva.
 */
export async function guardarPlanAbierto(
  db: HolosDB,
  ctx: ContextoPlan,
  datos: DatosPlanAbierto,
  potreros: CambioPotrero[],
  reloj: Reloj = relojDelSistema,
): Promise<void> {
  if (datos.nombre.trim() === '') throw new ErrorDatos('el plan necesita un nombre')
  if (datos.fecha_inicio > datos.fecha_fin) throw new ErrorDatos('la fecha de inicio no puede ser posterior a la de fin')
  const incl = potreros.filter((p) => p.incluido)
  if (incl.length < 2) throw new ErrorDatos('el plan necesita al menos 2 potreros incluidos')
  for (const p of incl) {
    if (p.calidad == null || !Number.isInteger(p.calidad) || p.calidad < 1 || p.calidad > 10) {
      throw new ErrorDatos('la calidad de cada potrero incluido va de 1 a 10, sin decimales')
    }
  }
  const ordenDe = new Map(incl.map((p, i) => [p.plan_potrero_id, i + 1]))
  const filas: FilaPlan[] = ctx.filas.map((f) => {
    const c = potreros.find((p) => p.plan_potrero_id === f.pp.id)
    if (!c) return f
    // CM-03: al incluir un potrero se copia su superficie actual.
    const superficie_ha = c.incluido && (!f.pp.incluido || c.actualizar_superficie) ? superficiePotrero(f.potrero) ?? f.pp.superficie_ha : f.pp.superficie_ha
    return { ...f, pp: { ...f.pp, incluido: c.incluido, calidad: c.calidad, superficie_ha, orden: ordenDe.get(f.pp.id) ?? 1000 + potreros.indexOf(c) } }
  })
  const tabla = calcularTabla(datos, filas)

  await db.transaction('rw', [db.planes, db.planPotreros], async () => {
    await actualizar(db.planes, ctx.plan.id, { ...datos, nombre: datos.nombre.trim() }, reloj)
    for (const f of filas) {
      const antes = ctx.filas.find((x) => x.pp.id === f.pp.id)?.pp
      if (antes && (antes.incluido !== f.pp.incluido || antes.calidad !== f.pp.calidad || antes.orden !== f.pp.orden || antes.superficie_ha !== f.pp.superficie_ha)) {
        await actualizar(db.planPotreros, f.pp.id, { incluido: f.pp.incluido, calidad: f.pp.calidad, orden: f.pp.orden, superficie_ha: f.pp.superficie_ha }, reloj)
      }
    }
  })
  const nuevoCtx: ContextoPlan = { ...ctx, plan: { ...ctx.plan, ...datos }, filas }
  const r = calcularReprogramacion(nuevoCtx, datos, tabla)
  await guardarReprogramacion(db, nuevoCtx, r, reloj)
}

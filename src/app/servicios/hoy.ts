// Pantalla Hoy (SPEC 3.0): todo lo que muestra, calculado a partir del contexto y del instante
// actual. Función pura: no guarda nada.

import { diasEntre, diasPlan, compararInstantes } from '../../motor/comunes'
import { inicioFaseLenta } from '../../motor/planAbierto'
import { estadoPotrero, periodosRegistrados, periodosSalteados, recuperacionesReales, type EstadoPotrero } from '../../motor/registro'
import type { Alerta, Instante, PeriodoCalculado, TasaCrecimiento } from '../../motor/tipos'
import { eventosMotor, movimientosMotor, nombres, periodosMotor, type ContextoPlan } from './contexto'
import { calcularTabla, incluidas, movimientoAbierto, resumenRodeo, salidaPrevista, type Resumen } from './plan'

export interface ProximoMovimiento {
  periodo_id: string
  potrero_id: string
  nombre: string
  entrada: Instante
  duracion: number
  vuelta: number | null
  tasa: TasaCrecimiento | null
}

export interface EstadoEnMapa {
  potrero_id: string
  nombre: string
  superficie_ha: number
  estado: EstadoPotrero
  dias_descanso: number | null
  tr_vigente: number | null
  tp_min: number | null
  tp_max: number | null
}

export interface ResumenHoy {
  plan_nombre: string
  dia_del_plan: number
  dias_plan: number
  /** Antes del inicio o después del fin del plan. */
  fuera_de_fechas: 'antes' | 'despues' | null
  rodeo: string
  resumen: Resumen
  actual: {
    potrero_id: string
    nombre: string
    superficie_ha: number
    entrada: Instante
    dias_transcurridos: number
    /** TP del período vinculado; null si la entrada no estaba planificada. */
    dias_planificados: number | null
    salida_prevista: Instante | null
    densidad: number
  } | null
  /** Vuelta en curso y si es corta (TP mínimo) o larga (TP máximo). SPEC 3.0. */
  vuelta: { numero: number; tasa: TasaCrecimiento } | null
  duracion_vuelta: number | null
  tr_min: number
  tr_max: number
  proximos: ProximoMovimiento[]
  /** Descanso del próximo potrero hasta su entrada planificada (para la escala de recuperación). */
  descanso_proximo: { dias: number | null; tr: number } | null
  salteados: string[]
  estados: EstadoEnMapa[]
  alertas: Alerta[]
}

const entradaP = (p: PeriodoCalculado): Instante => ({ fecha: p.fecha_entrada, turno: p.turno_entrada })

/** SPEC 3.0 — Resumen de la pantalla Hoy. */
export function resumenHoy(ctx: ContextoPlan, ahora: Instante): ResumenHoy {
  const plan = ctx.plan
  const nom = nombres(ctx)
  const tabla = calcularTabla(plan, ctx.filas)
  const tpDe = new Map(tabla.filas.map((f) => [f.potrero_id, f]))
  const periodos = periodosMotor(ctx).filter((p) => p.vigente)
  const movs = movimientosMotor(ctx)
  const registrados = periodosRegistrados(movs)
  const abierto = movimientoAbierto(ctx)
  const vinculado = abierto?.periodo_pastoreo_id ? (periodos.find((p) => p.id === abierto.periodo_pastoreo_id) ?? null) : null

  const dias_plan = diasPlan(plan.fecha_inicio, plan.fecha_fin)
  const dia = diasEntre({ fecha: plan.fecha_inicio, turno: 'AM' }, { fecha: ahora.fecha, turno: 'AM' }) + 1
  const fuera_de_fechas = dia < 1 ? 'antes' : dia > dias_plan ? 'despues' : null

  const resumen = resumenRodeo(ctx, ctx.filas, ahora.fecha)
  const filaActual = abierto ? ctx.filas.find((f) => f.potrero.id === abierto.potrero_id) : undefined
  const actual =
    abierto && filaActual
      ? {
          potrero_id: abierto.potrero_id,
          nombre: filaActual.potrero.nombre,
          superficie_ha: filaActual.pp.superficie_ha,
          entrada: { fecha: abierto.fecha_entrada, turno: abierto.turno_entrada },
          dias_transcurridos: diasEntre({ fecha: abierto.fecha_entrada, turno: abierto.turno_entrada }, ahora),
          dias_planificados: vinculado?.duracion_dias ?? null,
          salida_prevista: salidaPrevista(ctx),
          densidad: abierto.ev_rodeo / filaActual.pp.superficie_ha,
        }
      : null

  // Próximos: períodos vigentes sin registrar ni salteados, posteriores a la entrada real actual.
  const salteados = periodosSalteados(movs, periodos)
  const idsSalteados = new Set(salteados.map((p) => p.id))
  const desde = abierto ? { fecha: abierto.fecha_entrada, turno: abierto.turno_entrada } : null
  const pendientes = periodos
    .filter((p) => p.id !== undefined && !registrados.has(p.id) && !idsSalteados.has(p.id))
    .filter((p) => desde === null || compararInstantes(entradaP(p), desde) > 0)
  const proximos: ProximoMovimiento[] = pendientes.slice(0, 4).map((p) => ({
    periodo_id: p.id as string,
    potrero_id: p.potrero_id,
    nombre: nom[p.potrero_id] ?? p.potrero_id,
    entrada: entradaP(p),
    duracion: p.duracion_dias,
    vuelta: p.vuelta,
    tasa: p.tasa_aplicada,
  }))

  const ref = vinculado ?? pendientes[0] ?? null
  const vuelta = ref?.vuelta != null && ref.tasa_aplicada ? { numero: ref.vuelta, tasa: ref.tasa_aplicada } : null
  const duracion_vuelta = vuelta ? (vuelta.tasa === 'rapida' ? tabla.vuelta_min_redondeada : tabla.vuelta_max_redondeada) : null

  const tr_min = plan.tr_min_dias ?? 0
  const tr_max = plan.tr_max_dias ?? 0
  const lenta = inicioFaseLenta(periodos)
  const planEstado = {
    tipo: 'abierto' as const,
    potrero_ids: incluidas(ctx.filas).map((f) => f.potrero.id),
    tr_min,
    tr_max,
    inicio_fase_lenta: lenta,
  }
  const eventos = eventosMotor(ctx)
  const estados: EstadoEnMapa[] = ctx.filas.map((f) => {
    const e = estadoPotrero({ potrero_id: f.potrero.id, ahora, plan: planEstado, movimientos: movs, eventos })
    const t = tpDe.get(f.potrero.id)
    return {
      potrero_id: f.potrero.id,
      nombre: f.potrero.nombre,
      superficie_ha: f.pp.superficie_ha,
      estado: e.estado,
      dias_descanso: e.dias_descanso,
      tr_vigente: e.tr_vigente,
      tp_min: t?.tp_min ?? null,
      tp_max: t?.tp_max ?? null,
    }
  })

  let descanso_proximo: ResumenHoy['descanso_proximo'] = null
  const prox = proximos[0]
  if (prox) {
    const salidas = movs
      .filter((m) => m.potrero_id === prox.potrero_id && m.fecha_salida !== null)
      .map((m) => ({ fecha: m.fecha_salida as string, turno: m.turno_salida as 'AM' | 'PM' }))
      .sort(compararInstantes)
    const ultima = salidas[salidas.length - 1]
    const tr = estados.find((e) => e.potrero_id === prox.potrero_id)?.tr_vigente ?? (vuelta?.tasa === 'lenta' ? tr_max : tr_min)
    descanso_proximo = { dias: ultima ? diasEntre(ultima, prox.entrada) : null, tr }
  }

  const alertas: Alerta[] = [
    ...tabla.alertas,
    ...recuperacionesReales(movs, {
      ahora,
      nombres: nom,
      plan: { tipo: 'abierto', fecha_inicio: plan.fecha_inicio, fecha_fin: plan.fecha_fin, tr_min, tr_max, inicio_fase_lenta: lenta },
    }).alertas,
  ]

  return {
    plan_nombre: plan.nombre,
    dia_del_plan: dia,
    dias_plan,
    fuera_de_fechas,
    rodeo: ctx.rodeo?.nombre ?? 'Rodeo',
    resumen,
    actual,
    vuelta,
    duracion_vuelta,
    tr_min,
    tr_max,
    proximos,
    descanso_proximo,
    salteados: salteados.map((p) => nom[p.potrero_id] ?? p.potrero_id),
    estados,
    alertas,
  }
}

/** Instante a partir del cual el rodeo ya debería haber salido del potrero actual. */
export function atrasado(r: ResumenHoy, ahora: Instante): boolean {
  return r.actual?.salida_prevista != null && compararInstantes(ahora, r.actual.salida_prevista) > 0
}


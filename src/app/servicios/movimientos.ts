// Registro de movimientos del rodeo (SPEC 3.4): Mover rodeo (RG-01) y replanificación (CA-06).

import type { HolosDB } from '../../datos/db'
import { ErrorDatos, actualizar, borrar, nuevoRegistro, relojDelSistema, type Reloj } from '../../datos/registros'
import { registrarEntrada } from '../../motor/registro'
import type { Instante, MovimientoReal, PeriodoCalculado } from '../../motor/tipos'
import { movimientosMotor, periodosMotor, rodeoEnFecha, type ContextoPlan } from './contexto'
import { calcularReprogramacion, calcularTabla, guardarReprogramacion, type Reprogramacion } from './plan'

export interface PedidoMovimiento {
  potrero_id: string
  instante: Instante
  observaciones?: string | null
}

export interface ResultadoMovimiento {
  movimiento: MovimientoReal
  /** Períodos que quedaron salteados con esta entrada (RG-01). */
  salteados: PeriodoCalculado[]
  /** La entrada no siguió el plan: se propone replanificar. */
  fuera_de_orden: boolean
  salida_prevista: Instante | null
}

/**
 * SPEC 3.4 / RG-01 — Mover rodeo: cierra el movimiento abierto y abre uno nuevo, vinculado al
 * próximo período pendiente del potrero. Copia el EV y las cabezas del rodeo en la fecha (CM-06).
 */
export async function moverRodeo(
  db: HolosDB,
  ctx: ContextoPlan,
  pedido: PedidoMovimiento,
  reloj: Reloj = relojDelSistema,
): Promise<ResultadoMovimiento> {
  const { ev, cabezas } = rodeoEnFecha(ctx, pedido.instante.fecha)
  const id = reloj.nuevoId()
  let r
  try {
    r = registrarEntrada(movimientosMotor(ctx), periodosMotor(ctx), {
      id,
      potrero_id: pedido.potrero_id,
      instante: pedido.instante,
      ev_rodeo: ev,
      cabezas,
      observaciones: pedido.observaciones ?? null,
    })
  } catch (e) {
    throw new ErrorDatos((e as Error).message)
  }
  const nuevo = nuevoRegistro<MovimientoReal>(
    {
      id,
      celula_id: ctx.celula.id,
      potrero_id: r.nuevo.potrero_id,
      plan_id: ctx.plan.id,
      periodo_pastoreo_id: r.nuevo.periodo_pastoreo_id,
      fecha_entrada: r.nuevo.fecha_entrada,
      turno_entrada: r.nuevo.turno_entrada,
      fecha_salida: null,
      turno_salida: null,
      ev_rodeo: r.nuevo.ev_rodeo,
      cabezas: r.nuevo.cabezas,
      observaciones: r.nuevo.observaciones ?? null,
    },
    reloj,
  )
  await db.transaction('rw', db.movimientos, async () => {
    if (r.cerrado?.id) {
      await actualizar(db.movimientos, r.cerrado.id, { fecha_salida: r.cerrado.fecha_salida, turno_salida: r.cerrado.turno_salida }, reloj)
    }
    await db.movimientos.add(nuevo)
  })
  return { movimiento: nuevo, salteados: r.salteados, fuera_de_orden: r.fuera_de_orden, salida_prevista: r.salida_prevista }
}

/** CA-06 / CA-07 — Calendario que quedaría al replanificar desde `desde`, sin guardar. */
export function previsualizarReplan(ctx: ContextoPlan, desde: Instante): Reprogramacion {
  return calcularReprogramacion(ctx, ctx.plan, calcularTabla(ctx.plan, ctx.filas), desde)
}

/** CA-06 — Replanifica y guarda. */
export async function replanificar(db: HolosDB, ctx: ContextoPlan, desde: Instante, reloj: Reloj = relojDelSistema): Promise<void> {
  await guardarReprogramacion(db, ctx, previsualizarReplan(ctx, desde), reloj)
}

/**
 * SPEC 3.4 — Corregir: borra el último movimiento (borrado lógico) y vuelve a abrir el anterior.
 * El calendario no se toca: si se había replanificado, se puede volver a replanificar.
 */
export async function deshacerUltimoMovimiento(db: HolosDB, ctx: ContextoPlan, reloj: Reloj = relojDelSistema): Promise<void> {
  const lista = ctx.movimientos
  const ultimo = lista[lista.length - 1]
  if (!ultimo) throw new ErrorDatos('no hay movimientos para deshacer')
  const anterior = lista[lista.length - 2]
  await db.transaction('rw', db.movimientos, async () => {
    await borrar(db.movimientos, ultimo.id, reloj)
    if (anterior && anterior.fecha_salida === ultimo.fecha_entrada && anterior.turno_salida === ultimo.turno_entrada) {
      await actualizar(db.movimientos, anterior.id, { fecha_salida: null, turno_salida: null }, reloj)
    }
  })
}

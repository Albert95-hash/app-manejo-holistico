// Servicios de la interfaz: campo de ejemplo, Hoy, Mover rodeo (RG-01) y replanificación (CA-06).
import { describe, expect, it } from 'vitest'
import { leerContexto, periodosMotor } from '../../src/app/servicios/contexto'
import { cargarCampoEjemplo } from '../../src/app/servicios/ejemplo'
import { resumenHoy } from '../../src/app/servicios/hoy'
import { deshacerUltimoMovimiento, moverRodeo, replanificar } from '../../src/app/servicios/movimientos'
import { guardarPlanAbierto } from '../../src/app/servicios/plan'
import { baseNueva, relojDePrueba } from '../datos/ayuda'

const HOY = { fecha: '2026-12-09', turno: 'AM' as const }

describe('campo de ejemplo', () => {
  it('carga los potreros A, el plan TC-28 y sigue el calendario hasta hoy', async () => {
    const db = baseNueva()
    await cargarCampoEjemplo(db, HOY, relojDePrueba())
    const ctx = (await leerContexto(db))!
    expect(ctx.filas).toHaveLength(12)
    expect(ctx.plan.estado).toBe('activo')
    const periodos = periodosMotor(ctx)
    // TC-28: el primer período es discordia, 8 días desde el 01/11 AM.
    expect(periodos[0]).toMatchObject({ fecha_entrada: '2026-11-01', turno_entrada: 'AM', duracion_dias: 8, vuelta: 1, tasa_aplicada: 'rapida' })
    expect(ctx.movimientos.filter((m) => m.fecha_salida === null)).toHaveLength(1)
    expect(ctx.movimientos.every((m) => m.periodo_pastoreo_id !== null)).toBe(true)

    const hoy = resumenHoy(ctx, HOY)
    expect(hoy.dia_del_plan).toBe(39)
    expect(hoy.actual).not.toBeNull()
    expect(hoy.salteados).toEqual([])
    expect(hoy.vuelta).toEqual({ numero: 1, tasa: 'rapida' })
    expect(hoy.proximos.length).toBeGreaterThan(0)
    expect(hoy.estados.find((e) => e.potrero_id === hoy.actual!.potrero_id)!.estado).toBe('ocupado')
    expect(hoy.estados.find((e) => e.nombre === 'discordia')!.estado).toBe('en_recuperacion')
  })
})

describe('Mover rodeo', () => {
  it('fuera de orden marca salteados y la replanificación sigue desde la salida prevista', async () => {
    const db = baseNueva()
    const reloj = relojDePrueba()
    await cargarCampoEjemplo(db, HOY, reloj)
    let ctx = (await leerContexto(db))!
    const hoy = resumenHoy(ctx, HOY)
    // Saltea el próximo potrero y entra al siguiente.
    const destino = hoy.proximos[1]
    const r = await moverRodeo(db, ctx, { potrero_id: destino.potrero_id, instante: HOY }, reloj)
    expect(r.fuera_de_orden).toBe(true)
    expect(r.salteados.map((p) => p.potrero_id)).toEqual([hoy.proximos[0].potrero_id])
    expect(r.salida_prevista).not.toBeNull()

    ctx = (await leerContexto(db))!
    const version = ctx.plan.version_calendario
    await replanificar(db, ctx, r.salida_prevista!, reloj)
    ctx = (await leerContexto(db))!
    expect(ctx.plan.version_calendario).toBe(version + 1)
    const despues = resumenHoy(ctx, HOY)
    // El primer movimiento nuevo arranca justo en la salida prevista.
    expect(despues.proximos[0].entrada).toEqual(r.salida_prevista)
    expect(despues.salteados).toEqual([hoy.proximos[0].nombre])

    await deshacerUltimoMovimiento(db, ctx, reloj)
    ctx = (await leerContexto(db))!
    expect(ctx.movimientos.filter((m) => m.fecha_salida === null)).toHaveLength(1)
    expect(ctx.movimientos.find((m) => m.fecha_salida === null)!.potrero_id).toBe(hoy.actual!.potrero_id)
  })

  it('no deja registrar un movimiento anterior al último', async () => {
    const db = baseNueva()
    await cargarCampoEjemplo(db, HOY, relojDePrueba())
    const ctx = (await leerContexto(db))!
    await expect(moverRodeo(db, ctx, { potrero_id: ctx.filas[0].potrero.id, instante: { fecha: '2026-11-02', turno: 'AM' } })).rejects.toThrow(
      'antes que el anterior',
    )
  })
})

describe('Guardar plan abierto', () => {
  it('cambia el orden y la calidad y replanifica sin tocar lo ocurrido', async () => {
    const db = baseNueva()
    const reloj = relojDePrueba()
    await cargarCampoEjemplo(db, HOY, reloj)
    let ctx = (await leerContexto(db))!
    const registradosAntes = ctx.movimientos.map((m) => m.periodo_pastoreo_id)
    const cambios = ctx.filas.map((f) => ({ plan_potrero_id: f.pp.id, incluido: true, calidad: f.pp.calidad }))
    cambios.reverse()
    await guardarPlanAbierto(db, ctx, { ...ctx.plan, vueltas_rapidas: 2 }, cambios, reloj)
    ctx = (await leerContexto(db))!
    expect(ctx.plan.vueltas_rapidas).toBe(2)
    expect(ctx.filas[0].potrero.nombre).toBe('P. Mosquetas victor')
    const vigentes = new Set(ctx.periodos.filter((p) => p.vigente).map((p) => p.id))
    for (const id of registradosAntes) expect(vigentes.has(id!)).toBe(true)
  })

  it('pide al menos 2 potreros incluidos', async () => {
    const db = baseNueva()
    await cargarCampoEjemplo(db, HOY, relojDePrueba())
    const ctx = (await leerContexto(db))!
    const cambios = ctx.filas.map((f, i) => ({ plan_potrero_id: f.pp.id, incluido: i === 0, calidad: f.pp.calidad }))
    await expect(guardarPlanAbierto(db, ctx, ctx.plan, cambios)).rejects.toThrow('al menos 2 potreros')
  })
})

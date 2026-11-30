// SPEC 3 (criterios de aceptación) y 5 (reglas del modelo) — Reglas al guardar.
import { describe, expect, it } from 'vitest'
import { activarPlan, cargarDatosIniciales, crear, guardarPotrero, type HolosDB, type Reloj } from '../../src/datos'
import type { GeometriaPoligono, Plan } from '../../src/motor'
import { baseNueva, relojDePrueba } from './ayuda'

const cuadrado: GeometriaPoligono = { type: 'Polygon', coordinates: [[[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]]] }
const potrero = (nombre: string, extra: Record<string, unknown> = {}) => ({
  campo_id: 'campo-1',
  celula_id: null,
  nombre,
  geometria: null,
  superficie_declarada_ha: 7,
  activo: true,
  notas: null,
  ...extra,
})

describe('Reglas al guardar', () => {
  it('SPEC 3.1 un potrero necesita nombre', async () => {
    await expect(guardarPotrero(baseNueva(), potrero('   '))).rejects.toThrow('necesita un nombre')
  })

  it('SPEC 3.1 un potrero dibujado necesita al menos 3 vértices', async () => {
    const linea: GeometriaPoligono = { type: 'Polygon', coordinates: [[[0, 0], [0.01, 0], [0, 0]]] }
    await expect(guardarPotrero(baseNueva(), potrero('A', { geometria: linea }))).rejects.toThrow('3 vértices')
  })

  it('SPEC 5.1 un potrero necesita dibujo o superficie declarada', async () => {
    await expect(guardarPotrero(baseNueva(), potrero('A', { superficie_declarada_ha: null }))).rejects.toThrow('dibujo o una superficie')
  })

  it('SPEC 3.1 dos potreros del mismo campo no pueden llamarse igual', async () => {
    const db = baseNueva()
    const reloj = relojDePrueba()
    await guardarPotrero(db, potrero('Discordia'), reloj)
    await expect(guardarPotrero(db, potrero('  discordia '), reloj)).rejects.toThrow('ya hay un potrero llamado')
    // En otro campo sí puede repetirse.
    await expect(guardarPotrero(db, potrero('Discordia', { campo_id: 'campo-2' }), reloj)).resolves.toBeTruthy()
  })

  it('CM-03 al guardar se calcula la superficie del dibujo; editar conserva el id', async () => {
    const db = baseNueva()
    const reloj = relojDePrueba()
    const p = await guardarPotrero(db, potrero('Pitranto', { geometria: cuadrado, superficie_declarada_ha: null }), reloj)
    expect(Math.abs((p.superficie_calculada_ha ?? 0) - 123.92)).toBeLessThan(0.1)
    const editado = await guardarPotrero(db, { ...p, nombre: 'Pitranto Norte' }, reloj)
    expect([editado.id, editado.nombre, editado.created_at]).toEqual([p.id, 'Pitranto Norte', p.created_at])
    expect(await db.potreros.count()).toBe(1)
  })

  it('SPEC 5.3 una célula tiene como máximo un plan activo', async () => {
    const db: HolosDB = baseNueva()
    const reloj: Reloj = relojDePrueba()
    await cargarDatosIniciales(db, reloj)
    const plan = (nombre: string) =>
      crear<Plan>(
        db.planes,
        {
          celula_id: 'celula-1', tipo: 'abierto', nombre, fecha_inicio: '2026-11-01', fecha_fin: '2027-04-29', estado: 'borrador',
          version_calendario: 1, tr_min_dias: 60, tr_max_dias: 120, modo_recuperacion: 'garantizada', vueltas_rapidas: 1,
          asignacion_kg_ms_por_da: null, selecciones: null, dias_reserva_sequia: null, tolerancia_balance_pct: null, notas: null,
        },
        reloj,
      )
    const a = await plan('Verano 26/27')
    const b = await plan('Otro')
    expect((await activarPlan(db, a.id, reloj)).estado).toBe('activo')
    await expect(activarPlan(db, b.id, reloj)).rejects.toThrow('ya hay un plan activo en esta célula ("Verano 26/27")')
  })
})

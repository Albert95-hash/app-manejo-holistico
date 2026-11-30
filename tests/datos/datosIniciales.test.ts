// SPEC 5.2, 3.5 y 5.6 — Datos iniciales.
import { describe, expect, it } from 'vitest'
import { ID_CONFIGURACION, cargarDatosIniciales } from '../../src/datos'
import { baseNueva, relojDePrueba } from './ayuda'

describe('Datos iniciales', () => {
  it('carga categorías, dos equivalencias de ejemplo, grupos funcionales y configuración, una sola vez', async () => {
    const db = baseNueva()
    expect(await cargarDatosIniciales(db, relojDePrueba())).toBe(true)
    expect(await cargarDatosIniciales(db, relojDePrueba())).toBe(false)
    const categorias = await db.categorias.orderBy('id').toArray()
    expect(categorias).toHaveLength(13)
    const equivalencias = await db.equivalencias.toArray()
    expect(equivalencias.map((e) => [categorias.find((c) => c.id === e.categoria_id)?.nombre, e.peso_min_kg, e.peso_max_kg, e.ev])).toEqual([
      ['OV madre', 35, 45, 0.16],
      ['Cordero', 5, 15, 0.08],
    ])
    const grupos = await db.grupos.toArray()
    expect(grupos).toHaveLength(6)
    expect(grupos.filter((g) => g.es_suelo_desnudo).map((g) => g.nombre)).toEqual(['Suelo desnudo'])
    expect(await db.configuracion.get(ID_CONFIGURACION)).toMatchObject({ tolerancia_suma_cobertura_pct: 5, factor_disponibilidad_atipica: 3 })
  })
})

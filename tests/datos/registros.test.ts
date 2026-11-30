// SPEC 5 — Campos comunes de los registros y borrado lógico.
import { describe, expect, it } from 'vitest'
import { actualizar, borrar, crear, restaurar, vigentes } from '../../src/datos'
import { baseNueva, relojDePrueba } from './ayuda'

describe('Registros (SPEC 5)', () => {
  it('crear pone id, created_at, updated_at y deleted_at nulo', async () => {
    const db = baseNueva()
    const campo = await crear(db.campos, { nombre: 'La Discordia', centro_lat: null, centro_lon: null, notas: null }, relojDePrueba())
    expect(campo).toMatchObject({ id: 'id-1', created_at: '2026-11-30T12:00:00.000Z', updated_at: '2026-11-30T12:00:00.000Z', deleted_at: null })
    expect(await db.campos.get('id-1')).toEqual(campo)
  })

  it('actualizar cambia los datos y updated_at, pero no created_at', async () => {
    const db = baseNueva()
    const reloj = relojDePrueba()
    const campo = await crear(db.campos, { nombre: 'A', centro_lat: null, centro_lon: null, notas: null }, reloj)
    const nuevo = await actualizar(db.campos, campo.id, { nombre: 'B' }, reloj)
    expect([nuevo.nombre, nuevo.created_at, nuevo.updated_at]).toEqual(['B', campo.created_at, '2026-11-30T12:01:00.000Z'])
  })

  it('borrar es lógico: el registro sigue guardado pero no aparece entre los vigentes; se puede restaurar', async () => {
    const db = baseNueva()
    const reloj = relojDePrueba()
    const a = await crear(db.campos, { nombre: 'A', centro_lat: null, centro_lon: null, notas: null }, reloj)
    await crear(db.campos, { nombre: 'B', centro_lat: null, centro_lon: null, notas: null }, reloj)
    await borrar(db.campos, a.id, reloj)
    expect((await db.campos.get(a.id))?.deleted_at).toBe('2026-11-30T12:02:00.000Z')
    expect((await vigentes(db.campos)).map((c) => c.nombre)).toEqual(['B'])
    await expect(actualizar(db.campos, a.id, { nombre: 'X' }, reloj)).rejects.toThrow('borrado')
    await restaurar(db.campos, a.id, reloj)
    expect((await vigentes(db.campos)).map((c) => c.nombre).sort()).toEqual(['A', 'B'])
  })

  it('vigentes filtra por índice', async () => {
    const db = baseNueva()
    const reloj = relojDePrueba()
    for (const [campo_id, nombre] of [['c1', 'Norte'], ['c2', 'Sur'], ['c1', 'Este']]) {
      await crear(db.celulas, { campo_id, nombre, color: '#2a7' }, reloj)
    }
    expect((await vigentes(db.celulas, { indice: 'campo_id', valor: 'c1' })).map((c) => c.nombre).sort()).toEqual(['Este', 'Norte'])
  })
})

// Varios campos y varias células (decisión del autor v1.2, SPEC 11).
import { describe, expect, it } from 'vitest'
import {
  activar,
  borrarCampo,
  borrarCelula,
  borrarPotrero,
  celulaElegida,
  crearCampo,
  crearCelula,
  crearPlanAbierto,
  elegirCelula,
  guardarPotreroSimple,
  listarCampos,
} from '../../src/app/servicios/campos'
import { leerContexto, periodosMotor } from '../../src/app/servicios/contexto'
import { cargarCampoEjemplo } from '../../src/app/servicios/ejemplo'
import { cargarDatosIniciales } from '../../src/datos/datosIniciales'
import { baseNueva, relojDePrueba } from '../datos/ayuda'

const HOY = { fecha: '2026-12-09', turno: 'AM' as const }

async function campoConDosCelulas() {
  const db = baseNueva()
  const reloj = relojDePrueba()
  await cargarDatosIniciales(db, reloj)
  const campo = await crearCampo(db, 'La Esperanza', reloj)
  const madres = await crearCelula(db, campo.id, { nombre: 'Célula 1', rodeo: 'Madres con cría' }, reloj)
  const toros = await crearCelula(db, campo.id, { nombre: 'Célula 2', rodeo: 'Toros' }, reloj)
  for (const [i, ha] of [10, 12, 8].entries()) {
    await guardarPotreroSimple(db, { campo_id: campo.id, celula_id: madres.id, nombre: `M${i + 1}`, superficie_declarada_ha: ha }, reloj)
  }
  for (const [i, ha] of [5, 6].entries()) {
    await guardarPotreroSimple(db, { campo_id: campo.id, celula_id: toros.id, nombre: `T${i + 1}`, superficie_declarada_ha: ha }, reloj)
  }
  return { db, reloj, campo, madres, toros }
}

describe('campos y células', () => {
  it('cada célula tiene su rodeo, sus potreros y su propio plan', async () => {
    const { db, reloj, madres, toros } = await campoConDosCelulas()
    const p1 = await crearPlanAbierto(db, madres.id, { nombre: 'Madres 26-27', fecha_inicio: '2026-12-01' }, reloj)
    await crearPlanAbierto(db, toros.id, { nombre: 'Toros 26-27', fecha_inicio: '2026-12-01' }, reloj)
    await activar(db, p1.id, reloj)

    const lista = await listarCampos(db)
    expect(lista).toHaveLength(1)
    expect(lista[0].celulas.map((c) => [c.rodeo?.nombre, c.potreros, c.plan?.estado])).toEqual([
      ['Madres con cría', 3, 'activo'],
      ['Toros', 2, 'borrador'],
    ])

    const ctxM = (await leerContexto(db, madres.id))!
    expect(ctxM.filas.map((f) => f.potrero.nombre)).toEqual(['M1', 'M2', 'M3'])
    expect(ctxM.filas.every((f) => f.pp.incluido && f.pp.calidad === 5)).toBe(true)
    expect(periodosMotor(ctxM).length).toBeGreaterThan(0)
    const ctxT = (await leerContexto(db, toros.id))!
    expect(ctxT.rodeo?.nombre).toBe('Toros')
    expect(ctxT.filas.map((f) => f.potrero.nombre)).toEqual(['T1', 'T2'])
  })

  it('un potrero nuevo entra sin incluir al plan de su célula; al incluirlo toma su superficie', async () => {
    const { db, reloj, campo, toros } = await campoConDosCelulas()
    await crearPlanAbierto(db, toros.id, { nombre: 'Toros', fecha_inicio: '2026-12-01' }, reloj)
    await guardarPotreroSimple(db, { campo_id: campo.id, celula_id: toros.id, nombre: 'T3', superficie_declarada_ha: 7 }, reloj)
    const fila = (await leerContexto(db, toros.id))!.filas.find((f) => f.potrero.nombre === 'T3')!
    expect(fila.pp.incluido).toBe(false)
    expect(fila.pp.superficie_ha).toBe(7)
  })

  it('no repite nombres de campo ni de célula y no borra potreros con movimientos', async () => {
    const { db, reloj, campo } = await campoConDosCelulas()
    await expect(crearCampo(db, 'la esperanza', reloj)).rejects.toThrow(/ya hay un campo/)
    await expect(crearCelula(db, campo.id, { nombre: 'célula 1', rodeo: 'X' }, reloj)).rejects.toThrow(/ya hay una célula/)
    await expect(guardarPotreroSimple(db, { campo_id: campo.id, celula_id: null, nombre: 'Sin ha', superficie_declarada_ha: 0 }, reloj)).rejects.toThrow(/mayor que 0/)

    const celulaId = await cargarCampoEjemplo(db, HOY, reloj)
    const ctx = (await leerContexto(db, celulaId))!
    const usado = ctx.movimientos[0].potrero_id
    await expect(borrarPotrero(db, usado, reloj)).rejects.toThrow(/movimientos/)
  })

  it('el campo de ejemplo convive con otros campos y el selector recuerda la célula', async () => {
    const { db, reloj, toros } = await campoConDosCelulas()
    const ejemplo = await cargarCampoEjemplo(db, HOY, reloj)
    await expect(cargarCampoEjemplo(db, HOY, reloj)).rejects.toThrow(/ya está cargado/)
    expect((await listarCampos(db)).map((c) => c.campo.nombre)).toEqual(['Campo de ejemplo', 'La Esperanza'])

    await elegirCelula(db, toros.id, reloj)
    expect(await celulaElegida(db)).toBe(toros.id)
    await elegirCelula(db, ejemplo, reloj)
    expect((await leerContexto(db, await celulaElegida(db)))!.filas).toHaveLength(12)

    // Al borrar la célula elegida, el selector pasa a la primera que quede.
    await borrarCelula(db, ejemplo, reloj)
    expect(await celulaElegida(db)).not.toBe(ejemplo)
    const sueltos = (await listarCampos(db)).find((c) => c.campo.nombre === 'Campo de ejemplo')!.potreros
    expect(sueltos.every((p) => p.celula_id === null)).toBe(true)
  })

  it('borrar un campo borra sus células, potreros y planes', async () => {
    const { db, reloj, campo, madres } = await campoConDosCelulas()
    await crearPlanAbierto(db, madres.id, { nombre: 'Madres', fecha_inicio: '2026-12-01' }, reloj)
    await borrarCampo(db, campo.id, reloj)
    expect(await listarCampos(db)).toEqual([])
    expect(await celulaElegida(db)).toBeNull()
    expect(await leerContexto(db, madres.id)).toBeNull()
  })
})

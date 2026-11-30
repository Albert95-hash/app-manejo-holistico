// SPEC 8.2 — CSV para Excel (es-AR) e importación de equivalencias EV.
import { describe, expect, it } from 'vitest'
import { aCSV, cargarDatosIniciales, importarEquivalenciasCSV, leerCSV, leerNumero } from '../../src/datos'
import { baseNueva, relojDePrueba } from './ayuda'

describe('CSV (SPEC 8.2)', () => {
  it('escribe con punto y coma, coma decimal y BOM, y entrecomilla lo necesario', () => {
    const csv = aCSV(
      [
        { titulo: 'Potrero', valor: (f: { n: string; d: number }) => f.n },
        { titulo: 'Días', valor: (f) => f.d },
      ],
      [{ n: 'discordia', d: 7.92 }, { n: 'P. Pasto; "Tio"', d: 5 }],
    )
    expect(csv).toBe('﻿Potrero;Días\r\ndiscordia;7,92\r\n"P. Pasto; ""Tio""";5\r\n')
    expect(leerCSV(csv)).toEqual([['Potrero', 'Días'], ['discordia', '7,92'], ['P. Pasto; "Tio"', '5']])
  })

  it('lee números con coma o con punto', () => {
    expect([leerNumero('0,16'), leerNumero('0.16'), leerNumero('1.234,5'), leerNumero(''), leerNumero('abc')]).toEqual([0.16, 0.16, 1234.5, null, null])
  })

  it('importa equivalencias EV válidas e informa las líneas con errores', async () => {
    const db = baseNueva()
    await cargarDatosIniciales(db, relojDePrueba())
    const texto = [
      'categoria;estado_fisiologico;peso_min_kg;peso_max_kg;ev;fuente',
      'Ov madre;gestación;35;45;0,18;Tabla INTA',
      'Toro;mantenimiento;500;700;1,15;Tabla INTA',
      'Llama;mantenimiento;50;80;0,3;',
      'Vaca Vc;mantenimiento;400;300;0,8;',
    ].join('\n')
    const r = await importarEquivalenciasCSV(db, texto, relojDePrueba())
    expect(r.validas.map((e) => [e.estado_fisiologico, e.ev])).toEqual([['gestación', 0.18], ['mantenimiento', 1.15]])
    expect(r.errores).toEqual([
      { linea: 4, mensaje: 'la categoría "Llama" no existe' },
      { linea: 5, mensaje: 'el peso mínimo tiene que ser menor que el máximo' },
    ])
    expect(await db.equivalencias.count()).toBe(4)
  })

  it('avisa si faltan columnas', async () => {
    const db = baseNueva()
    const r = await importarEquivalenciasCSV(db, 'categoria;ev\nToro;1', relojDePrueba())
    expect(r.errores).toEqual([{ linea: 1, mensaje: 'faltan columnas: estado_fisiologico, peso_min_kg, peso_max_kg' }])
  })
})

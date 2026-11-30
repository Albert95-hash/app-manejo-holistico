// SPEC 8.2 — Copia de seguridad en JSON.
import { describe, expect, it } from 'vitest'
import {
  ErrorCopia,
  borrar,
  cargarDatosIniciales,
  crear,
  exportarCopia,
  importarCopia,
  leerCopia,
  nombreArchivoCopia,
  resumenCopia,
  vigentes,
} from '../../src/datos'
import { baseNueva, relojDePrueba } from './ayuda'

async function baseConDatos() {
  const db = baseNueva()
  const reloj = relojDePrueba()
  await cargarDatosIniciales(db, reloj)
  const campo = await crear(db.campos, { nombre: 'Campo de prueba', centro_lat: -40.1, centro_lon: -71.3, notas: null }, reloj)
  const borrado = await crear(db.campos, { nombre: 'Campo borrado', centro_lat: null, centro_lon: null, notas: null }, reloj)
  await borrar(db.campos, borrado.id, reloj)
  const foto = new Blob([new Uint8Array([0xff, 0xd8, 0x00, 0x01, 0xfe])], { type: 'image/jpeg' })
  await crear(db.muestras, { relevamiento_id: 'r1', potrero_id: 'p1', numero: 1, lat: -40.1, lon: -71.3, foto, observaciones: 'con tilde: trébol' }, reloj)
  return { db, reloj, campo }
}

describe('Copia de seguridad (SPEC 8.2)', () => {
  it('exportar e importar en otro dispositivo deja exactamente los mismos datos, con fotos y borrados', async () => {
    const { db, reloj } = await baseConDatos()
    const texto = await exportarCopia(db, reloj)
    const otro = baseNueva()
    await importarCopia(otro, leerCopia(texto))
    expect((await otro.campos.toArray()).map((c) => [c.nombre, c.deleted_at !== null]).sort()).toEqual([
      ['Campo borrado', true],
      ['Campo de prueba', false],
    ])
    expect(await otro.categorias.count()).toBe(13)
    const [muestra] = await otro.muestras.toArray()
    expect(muestra.observaciones).toBe('con tilde: trébol')
    expect(muestra.foto?.type).toBe('image/jpeg')
    expect([...new Uint8Array(await muestra.foto!.arrayBuffer())]).toEqual([0xff, 0xd8, 0x00, 0x01, 0xfe])
  })

  it('importar reemplaza los datos que había', async () => {
    const { db, reloj } = await baseConDatos()
    const texto = await exportarCopia(db, reloj)
    const otro = baseNueva()
    await crear(otro.campos, { nombre: 'Dato viejo', centro_lat: null, centro_lon: null, notas: null }, relojDePrueba())
    await importarCopia(otro, leerCopia(texto))
    expect((await vigentes(otro.campos)).map((c) => c.nombre)).toEqual(['Campo de prueba'])
  })

  it('el resumen cuenta los registros vigentes, para mostrarlo antes de confirmar', async () => {
    const { db, reloj } = await baseConDatos()
    const resumen = resumenCopia(leerCopia(await exportarCopia(db, reloj)))
    expect([resumen.campos, resumen.categorias, resumen.grupos, resumen.muestras, resumen.potreros]).toEqual([1, 13, 6, 1, 0])
  })

  it('un archivo que no es una copia se rechaza sin tocar los datos', () => {
    expect(() => leerCopia('hola')).toThrow(ErrorCopia)
    expect(() => leerCopia('{"formato":"otra-cosa"}')).toThrow('no es una copia de HOLOS')
    expect(() => leerCopia('{"formato":"holos-copia","version":99,"tablas":{}}')).toThrow('versión más nueva')
    expect(() => leerCopia('{"formato":"holos-copia","version":1,"tablas":{"campos":[{"nombre":"sin id"}]}}')).toThrow('no tiene id')
  })

  it('si la importación falla en el medio, los datos anteriores quedan intactos', async () => {
    const db = baseNueva()
    await crear(db.campos, { nombre: 'Dato que no se pierde', centro_lat: null, centro_lon: null, notas: null }, relojDePrueba())
    const repetido = { id: 'x', created_at: '', updated_at: '', deleted_at: null, nombre: 'A' }
    const copia = leerCopia(JSON.stringify({ formato: 'holos-copia', version: 1, exportada_en: '', tablas: { campos: [repetido, repetido] } }))
    await expect(importarCopia(db, copia)).rejects.toThrow()
    expect((await vigentes(db.campos)).map((c) => c.nombre)).toEqual(['Dato que no se pierde'])
  })

  it('nombre de archivo sugerido', () => {
    expect(nombreArchivoCopia('2026-11-30T12:00:00.000Z')).toBe('holos-copia-2026-11-30.json')
  })
})

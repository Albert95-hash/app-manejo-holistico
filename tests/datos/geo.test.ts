// SPEC 3.1 — Importar y exportar potreros en KML, KMZ y GeoJSON.
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { crearCampo, crearCelula, crearPlanAbierto, guardarPotreroSimple } from '../../src/app/servicios/campos'
import { leerContexto } from '../../src/app/servicios/contexto'
import { exportarKML, importarPotreros, leerArchivoGeo, proponerImportacion } from '../../src/app/servicios/mapa'
import { leerGeoJSON, leerKML, limites } from '../../src/datos/geo'
import { cargarDatosIniciales } from '../../src/datos/datosIniciales'
import { vigentes } from '../../src/datos/registros'
import { superficieCalculadaHa } from '../../src/motor/comunes'
import { baseNueva, relojDePrueba } from './ayuda'

// Cuadrados de ~100 m y ~200 m de lado cerca de -42.3, -71.7 (como los exporta Google Earth).
const cuadrado = (lon: number, lat: number, dLon: number, dLat: number) =>
  `${lon},${lat},0 ${lon + dLon},${lat},0 ${lon + dLon},${lat + dLat},0 ${lon},${lat + dLat},0 ${lon},${lat},0`
const KML = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>potreros</name><Folder><name>campo</name>
<Placemark><name>potrero de la casa</name><Style><LineStyle><color>ff0000ff</color></LineStyle></Style>
 <Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>
   ${cuadrado(-71.74, -42.29, 0.0012126, 0.0009)}
 </coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
<Placemark><name><![CDATA[Mallín & bajo]]></name><Polygon><outerBoundaryIs><LinearRing><coordinates>${cuadrado(-71.73, -42.29, 0.0024252, 0.0018)}</coordinates></LinearRing></outerBoundaryIs>
 <innerBoundaryIs><LinearRing><coordinates>${cuadrado(-71.7295, -42.2895, 0.0006063, 0.00045)}</coordinates></LinearRing></innerBoundaryIs></Polygon></Placemark>
<Placemark><name>aguada</name><Point><coordinates>-71.735,-42.285,0</coordinates></Point></Placemark>
<Placemark><name>raya</name><Polygon><outerBoundaryIs><LinearRing><coordinates>-71.7,-42.2,0 -71.69,-42.2,0 -71.7,-42.2,0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
</Folder></Document></kml>`

describe('leer KML', () => {
  it('toma cada polígono con su nombre, descarta puntos y polígonos de menos de 3 vértices', () => {
    const r = leerKML(KML)
    expect(r.poligonos.map((p) => p.nombre)).toEqual(['potrero de la casa', 'Mallín & bajo'])
    expect(r.descartados).toEqual(['aguada (no es un polígono)', 'raya (menos de 3 vértices)'])
    const [casa, mallin] = r.poligonos
    expect(casa.geometria.coordinates[0]).toHaveLength(5)
    expect(casa.geometria.coordinates[0][0]).toEqual([-71.74, -42.29])
    expect(superficieCalculadaHa(casa.geometria)).toBeGreaterThan(0.9)
    expect(superficieCalculadaHa(casa.geometria)).toBeLessThan(1.1)
    // El hueco se descuenta: 4 ha − 0,25 ha.
    expect(mallin.geometria.coordinates).toHaveLength(2)
    expect(superficieCalculadaHa(mallin.geometria)).toBeCloseTo(3.75, 0)
    expect(limites(r.poligonos.map((p) => p.geometria))![0]).toBe(-71.74)
  })

  it('lee el KML dentro de un KMZ y también GeoJSON', () => {
    const kmz = zipSync({ 'doc.kml': strToU8(KML) })
    expect(leerArchivoGeo('potreros.kmz', kmz).poligonos).toHaveLength(2)
    const gj = leerGeoJSON(
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { name: 'A' },
            geometry: leerKML(KML).poligonos[0].geometria,
          },
        ],
      }),
    )
    expect(gj.poligonos[0].nombre).toBe('A')
    expect(() => leerKML('hola')).toThrow(/no es un KML/)
  })
})

describe('importar potreros al campo', () => {
  it('propone vincular por nombre o palabra y superficie parecida, y crea los demás', async () => {
    const db = baseNueva()
    const reloj = relojDePrueba()
    await cargarDatosIniciales(db, reloj)
    const campo = await crearCampo(db, 'La Esperanza', reloj)
    const cel = await crearCelula(db, campo.id, { nombre: 'Célula 1', rodeo: 'R1' }, reloj)
    const casa = await guardarPotreroSimple(
      db,
      {
        campo_id: campo.id,
        celula_id: cel.id,
        nombre: 'P. Casa',
        superficie_declarada_ha: 1,
      },
      reloj,
    )
    await guardarPotreroSimple(
      db,
      {
        campo_id: campo.id,
        celula_id: cel.id,
        nombre: 'Otro',
        superficie_declarada_ha: 3,
      },
      reloj,
    )
    await crearPlanAbierto(db, cel.id, { nombre: 'Plan', fecha_inicio: '2026-12-01' }, reloj)

    const filas = proponerImportacion(leerKML(KML), await vigentes(db.potreros))
    expect(filas.map((f) => f.destino_id)).toEqual([casa.id, null])
    const r = await importarPotreros(db, campo.id, cel.id, filas, { usar_superficie_dibujo: true }, reloj)
    expect(r).toEqual({ nuevos: 1, actualizados: 1 })

    const potreros = await vigentes(db.potreros)
    const casaNueva = potreros.find((p) => p.id === casa.id)!
    expect(casaNueva.nombre).toBe('P. Casa')
    expect(casaNueva.superficie_declarada_ha).toBeNull()
    expect(casaNueva.superficie_calculada_ha).toBeGreaterThan(0.9)
    const mallin = potreros.find((p) => p.nombre === 'Mallín & bajo')!
    expect(mallin.celula_id).toBe(cel.id)
    // El nuevo aparece sin incluir en el plan de la célula.
    const ctx = (await leerContexto(db, cel.id))!
    expect(ctx.filas.find((f) => f.potrero.id === mallin.id)!.pp.incluido).toBe(false)

    // Exportar y volver a leer da los mismos dibujos.
    const otra = leerKML(await exportarKML(db, campo.id))
    expect(otra.poligonos.map((p) => p.nombre).sort()).toEqual(['Mallín & bajo', 'P. Casa'])
    expect(otra.poligonos.find((p) => p.nombre === 'P. Casa')!.geometria).toEqual(casaNueva.geometria)
  })

  it('no deja dos dibujos en el mismo potrero', async () => {
    const db = baseNueva()
    const reloj = relojDePrueba()
    await cargarDatosIniciales(db, reloj)
    const campo = await crearCampo(db, 'X', reloj)
    const p = await guardarPotreroSimple(
      db,
      {
        campo_id: campo.id,
        celula_id: null,
        nombre: 'A',
        superficie_declarada_ha: 1,
      },
      reloj,
    )
    const filas = proponerImportacion(leerKML(KML), []).map((f) => ({
      ...f,
      destino_id: p.id,
    }))
    await expect(importarPotreros(db, campo.id, null, filas, { usar_superficie_dibujo: false }, reloj)).rejects.toThrow(/mismo potrero/)
  })
})

describe('superficie del plan tras dibujar (CM-03)', () => {
  it('el plan conserva la superficie copiada hasta que se pide usar la actual', async () => {
    const { cargarCampoEjemplo } = await import('../../src/app/servicios/ejemplo')
    const { guardarPlanAbierto } = await import('../../src/app/servicios/plan')
    const db = baseNueva()
    const reloj = relojDePrueba()
    const celulaId = await cargarCampoEjemplo(db, { fecha: '2026-12-09', turno: 'AM' }, reloj)
    let ctx = (await leerContexto(db, celulaId))!
    const casa = ctx.filas.find((f) => f.potrero.nombre === 'P. Casa')!
    // El cuadrado de prueba (~1 ha) no se parece a P. Casa (4,6 ha): el productor lo elige a mano.
    const filas = proponerImportacion(leerKML(KML), ctx.filas.map((f) => f.potrero)).slice(0, 1)
    expect(filas[0].destino_id).toBeNull()
    filas[0].destino_id = casa.potrero.id
    await importarPotreros(db, ctx.campo.id, celulaId, filas, { usar_superficie_dibujo: true }, reloj)

    ctx = (await leerContexto(db, celulaId))!
    const fila = ctx.filas.find((f) => f.potrero.id === casa.potrero.id)!
    expect(fila.pp.superficie_ha).toBe(4.6)
    const nueva = fila.potrero.superficie_calculada_ha!
    expect(nueva).not.toBe(4.6)

    const cambios = ctx.filas.map((f) => ({ plan_potrero_id: f.pp.id, incluido: f.pp.incluido, calidad: f.pp.calidad, actualizar_superficie: f.pp.id === fila.pp.id }))
    await guardarPlanAbierto(db, ctx, ctx.plan, cambios, reloj)
    ctx = (await leerContexto(db, celulaId))!
    expect(ctx.filas.find((f) => f.potrero.id === casa.potrero.id)!.pp.superficie_ha).toBe(nueva)
  })
})

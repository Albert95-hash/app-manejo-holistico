// SPEC 3.1 — Importar y exportar potreros en KML (Google Earth) y GeoJSON.
// El lector de KML no depende del navegador (sirve en los tests): busca cada <Placemark> con su
// <name> y sus polígonos. Las coordenadas KML vienen como "lon,lat[,alt]" separadas por espacios.

import type { GeometriaPoligono } from '../motor/tipos'
import { ErrorDatos } from './registros'

export interface PoligonoImportado {
  nombre: string
  geometria: GeometriaPoligono
}

export interface LecturaGeo {
  poligonos: PoligonoImportado[]
  /** Lugares que no se pudieron usar (puntos, líneas, polígonos con menos de 3 vértices). */
  descartados: string[]
}

function textoDe(xml: string, etiqueta: string): string | null {
  const m = new RegExp(`<(?:\\w+:)?${etiqueta}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${etiqueta}>`, 'i').exec(xml)
  return m ? m[1] : null
}

function todos(xml: string, etiqueta: string): string[] {
  const re = new RegExp(`<(?:\\w+:)?${etiqueta}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${etiqueta}>`, 'gi')
  return [...xml.matchAll(re)].map((m) => m[1])
}

function limpiarTexto(t: string): string {
  return t
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

/** "lon,lat,alt lon,lat,alt …" → anillo cerrado de [lon, lat]. */
function leerAnillo(texto: string): number[][] {
  const puntos = texto
    .trim()
    .split(/\s+/)
    .map((p) => p.split(',').map(Number))
    .filter((p) => p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map(([lon, lat]) => [lon, lat])
  // Sin vértices repetidos seguidos.
  const unicos = puntos.filter((p, i) => i === 0 || p[0] !== puntos[i - 1][0] || p[1] !== puntos[i - 1][1])
  if (unicos.length > 1) {
    const [a, z] = [unicos[0], unicos[unicos.length - 1]]
    if (a[0] !== z[0] || a[1] !== z[1]) unicos.push([...a])
  }
  return unicos
}

/** Cantidad de vértices distintos de un anillo cerrado. */
export function verticesAnillo(anillo: number[][]): number {
  return Math.max(0, anillo.length - 1)
}

/** Lee un KML de Google Earth: un polígono por lugar (si un lugar tiene varios, se numeran). */
export function leerKML(texto: string): LecturaGeo {
  if (!/<kml[\s>]/i.test(texto)) throw new ErrorDatos('el archivo no es un KML')
  const poligonos: PoligonoImportado[] = []
  const descartados: string[] = []
  todos(texto, 'Placemark').forEach((pm, i) => {
    const nombre = limpiarTexto(textoDe(pm, 'name') ?? '') || `Potrero ${i + 1}`
    const polis = todos(pm, 'Polygon')
    if (polis.length === 0) {
      descartados.push(`${nombre} (no es un polígono)`)
      return
    }
    polis.forEach((poli, j) => {
      const exterior = leerAnillo(textoDe(textoDe(poli, 'outerBoundaryIs') ?? '', 'coordinates') ?? '')
      const huecos = todos(poli, 'innerBoundaryIs')
        .map((ib) => leerAnillo(textoDe(ib, 'coordinates') ?? ''))
        .filter((a) => verticesAnillo(a) >= 3)
      const n = polis.length > 1 ? `${nombre} ${j + 1}` : nombre
      if (verticesAnillo(exterior) < 3) {
        descartados.push(`${n} (menos de 3 vértices)`)
        return
      }
      poligonos.push({
        nombre: n,
        geometria: { type: 'Polygon', coordinates: [exterior, ...huecos] },
      })
    })
  })
  return { poligonos, descartados }
}

/** Lee un GeoJSON (FeatureCollection, Feature o geometría) con polígonos; el nombre sale de `properties.nombre` o `name`. */
export function leerGeoJSON(texto: string): LecturaGeo {
  let datos: unknown
  try {
    datos = JSON.parse(texto)
  } catch {
    throw new ErrorDatos('el archivo no es un GeoJSON válido')
  }
  const poligonos: PoligonoImportado[] = []
  const descartados: string[] = []
  type Feature = {
    type: string
    properties?: Record<string, unknown> | null
    geometry?: { type: string; coordinates: unknown } | null
  }
  const d = datos as { type?: string; features?: Feature[] }
  const features: Feature[] =
    d.type === 'FeatureCollection'
      ? (d.features ?? [])
      : d.type === 'Feature'
        ? [d as Feature]
        : [{ type: 'Feature', geometry: d as Feature['geometry'] }]
  features.forEach((f, i) => {
    const nombre = String(f.properties?.nombre ?? f.properties?.name ?? `Potrero ${i + 1}`).trim()
    const g = f.geometry
    const lista = g?.type === 'Polygon' ? [g.coordinates as number[][][]] : g?.type === 'MultiPolygon' ? (g.coordinates as number[][][][]) : []
    if (lista.length === 0) descartados.push(`${nombre} (no es un polígono)`)
    lista.forEach((coords, j) => {
      const n = lista.length > 1 ? `${nombre} ${j + 1}` : nombre
      const anillos = coords.map((a) => leerAnillo(a.map((p) => p.join(',')).join(' ')))
      if (!anillos[0] || verticesAnillo(anillos[0]) < 3) descartados.push(`${n} (menos de 3 vértices)`)
      else
        poligonos.push({
          nombre: n,
          geometria: { type: 'Polygon', coordinates: anillos },
        })
    })
  })
  return { poligonos, descartados }
}

function escaparXML(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Exporta potreros dibujados a KML (se abre en Google Earth). */
export function aKML(nombreDocumento: string, potreros: PoligonoImportado[]): string {
  const anillo = (a: number[][]) => a.map(([lon, lat]) => `${lon},${lat},0`).join(' ')
  const lugares = potreros
    .map((p) => {
      const [ext, ...huecos] = p.geometria.coordinates
      const interiores = huecos
        .map((h) => `<innerBoundaryIs><LinearRing><coordinates>${anillo(h)}</coordinates></LinearRing></innerBoundaryIs>`)
        .join('')
      return `<Placemark><name>${escaparXML(p.nombre)}</name><Polygon><outerBoundaryIs><LinearRing><coordinates>${anillo(ext)}</coordinates></LinearRing></outerBoundaryIs>${interiores}</Polygon></Placemark>`
    })
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${escaparXML(nombreDocumento)}</name>\n${lugares}\n</Document></kml>\n`
}

/** Exporta potreros a GeoJSON (FeatureCollection con `nombre` y la superficie). */
export function aGeoJSON(potreros: (PoligonoImportado & { superficie_ha?: number | null })[]): string {
  return JSON.stringify(
    {
      type: 'FeatureCollection',
      features: potreros.map((p) => ({
        type: 'Feature',
        properties: {
          nombre: p.nombre,
          superficie_ha: p.superficie_ha ?? null,
        },
        geometry: p.geometria,
      })),
    },
    null,
    1,
  )
}

/** Rectángulo [oeste, sur, este, norte] que contiene todas las geometrías. */
export function limites(geometrias: GeometriaPoligono[]): [number, number, number, number] | null {
  let o = Infinity,
    s = Infinity,
    e = -Infinity,
    n = -Infinity
  for (const g of geometrias)
    for (const [lon, lat] of g.coordinates[0] ?? []) {
      o = Math.min(o, lon)
      e = Math.max(e, lon)
      s = Math.min(s, lat)
      n = Math.max(n, lat)
    }
  return Number.isFinite(o) ? [o, s, e, n] : null
}

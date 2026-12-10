// SPEC 3.1 — Mapa: importar potreros dibujados (KML de Google Earth, KMZ o GeoJSON), vincularlos con
// potreros que ya existan y exportarlos.

import { unzipSync, strFromU8 } from 'fflate'
import type { HolosDB } from '../../datos/db'
import { ID_CONFIGURACION } from '../../datos/db'
import { aGeoJSON, aKML, leerGeoJSON, leerKML, type LecturaGeo } from '../../datos/geo'
import { ErrorDatos, actualizar, relojDelSistema, vigentes, type Reloj } from '../../datos/registros'
import { guardarPotrero } from '../../datos/reglasGuardado'
import { sumarAPlanesAbiertos } from './campos'
import { superficieCalculadaHa, superficiePotrero } from '../../motor/comunes'
import { claveNormalizada } from '../../motor/monitoreo'
import type { GeometriaPoligono, Potrero } from '../../motor/tipos'

/**
 * Imagen satelital por defecto (SPEC 5.6 `url_teselas`, antes vacía, DT-04): Esri World Imagery,
 * con su atribución. Se puede cambiar en la configuración.
 */
export const TESELAS_POR_DEFECTO = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
export const ATRIBUCION_POR_DEFECTO = 'Imagen © Esri, Maxar, Earthstar Geographics'

export async function urlTeselas(db: HolosDB): Promise<string> {
  const conf = await db.configuracion.get(ID_CONFIGURACION)
  return conf?.url_teselas?.trim() || TESELAS_POR_DEFECTO
}

/** Lee un archivo de potreros según su extensión: .kml, .kmz (KML comprimido) o .geojson/.json. */
export function leerArchivoGeo(nombre: string, bytes: Uint8Array): LecturaGeo {
  const ext = nombre.toLowerCase().split('.').pop()
  if (ext === 'kmz') {
    const archivos = unzipSync(bytes)
    const kml = Object.keys(archivos).find((n) => n.toLowerCase().endsWith('.kml'))
    if (!kml) throw new ErrorDatos('el KMZ no tiene un KML adentro')
    return leerKML(strFromU8(archivos[kml]))
  }
  const texto = strFromU8(bytes)
  if (ext === 'geojson' || ext === 'json') return leerGeoJSON(texto)
  return leerKML(texto)
}

// ---------- Propuesta de importación ----------

export interface FilaImportacion {
  nombre: string
  geometria: GeometriaPoligono
  superficie_dibujo_ha: number
  /** Potrero existente al que se le pone este dibujo; null = potrero nuevo. */
  destino_id: string | null
  /** No importar esta fila. */
  omitir: boolean
}

const PALABRAS_VACIAS = new Set(['potrero', 'p', 'del', 'de', 'la', 'las', 'el', 'los', 'y'])

function palabras(nombre: string): Set<string> {
  return new Set(
    claveNormalizada(nombre)
      .split(/[^a-z0-9ñ]+/)
      .filter((w) => w.length > 0 && !PALABRAS_VACIAS.has(w)),
  )
}

/** Distancia de edición (letras cambiadas, agregadas o quitadas). */
function distancia(a: string, b: string): number {
  let previa = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const fila = [i]
    for (let j = 1; j <= b.length; j++) fila[j] = Math.min(previa[j] + 1, fila[j - 1] + 1, previa[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    previa = fila
  }
  return previa[b.length]
}

/** Misma palabra, una abreviatura ("R." por "rodeo" no: solo prefijos de 4+ letras) o un error de tipeo. */
function palabrasParecidas(a: string, b: string): boolean {
  if (a === b) return true
  const [corta, larga] = a.length <= b.length ? [a, b] : [b, a]
  if (corta.length >= 4 && larga.startsWith(corta)) return true
  return corta.length >= 5 && distancia(a, b) <= 2
}

/**
 * Propone a qué potrero existente corresponde cada polígono: mismo nombre; si no, el que comparte
 * alguna palabra del nombre (aunque tenga un error de tipeo) y tiene superficie parecida (±15 %). Cada potrero se usa una sola vez.
 * Es solo una sugerencia: el productor la confirma o la cambia antes de importar.
 */
export function proponerImportacion(lectura: LecturaGeo, existentes: Potrero[]): FilaImportacion[] {
  const usados = new Set<string>()
  const filas: FilaImportacion[] = lectura.poligonos.map((p) => ({
    nombre: p.nombre,
    geometria: p.geometria,
    superficie_dibujo_ha: superficieCalculadaHa(p.geometria),
    destino_id: null,
    omitir: false,
  }))
  for (const f of filas) {
    const igual = existentes.find((e) => !usados.has(e.id) && claveNormalizada(e.nombre) === claveNormalizada(f.nombre))
    if (igual) {
      f.destino_id = igual.id
      usados.add(igual.id)
    }
  }
  for (const f of filas) {
    if (f.destino_id) continue
    const pf = palabras(f.nombre)
    const candidatos = existentes
      .filter((e) => !usados.has(e.id))
      .map((e) => {
        const comunes = [...palabras(e.nombre)].filter((w) => [...pf].some((x) => palabrasParecidas(w, x))).length
        const sup = superficiePotrero(e)
        const dif = sup ? Math.abs(sup - f.superficie_dibujo_ha) / sup : 1
        return { e, comunes, dif }
      })
      .filter((c) => c.comunes > 0 && c.dif <= 0.15)
      .sort((a, b) => b.comunes - a.comunes || a.dif - b.dif)
    if (candidatos[0]) {
      f.destino_id = candidatos[0].e.id
      usados.add(candidatos[0].e.id)
    }
  }
  return filas
}

export interface ResultadoImportacion {
  nuevos: number
  actualizados: number
}

/**
 * Guarda la importación en el campo. A un potrero existente se le agrega el dibujo (conserva su
 * nombre, su célula y su superficie declarada salvo que `usar_superficie_dibujo` la borre). Los
 * nuevos quedan en `celulaId` (o sin célula).
 */
export async function importarPotreros(
  db: HolosDB,
  campoId: string,
  celulaId: string | null,
  filas: FilaImportacion[],
  opciones: { usar_superficie_dibujo: boolean },
  reloj: Reloj = relojDelSistema,
): Promise<ResultadoImportacion> {
  const elegidas = filas.filter((f) => !f.omitir)
  const destinos = elegidas.map((f) => f.destino_id).filter(Boolean)
  if (new Set(destinos).size !== destinos.length) throw new ErrorDatos('dos dibujos van al mismo potrero: elegí uno solo para cada potrero')
  const nuevosNombres = elegidas.filter((f) => !f.destino_id).map((f) => claveNormalizada(f.nombre.trim()))
  if (new Set(nuevosNombres).size !== nuevosNombres.length) throw new ErrorDatos('hay dos potreros nuevos con el mismo nombre')
  let nuevos = 0
  let actualizados = 0
  const creados: Potrero[] = []
  await db.transaction('rw', [db.potreros], async () => {
    for (const f of elegidas) {
      if (f.destino_id) {
        const p = await db.potreros.get(f.destino_id)
        if (!p || p.campo_id !== campoId) throw new ErrorDatos(`el potrero elegido para "${f.nombre}" no es de este campo`)
        await guardarPotrero(
          db,
          {
            id: p.id,
            campo_id: p.campo_id,
            celula_id: p.celula_id,
            nombre: p.nombre,
            geometria: f.geometria,
            superficie_declarada_ha: opciones.usar_superficie_dibujo ? null : p.superficie_declarada_ha,
            activo: p.activo,
            notas: p.notas,
          },
          reloj,
        )
        actualizados++
      } else {
        const p = await guardarPotrero(
          db,
          {
            campo_id: campoId,
            celula_id: celulaId,
            nombre: f.nombre,
            geometria: f.geometria,
            superficie_declarada_ha: null,
            activo: true,
            notas: null,
          },
          reloj,
        )
        creados.push(p)
        nuevos++
      }
    }
  })
  // Los nuevos de una célula aparecen (sin incluir) en sus planes, como al cargarlos a mano.
  for (const p of creados) if (p.celula_id) await sumarAPlanesAbiertos(db, p, reloj)
  return { nuevos, actualizados }
}

/** Quita el dibujo de un potrero (conserva la superficie declarada o, si no tenía, la calculada). */
export async function quitarDibujo(db: HolosDB, potreroId: string, reloj: Reloj = relojDelSistema): Promise<void> {
  const p = await db.potreros.get(potreroId)
  if (!p) return
  await actualizar(
    db.potreros,
    p.id,
    {
      geometria: null,
      superficie_calculada_ha: null,
      superficie_declarada_ha: superficiePotrero(p),
    },
    reloj,
  )
}

// ---------- Exportar ----------

async function dibujados(db: HolosDB, campoId: string) {
  return (await vigentes(db.potreros, { indice: 'campo_id', valor: campoId }))
    .filter((p) => p.geometria)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    .map((p) => ({
      nombre: p.nombre,
      geometria: p.geometria as GeometriaPoligono,
      superficie_ha: superficiePotrero(p),
    }))
}

export async function exportarKML(db: HolosDB, campoId: string): Promise<string> {
  const campo = await db.campos.get(campoId)
  return aKML(campo?.nombre ?? 'Potreros', await dibujados(db, campoId))
}

export async function exportarGeoJSON(db: HolosDB, campoId: string): Promise<string> {
  return aGeoJSON(await dibujados(db, campoId))
}

// SPEC 3.1 — Mapa del campo sobre imagen satelital (Leaflet). Cada potrero dibujado se pinta con el
// color de su estado (RG-06) y lleva su etiqueta (MP-01: nombre, superficie y días; con poco zoom,
// solo el nombre). Sin conexión, si la imagen no está guardada, los potreros se ven sobre fondo liso.
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { EstadoPotrero } from '../../../motor/registro'
import type { GeometriaPoligono } from '../../../motor/tipos'
import { num, numFijo } from '../../formato'
import { ATRIBUCION_POR_DEFECTO } from '../../servicios/mapa'
import { ESTADOS } from '../estados'

export interface PotreroEnMapa {
  id: string
  nombre: string
  geometria: GeometriaPoligono
  superficie_ha: number | null
  /** Estado en el plan de la célula elegida; null si es de otra célula o no está en el plan. */
  estado: EstadoPotrero | null
  tp_min?: number | null
  tp_max?: number | null
  /** Color de su célula (borde), si tiene. */
  color_celula?: string | null
}

interface Props {
  potreros: PotreroEnMapa[]
  urlTeselas: string
  seleccionado?: string | null
  alTocar?: (id: string) => void
  /** Potrero donde está el rodeo y nombre del rodeo (marcador). */
  rodeo?: { potrero_id: string; nombre: string } | null
  arribaDerecha?: ReactNode
  alto?: number | string
  leyenda?: boolean
}


/** Distancia (en grados, aproximada) de un punto al borde de un anillo. */
function distanciaAlBorde(x: number, y: number, anillo: number[][]): number {
  let min = Infinity
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [ax, ay] = anillo[j]
    const [bx, by] = anillo[i]
    const dx = bx - ax
    const dy = by - ay
    const t = dx === 0 && dy === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    min = Math.min(min, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)))
  }
  return min
}

function adentro(x: number, y: number, anillo: number[][]): boolean {
  let dentro = false
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i]
    const [xj, yj] = anillo[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro
  }
  return dentro
}

/**
 * Punto para la etiqueta: el más alejado del borde dentro del potrero (búsqueda en grilla), así la
 * etiqueta queda adentro aunque el potrero tenga forma de L o de medialuna.
 */
function puntoEtiqueta(g: GeometriaPoligono): L.LatLng {
  const [ext, ...huecos] = g.coordinates
  const xs = ext.map((p) => p[0])
  const ys = ext.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  // Corrección de la longitud por la latitud para medir distancias parejas.
  const k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180)
  const escalar = (a: number[][]) => a.map(([x, y]) => [x * k, y])
  const extK = escalar(ext)
  const huecosK = huecos.map(escalar)
  let mejor = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, d: -1 }
  const N = 24
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++) {
      const x = x0 + ((x1 - x0) * i) / N
      const y = y0 + ((y1 - y0) * j) / N
      if (!adentro(x * k, y, extK) || huecosK.some((h) => adentro(x * k, y, h))) continue
      const d = Math.min(distanciaAlBorde(x * k, y, extK), ...huecosK.map((h) => distanciaAlBorde(x * k, y, h)))
      if (d > mejor.d) mejor = { x, y, d }
    }
  return L.latLng(mejor.y, mejor.x)
}

export function MapaCampo({ potreros, urlTeselas, seleccionado, alTocar, rodeo, arribaDerecha, alto, leyenda = true }: Props) {
  const div = useRef<HTMLDivElement>(null)
  const mapa = useRef<L.Map | null>(null)
  const capa = useRef<L.LayerGroup | null>(null)
  const encuadrado = useRef<string>('')
  const etiquetas = useRef<{ poli: L.Polygon; marca: L.Marker }[]>([])
  const gps = useRef<{
    id: number
    marca: L.CircleMarker | null
    circulo: L.Circle | null
  } | null>(null)
  const [sinImagen, setSinImagen] = useState(false)
  const [gpsActivo, setGpsActivo] = useState(false)
  const [gpsError, setGpsError] = useState<string | null>(null)
  const alTocarRef = useRef(alTocar)
  alTocarRef.current = alTocar

  // Crear el mapa una vez.
  useEffect(() => {
    if (!div.current) return
    const m = L.map(div.current, {
      zoomControl: true,
      attributionControl: true,
      zoomSnap: 0.25,
    })
    m.attributionControl.setPrefix(false)
    const teselas = L.tileLayer(urlTeselas, {
      maxZoom: 19,
      maxNativeZoom: 18,
      attribution: ATRIBUCION_POR_DEFECTO,
      crossOrigin: true,
    })
    let errores = 0
    teselas.on('tileerror', () => {
      errores++
      if (errores > 3) setSinImagen(true)
    })
    teselas.on('tileload', () => setSinImagen(false))
    teselas.addTo(m)
    capa.current = L.layerGroup().addTo(m)
    m.on('zoomend', () => ajustarEtiquetas(m, etiquetas.current))
    mapa.current = m
    // Un mapa nuevo no tiene vista: hay que volver a encuadrar los potreros.
    encuadrado.current = ''
    return () => {
      if (gps.current) navigator.geolocation?.clearWatch(gps.current.id)
      m.remove()
      mapa.current = null
    }
  }, [urlTeselas])

  // Dibujar potreros.
  useEffect(() => {
    const m = mapa.current
    const g = capa.current
    if (!m || !g) return
    g.clearLayers()
    etiquetas.current = []
    for (const p of potreros) {
      const anillos = p.geometria.coordinates.map((a) => a.map(([lon, lat]) => [lat, lon] as [number, number]))
      const clase = ['potrero-mapa', p.estado ? `estado-${p.estado}` : 'sin-estado', p.id === seleccionado ? 'elegido' : ''].join(' ')
      const poli = L.polygon(anillos, {
        className: clase,
        weight: p.id === seleccionado ? 4 : 2,
      })
      if (!p.estado && p.color_celula) poli.setStyle({ color: p.color_celula })
      poli.on('click', () => alTocarRef.current?.(p.id))
      poli.addTo(g)
      const dias = p.tp_min != null && p.tp_max != null ? `<span class="det">${num(p.tp_min, 1)}–${num(p.tp_max, 1)} d</span>` : ''
      const sup = p.superficie_ha != null ? `<span class="det">${numFijo(p.superficie_ha)} ha</span>` : ''
      const marca = rodeo?.potrero_id === p.id ? `<span class="marcador-rodeo">${escapar(rodeo.nombre)}</span>` : ''
      const etiqueta = L.marker(puntoEtiqueta(p.geometria), {
        icon: L.divIcon({
          className: 'etiqueta-potrero',
          html: `${marca}<strong>${escapar(p.nombre)}</strong>${sup}${dias}`,
          iconSize: undefined,
        }),
        keyboard: false,
      })
      etiqueta.on('click', () => alTocarRef.current?.(p.id))
      etiqueta.addTo(g)
      etiquetas.current.push({ poli, marca: etiqueta })
    }
    // Encuadrar al cambiar el conjunto de potreros (no al tocar uno).
    const clave = potreros.map((p) => p.id).join(',')
    if (clave !== encuadrado.current && potreros.length > 0) {
      encuadrado.current = clave
      const b = L.latLngBounds(potreros.flatMap((p) => p.geometria.coordinates[0].map(([lon, lat]) => [lat, lon] as [number, number])))
      m.fitBounds(b, { padding: [24, 24] })
    }
    ajustarEtiquetas(m, etiquetas.current)
  }, [potreros, seleccionado, rodeo])

  // El contenedor cambia de tamaño (paneles, rotación de la tablet).
  useEffect(() => {
    if (!div.current) return
    const ro = new ResizeObserver(() => mapa.current?.invalidateSize())
    ro.observe(div.current)
    return () => ro.disconnect()
  }, [])

  const alternarGps = () => {
    const m = mapa.current
    if (!m) return
    if (gps.current) {
      navigator.geolocation.clearWatch(gps.current.id)
      gps.current.marca?.remove()
      gps.current.circulo?.remove()
      gps.current = null
      setGpsActivo(false)
      return
    }
    if (!navigator.geolocation) {
      setGpsError('Este dispositivo no da la ubicación.')
      return
    }
    setGpsError(null)
    let primera = true
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const ll = L.latLng(pos.coords.latitude, pos.coords.longitude)
        const g = gps.current
        if (!g) return
        if (!g.marca) {
          g.circulo = L.circle(ll, {
            radius: pos.coords.accuracy,
            className: 'gps-precision',
            interactive: false,
          }).addTo(m)
          g.marca = L.circleMarker(ll, {
            radius: 8,
            className: 'gps-punto',
            interactive: false,
          }).addTo(m)
        } else {
          g.marca.setLatLng(ll)
          g.circulo?.setLatLng(ll).setRadius(pos.coords.accuracy)
        }
        if (primera) {
          primera = false
          m.setView(ll, Math.max(m.getZoom(), 16))
        }
      },
      (err) =>
        setGpsError(err.code === err.PERMISSION_DENIED ? 'Permiso de ubicación denegado: habilitalo en Chrome.' : 'No se pudo obtener la ubicación.'),
      { enableHighAccuracy: true, maximumAge: 10_000 },
    )
    gps.current = { id, marca: null, circulo: null }
    setGpsActivo(true)
  }

  const usados = new Set(potreros.map((p) => p.estado).filter(Boolean) as EstadoPotrero[])
  return (
    <section className="mapa mapa-real" aria-label="Mapa del campo" style={alto ? { minHeight: alto } : undefined}>
      <div ref={div} className="mapa-leaflet" />
      <div className="hud hud-arriba-izq">
        <span
          className="punto"
          style={{
            background: sinImagen ? 'var(--e-pendiente)' : 'var(--e-recuperado)',
          }}
        />
        {sinImagen ? 'Sin imagen satelital (sin conexión)' : 'Satelital'}
      </div>
      {arribaDerecha && <div className="hud hud-arriba-der">{arribaDerecha}</div>}
      <button
        className={`boton boton-icono hud-gps${gpsActivo ? ' activo' : ''}`}
        aria-label={gpsActivo ? 'Dejar de mostrar mi ubicación' : 'Mostrar mi ubicación'}
        onClick={alternarGps}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        </svg>
      </button>
      {gpsError && <div className="hud hud-gps-error">{gpsError}</div>}
      {leyenda && usados.size > 0 && (
        <div className="hud hud-abajo-izq">
          {(Object.keys(ESTADOS) as EstadoPotrero[])
            .filter((k) => usados.has(k))
            .map((k) => (
              <span key={k} className="leyenda-item">
                <span
                  className="cuadro"
                  style={{
                    background: ESTADOS[k].color,
                    border: k === 'fuera_de_plan' ? '1px dashed var(--muted)' : undefined,
                  }}
                />
                {ESTADOS[k].nombre}
              </span>
            ))}
        </div>
      )}
    </section>
  )
}

function escapar(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/**
 * MP-01 — Si la etiqueta completa no entra en el potrero con el zoom actual, se muestra solo el
 * nombre; si tampoco entra el nombre (potreros muy chicos vistos de lejos), se oculta hasta acercarse
 * o tocar el potrero.
 */
function ajustarEtiquetas(m: L.Map, lista: { poli: L.Polygon; marca: L.Marker }[]) {
  for (const { poli, marca } of lista) {
    const el = marca.getElement()
    if (!el) continue
    const b = poli.getBounds()
    const a = m.latLngToContainerPoint(b.getNorthWest())
    const z = m.latLngToContainerPoint(b.getSouthEast())
    const ancho = Math.abs(z.x - a.x)
    const alto = Math.abs(z.y - a.y)
    const elegido = el.querySelector('.marcador-rodeo') !== null
    el.classList.toggle('solo-nombre', ancho < 110 || alto < 56)
    el.classList.toggle('oculta', !elegido && (ancho < 48 || alto < 22))
  }
}

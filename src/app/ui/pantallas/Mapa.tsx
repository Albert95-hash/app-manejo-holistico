// SPEC 3.1 — Mapa de potreros: el campo sobre imagen satelital, con el estado de cada potrero de la
// célula elegida, su ficha al tocarlo, GPS e importación/exportación de los dibujos (KML, KMZ, GeoJSON).
import { useEffect, useMemo, useState } from 'react'
import type { LecturaGeo } from '../../../datos/geo'
import { superficiePotrero } from '../../../motor/comunes'
import { instanteCorto, num, numFijo } from '../../formato'
import { resumenHoy } from '../../servicios/hoy'
import {
  exportarGeoJSON,
  exportarKML,
  importarPotreros,
  leerArchivoGeo,
  proponerImportacion,
  TESELAS_POR_DEFECTO,
  urlTeselas,
  type FilaImportacion,
} from '../../servicios/mapa'
import { MapaCampo, type PotreroEnMapa } from '../componentes/MapaCampo'
import { MapaEsquema } from '../componentes/MapaEsquema'
import { PuntoColor } from '../componentes/SelectorCelula'
import { ESTADOS } from '../estados'
import { useHolos } from '../estado'
import { Dialogo } from './Campos'

export function MapaPantalla() {
  const { db, ctx, campos, celulaId, instante } = useHolos()
  const r = useMemo(() => (ctx ? resumenHoy(ctx, instante) : null), [ctx, instante])
  const [sel, setSel] = useState<string | null>(null)
  const [teselas, setTeselas] = useState(TESELAS_POR_DEFECTO)
  const [lectura, setLectura] = useState<{
    archivo: string
    datos: LecturaGeo
  } | null>(null)
  const [mensaje, setMensaje] = useState<{
    tipo: 'ok' | 'error'
    texto: string
  } | null>(null)

  useEffect(() => {
    void urlTeselas(db).then(setTeselas)
  }, [db])

  const campo = campos.find((c) => c.celulas.some((x) => x.celula.id === celulaId)) ?? campos[0]
  const potreros = campo?.potreros ?? []
  const dibujados = potreros.filter((p) => p.geometria)
  const enMapa: PotreroEnMapa[] = useMemo(
    () =>
      dibujados.map((p) => {
        const e = r?.estados.find((x) => x.potrero_id === p.id)
        return {
          id: p.id,
          nombre: p.nombre,
          geometria: p.geometria!,
          superficie_ha: e?.superficie_ha ?? superficiePotrero(p),
          estado: e?.estado ?? null,
          tp_min: e?.tp_min,
          tp_max: e?.tp_max,
          color_celula: campo?.celulas.find((c) => c.celula.id === p.celula_id)?.celula.color ?? null,
        }
      }),
    [dibujados, r, campo],
  )
  const rodeoEn = r?.actual ? { potrero_id: r.actual.potrero_id, nombre: r.rodeo } : null

  if (!campo) return null

  const abrirArchivo = async (archivo: File) => {
    try {
      const datos = leerArchivoGeo(archivo.name, new Uint8Array(await archivo.arrayBuffer()))
      if (datos.poligonos.length === 0) throw new Error('el archivo no tiene potreros dibujados (polígonos)')
      setLectura({ archivo: archivo.name, datos })
      setMensaje(null)
    } catch (e) {
      setMensaje({ tipo: 'error', texto: (e as Error).message })
    }
  }

  const descargar = async (tipo: 'kml' | 'geojson') => {
    const texto = tipo === 'kml' ? await exportarKML(db, campo.campo.id) : await exportarGeoJSON(db, campo.campo.id)
    const blob = new Blob([texto], {
      type: tipo === 'kml' ? 'application/vnd.google-earth.kml+xml' : 'application/geo+json',
    })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${campo.campo.nombre} - potreros.${tipo}`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const p = sel ? potreros.find((x) => x.id === sel) : null
  const e = sel ? r?.estados.find((x) => x.potrero_id === sel) : null
  const prox = sel ? r?.proximos.find((x) => x.potrero_id === sel) : null
  const celP = p ? campo.celulas.find((c) => c.celula.id === p.celula_id) : null

  // Datos de abajo del mapa: superficie dibujada y declarada, y cuánto hay en cada estado.
  const haDibujo = potreros.reduce((t, x) => t + (x.superficie_calculada_ha ?? 0), 0)
  const haDeclarada = potreros.reduce((t, x) => t + (x.superficie_declarada_ha ?? 0), 0)
  const porEstado = new Map<string, { n: number; ha: number }>()
  for (const x of r?.estados ?? []) {
    const v = porEstado.get(x.estado) ?? { n: 0, ha: 0 }
    porEstado.set(x.estado, { n: v.n + 1, ha: v.ha + x.superficie_ha })
  }
  const descansoMedio = (() => {
    const ds = (r?.estados ?? []).filter((x) => x.dias_descanso != null && x.estado !== 'ocupado').map((x) => x.dias_descanso as number)
    return ds.length ? ds.reduce((t, d) => t + d, 0) / ds.length : null
  })()

  return (
    <div className="pantalla-mapa">
      <div className="mapa-contenedor">
        {dibujados.length > 0 ? (
          <MapaCampo
            potreros={enMapa}
            urlTeselas={teselas}
            seleccionado={sel}
            alTocar={(id) => setSel(id === sel ? null : id)}
            rodeo={rodeoEn}
            alto="max(480px, calc(100vh - 150px))"
            arribaDerecha={<>{dibujados.length}/{potreros.length}<span className="hud-texto-largo"> potreros dibujados</span></>}
          />
        ) : r ? (
          <MapaEsquema
            estados={r.estados}
            rodeo={r.rodeo}
            seleccionado={sel}
            alTocar={(id) => setSel(id === sel ? null : id)}
            alto={560}
            arribaDerecha="Sin dibujos: esquema"
          />
        ) : (
          <section className="mapa panel" style={{ minHeight: 420, display: 'grid', placeItems: 'center' }}>
            <div className="secundario">Todavía no hay potreros dibujados en {campo.campo.nombre}.</div>
          </section>
        )}
        {p && (
          <aside className="panel ficha ficha-flotante">
          <>
            <div>
              <div className="etiqueta">{e ? ESTADOS[e.estado].nombre : celP ? `Otra célula: ${celP.celula.nombre}` : 'Sin célula'}</div>
              <h1>{p.nombre}</h1>
              <div className="secundario">
                {numFijo(superficiePotrero(p))} ha
                {p.superficie_declarada_ha != null &&
                  p.superficie_calculada_ha != null &&
                  ` (declarada; el dibujo da ${numFijo(p.superficie_calculada_ha)} ha)`}
                {p.superficie_declarada_ha == null && p.superficie_calculada_ha != null && ' (del dibujo)'}
              </div>
              {celP && (
                <div className="secundario">
                  <PuntoColor color={celP.celula.color} /> {celP.celula.nombre}
                  {celP.rodeo && ` · rodeo ${celP.rodeo.nombre}`}
                </div>
              )}
            </div>
            {e && (
              <>
                <div className="datos-grid">
                  <div className="dato">
                    <div className="secundario">TP mín – máx</div>
                    <div className="valor">
                      {e.tp_min != null ? `${num(e.tp_min, 1)}–${num(e.tp_max, 1)}` : '—'} <small>d</small>
                    </div>
                  </div>
                  <div className="dato">
                    <div className="secundario">Descanso</div>
                    <div className="valor">
                      {e.dias_descanso != null ? num(e.dias_descanso, 1) : '—'} <small>d</small>
                    </div>
                  </div>
                  <div className="dato">
                    <div className="secundario">TR exigido</div>
                    <div className="valor">
                      {e.tr_vigente ?? '—'} <small>d</small>
                    </div>
                  </div>
                </div>
                <div className="secundario">
                  {prox ? `Próxima entrada: ${instanteCorto(prox.entrada)}` : 'Sin entrada entre los próximos movimientos.'}
                </div>
              </>
            )}
            <button className="boton" onClick={() => setSel(null)}>
              Cerrar ficha
            </button>
          </>
          </aside>
        )}
      </div>

      <section className="panel seccion" aria-label="Datos del mapa">
        <header>
          <h2>{campo.campo.nombre}</h2>
          <span className="secundario">Tocá un potrero para ver su ficha. La mira muestra dónde estás (GPS).</span>
        </header>
        <div className="datos-grid datos-mapa">
          <Dato nombre="Potreros dibujados" valor={`${dibujados.length} de ${potreros.length}`} />
          <Dato nombre="Superficie del dibujo" valor={numFijo(haDibujo)} unidad="ha" />
          <Dato nombre="Superficie declarada" valor={haDeclarada > 0 ? numFijo(haDeclarada) : '—'} unidad="ha" />
          {r && <Dato nombre="Carga de la célula" valor={num(r.resumen.carga)} unidad="EV/ha" />}
          {r && <Dato nombre="Descanso promedio" valor={descansoMedio != null ? num(descansoMedio, 1) : '—'} unidad="d" />}
          {r?.actual && <Dato nombre="Rodeo en" valor={r.actual.nombre} />}
        </div>
        {r && (
          <div className="fila estados-mapa">
            {(Object.keys(ESTADOS) as (keyof typeof ESTADOS)[])
              .filter((k) => porEstado.has(k))
              .map((k) => {
                const v = porEstado.get(k)!
                return (
                  <span key={k} className="leyenda-item">
                    <span className="cuadro" style={{ background: ESTADOS[k].color }} />
                    {ESTADOS[k].nombre}: {v.n} ({numFijo(v.ha)} ha)
                  </span>
                )
              })}
          </div>
        )}
      </section>

      <details className="panel desplegable" open={dibujados.length === 0}>
        <summary>Importar o exportar los dibujos (Google Earth)</summary>
        <div className="seccion">
          <label className="boton boton-principal">
            Importar de Google Earth (KML/KMZ)…
            <input
              type="file"
              accept=".kml,.kmz,.geojson,.json,application/vnd.google-earth.kml+xml,application/vnd.google-earth.kmz"
              hidden
              onChange={(ev) => {
                const f = ev.target.files?.[0]
                ev.target.value = ''
                if (f) void abrirArchivo(f)
              }}
            />
          </label>
          <div className="secundario">
            En Google Earth: clic derecho sobre la carpeta de los potreros → "Guardar lugar como…" (KML o KMZ). También acepta GeoJSON.
          </div>
          {dibujados.length > 0 && (
            <div className="acciones">
              <button className="boton" onClick={() => descargar('kml')}>
                Exportar KML
              </button>
              <button className="boton" onClick={() => descargar('geojson')}>
                Exportar GeoJSON
              </button>
            </div>
          )}
        </div>
      </details>
      {mensaje && <div className={mensaje.tipo === 'ok' ? 'aviso-ok' : 'error'}>{mensaje.texto}</div>}

      {lectura && (
        <Importar
          archivo={lectura.archivo}
          lectura={lectura.datos}
          campoId={campo.campo.id}
          cerrar={(texto) => {
            setLectura(null)
            if (texto) setMensaje({ tipo: 'ok', texto })
          }}
        />
      )}
    </div>
  )
}

function Dato({ nombre, valor, unidad }: { nombre: string; valor: string; unidad?: string }) {
  return (
    <div className="dato">
      <div className="secundario">{nombre}</div>
      <div className="valor">
        {valor} {unidad && <small>{unidad}</small>}
      </div>
    </div>
  )
}

function Importar({
  archivo,
  lectura,
  campoId,
  cerrar,
}: {
  archivo: string
  lectura: LecturaGeo
  campoId: string
  cerrar: (mensaje?: string) => void
}) {
  const { db, campos, celulaId, recargar } = useHolos()
  const campo = campos.find((c) => c.campo.id === campoId)!
  const [filas, setFilas] = useState<FilaImportacion[]>(() => proponerImportacion(lectura, campo.potreros))
  const [celula, setCelula] = useState<string>(
    campo.celulas.some((c) => c.celula.id === celulaId) ? (celulaId as string) : (campo.celulas[0]?.celula.id ?? ''),
  )
  const [usarDibujo, setUsarDibujo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cambiar = (i: number, c: Partial<FilaImportacion>) => setFilas(filas.map((f, j) => (j === i ? { ...f, ...c } : f)))
  const nuevos = filas.filter((f) => !f.omitir && !f.destino_id).length
  const vinculados = filas.filter((f) => !f.omitir && f.destino_id).length

  const importar = async () => {
    try {
      const r = await importarPotreros(db, campoId, celula || null, filas, {
        usar_superficie_dibujo: usarDibujo,
      })
      await recargar()
      cerrar(`Importados: ${r.actualizados} dibujos en potreros que ya estaban y ${r.nuevos} potreros nuevos.`)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Dialogo titulo={`Importar ${archivo}`} cerrar={() => cerrar()}>
      <div className="secundario">
        Para cada dibujo, elegí a qué potrero de {campo.campo.nombre} corresponde (la app propone según el nombre y la superficie) o dejalo como
        potrero nuevo.
      </div>
      {lectura.descartados.length > 0 && <div className="alerta">No se usan: {lectura.descartados.join(', ')}.</div>}
      <div className="lista-movimientos">
        {filas.map((f, i) => {
          const destino = campo.potreros.find((p) => p.id === f.destino_id)
          return (
            <div key={i} className="item item-importar" data-omitir={f.omitir}>
              <div>
                <strong>{f.nombre}</strong>
                <div className="secundario">
                  dibujo: {numFijo(f.superficie_dibujo_ha)} ha
                  {destino && ` · cargado: ${numFijo(superficiePotrero(destino))} ha`}
                </div>
              </div>
              <select
                aria-label={`Destino de ${f.nombre}`}
                value={f.omitir ? 'omitir' : (f.destino_id ?? '')}
                onChange={(ev) =>
                  cambiar(i, ev.target.value === 'omitir' ? { omitir: true } : { omitir: false, destino_id: ev.target.value || null })
                }
              >
                <option value="">Potrero nuevo "{f.nombre}"</option>
                {campo.potreros.map((p) => (
                  <option key={p.id} value={p.id}>
                    → {p.nombre} ({numFijo(superficiePotrero(p))} ha)
                    {p.geometria ? ' · ya dibujado' : ''}
                  </option>
                ))}
                <option value="omitir">No importar</option>
              </select>
            </div>
          )
        })}
      </div>
      {nuevos > 0 && (
        <label className="campo">
          Célula de los {nuevos} potreros nuevos
          <select value={celula} onChange={(e) => setCelula(e.target.value)}>
            <option value="">Sin célula</option>
            {campo.celulas.map((c) => (
              <option key={c.celula.id} value={c.celula.id}>
                {c.celula.nombre}
                {c.rodeo ? ` (${c.rodeo.nombre})` : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      {vinculados > 0 && (
        <label className="check-texto">
          <input type="checkbox" checked={usarDibujo} onChange={(e) => setUsarDibujo(e.target.checked)} />
          Usar la superficie del dibujo en lugar de la cargada a mano
        </label>
      )}
      {vinculados > 0 && (
        <div className="secundario">
          Los planes guardan la superficie que tenía cada potrero al incluirlo; si cambia, la pantalla Plan te avisa y te deja usar la nueva.
        </div>
      )}
      {error && <div className="error">{error}</div>}
      <button className="boton boton-principal" onClick={importar}>
        Importar {vinculados > 0 ? `${vinculados} dibujos` : ''}
        {vinculados > 0 && nuevos > 0 ? ' y ' : ''}
        {nuevos > 0 ? `${nuevos} potreros nuevos` : ''}
      </button>
    </Dialogo>
  )
}

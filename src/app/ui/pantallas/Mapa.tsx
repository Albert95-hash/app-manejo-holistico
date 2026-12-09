// SPEC 3.1 — Mapa de potreros. Hasta que esté el mapa satelital (MapLibre, teselas sin conexión),
// se muestra el esquema del campo con los estados y la ficha de cada potrero.
import { useMemo, useState } from 'react'
import { instanteCorto, num, numFijo } from '../../formato'
import { resumenHoy } from '../../servicios/hoy'
import { MapaEsquema } from '../componentes/MapaEsquema'
import { ESTADOS } from '../estados'
import { useHolos } from '../estado'

export function MapaPantalla() {
  const { ctx, instante } = useHolos()
  const r = useMemo(() => (ctx ? resumenHoy(ctx, instante) : null), [ctx, instante])
  const [sel, setSel] = useState<string | null>(null)
  if (!r) return null
  const e = sel ? r.estados.find((x) => x.potrero_id === sel) : null
  const prox = sel ? r.proximos.find((p) => p.potrero_id === sel) : null
  return (
    <div className="hoy-principal">
      <MapaEsquema estados={r.estados} rodeo={r.rodeo} seleccionado={sel} alTocar={(id) => setSel(id === sel ? null : id)} alto={640} arribaDerecha="Tocá un potrero" />
      <aside className="panel ficha">
        {e ? (
          <>
            <div>
              <div className="etiqueta">{ESTADOS[e.estado].nombre}</div>
              <h1>{e.nombre}</h1>
              <div className="secundario">{numFijo(e.superficie_ha)} ha</div>
            </div>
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
            <div className="secundario">{prox ? `Próxima entrada: ${instanteCorto(prox.entrada)}` : 'Sin entrada entre los próximos movimientos.'}</div>
          </>
        ) : (
          <>
            <h2>Mapa</h2>
            <div className="secundario">
              Esta es una vista provisoria: cada recuadro es un potrero, con tamaño según su superficie y color según su estado. El mapa satelital
              con el dibujo de los potreros, el GPS y las flechas de rotación es la próxima etapa.
            </div>
          </>
        )}
      </aside>
    </div>
  )
}

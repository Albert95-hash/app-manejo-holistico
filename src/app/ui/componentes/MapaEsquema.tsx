// Vista esquemática del campo mientras no esté el mapa real (MapLibre): un recuadro por potrero,
// con el tamaño según su superficie y el color de su estado (RG-06). Etiqueta según MP-01.
import type { ReactNode } from 'react'
import { num, numFijo } from '../../formato'
import type { EstadoEnMapa } from '../../servicios/hoy'
import { ESTADOS } from '../estados'

interface Props {
  estados: EstadoEnMapa[]
  rodeo?: string
  /** Reemplaza el rótulo "Esquema del campo". */
  arribaIzquierda?: ReactNode
  arribaDerecha?: ReactNode
  seleccionado?: string | null
  alTocar?: (potreroId: string) => void
  /** Altura mínima. */
  alto?: number
}

export function MapaEsquema({ estados, rodeo, arribaIzquierda, arribaDerecha, seleccionado, alTocar, alto }: Props) {
  const max = Math.max(...estados.map((e) => e.superficie_ha), 1)
  const usados = new Set(estados.map((e) => e.estado))
  return (
    <section className="mapa" aria-label="Esquema del campo" style={alto ? { minHeight: alto } : undefined}>
      {arribaIzquierda ? (
        <div className="hud-arriba-izq">{arribaIzquierda}</div>
      ) : (
        <div className="hud hud-arriba-izq">
          <span className="punto" style={{ background: 'var(--e-pendiente)' }} />
          Esquema del campo
        </div>
      )}
      {arribaDerecha && <div className="hud hud-arriba-der">{arribaDerecha}</div>}
      <div className="mapa-potreros">
        {estados.map((e) => {
          // Lado proporcional a la raíz de la superficie: el área del recuadro sigue a la del potrero.
          const lado = 84 + 150 * Math.sqrt(e.superficie_ha / max)
          return (
            <button
              key={e.potrero_id}
              className="potrero"
              data-estado={e.estado}
              data-seleccionado={seleccionado === e.potrero_id}
              style={{ ['--color-estado' as string]: ESTADOS[e.estado].color, width: lado, height: lado * 0.72 }}
              onClick={() => alTocar?.(e.potrero_id)}
              aria-label={`${e.nombre}, ${ESTADOS[e.estado].nombre}`}
            >
              {e.estado === 'ocupado' && rodeo && <span className="marcador-rodeo">{rodeo}</span>}
              <span>{e.nombre}</span>
              <span className="sup">{numFijo(e.superficie_ha)} ha</span>
              {e.tp_min != null && e.tp_max != null && (
                <span className="sup">
                  {num(e.tp_min, 1)}–{num(e.tp_max, 1)} d
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div className="hud hud-abajo-izq">
        {(Object.keys(ESTADOS) as (keyof typeof ESTADOS)[])
          .filter((k) => usados.has(k) || ['ocupado', 'en_recuperacion', 'recuperado', 'pendiente'].includes(k))
          .map((k) => (
            <span key={k} className="leyenda-item">
              <span
                className="cuadro"
                style={{ background: ESTADOS[k].color, border: k === 'fuera_de_plan' ? '1px dashed var(--muted)' : undefined }}
              />
              {ESTADOS[k].nombre}
            </span>
          ))}
      </div>
    </section>
  )
}

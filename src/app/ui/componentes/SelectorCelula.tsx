// Selector de campo y célula (decisión v1.2, SPEC 11): en la barra superior muestra "Campo · Célula";
// al tocarlo lista todos los campos con sus células. Elegir una célula muestra su rodeo, su circuito
// de potreros y su plan en todas las pantallas.
import { useState } from 'react'
import { useHolos } from '../estado'
import { Cerrar } from '../iconos'

const ESTADO_PLAN: Record<string, string> = { activo: 'plan activo', borrador: 'plan en borrador', finalizado: 'plan finalizado' }

export function PuntoColor({ color }: { color: string }) {
  return <span className="punto-celula" style={{ background: color }} aria-hidden />
}

export function SelectorCelula({ administrar }: { administrar: () => void }) {
  const { campos, celulaId, elegir } = useHolos()
  const [abierto, setAbierto] = useState(false)
  const actual = campos.flatMap((c) => c.celulas.map((cel) => ({ campo: c.campo, ...cel }))).find((x) => x.celula.id === celulaId)
  if (campos.length === 0) return null

  return (
    <>
      <button className="boton selector-celula" onClick={() => setAbierto(true)} aria-label="Cambiar de campo o célula">
        {actual && <PuntoColor color={actual.celula.color} />}
        <span className="selector-texto">
          {actual ? (
            <>
              <span className="selector-campo">{actual.campo.nombre} · </span>
              {actual.celula.nombre}
            </>
          ) : (
            'Elegir célula'
          )}
        </span>
        <span aria-hidden>▾</span>
      </button>
      {abierto && (
        <div className="fondo-dialogo" role="dialog" aria-modal="true" aria-label="Elegir campo y célula" onClick={(e) => e.target === e.currentTarget && setAbierto(false)}>
          <div className="dialogo">
            <div className="entre">
              <h2>Campo y célula</h2>
              <button className="boton boton-icono" aria-label="Cerrar" onClick={() => setAbierto(false)}>
                <Cerrar />
              </button>
            </div>
            {campos.map((c) => (
              <div key={c.campo.id} className="seccion">
                <div className="etiqueta">{c.campo.nombre}</div>
                {c.celulas.length === 0 && <div className="secundario">Sin células todavía.</div>}
                <div className="opciones-celula">
                  {c.celulas.map((cel) => (
                    <button
                      key={cel.celula.id}
                      aria-pressed={cel.celula.id === celulaId}
                      onClick={async () => {
                        await elegir(cel.celula.id)
                        setAbierto(false)
                      }}
                    >
                      <span>
                        <PuntoColor color={cel.celula.color} /> <strong>{cel.celula.nombre}</strong>
                        {cel.rodeo && <> · rodeo {cel.rodeo.nombre}</>}
                      </span>
                      <small>
                        {cel.potreros} potreros · {cel.plan ? ESTADO_PLAN[cel.plan.estado] : 'sin plan'}
                      </small>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <button
              className="boton"
              onClick={() => {
                setAbierto(false)
                administrar()
              }}
            >
              Administrar campos, células y potreros
            </button>
          </div>
        </div>
      )}
    </>
  )
}

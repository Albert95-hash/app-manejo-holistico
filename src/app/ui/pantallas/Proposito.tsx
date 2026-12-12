// Contexto holístico del campo (v1.3): lo que manejamos, declaración de propósito, calidad de vida y
// base de recursos futura, con preguntas disparadoras y un contador de palabras para el propósito.
import { useEffect, useState } from 'react'
import type { ContextoHolistico } from '../../../motor/tipos'
import { fechaLarga } from '../../formato'
import {
  contarPalabras,
  guardarContextoHolistico,
  leerContextoHolistico,
  ORDEN_PARTES,
  PARTES,
  TOPE_PALABRAS_POR_DEFECTO,
  type ParteContexto,
} from '../../servicios/contextoHolistico'
import { useHolos } from '../estado'

type Textos = Record<ParteContexto, string>
const VACIO: Textos = { todo_bajo_manejo: '', proposito: '', calidad_de_vida: '', base_futura: '' }

export function Proposito() {
  const { db, campos, celulaId, instante } = useHolos()
  const campo = campos.find((c) => c.celulas.some((x) => x.celula.id === celulaId)) ?? campos[0]
  const [guardado, setGuardado] = useState<ContextoHolistico | null>(null)
  const [textos, setTextos] = useState<Textos>(VACIO)
  const [tope, setTope] = useState(String(TOPE_PALABRAS_POR_DEFECTO))
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

  const campoId = campo?.campo.id
  useEffect(() => {
    if (!campoId) return
    void leerContextoHolistico(db, campoId).then((c) => {
      setGuardado(c)
      setTextos(c ? { todo_bajo_manejo: c.todo_bajo_manejo, proposito: c.proposito, calidad_de_vida: c.calidad_de_vida, base_futura: c.base_futura } : VACIO)
      setTope(String(c?.tope_palabras_proposito ?? TOPE_PALABRAS_POR_DEFECTO))
    })
  }, [db, campoId])

  if (!campo) return null
  const topeGuardado = guardado?.tope_palabras_proposito ?? TOPE_PALABRAS_POR_DEFECTO
  const sucio = ORDEN_PARTES.some((k) => textos[k] !== (guardado?.[k] ?? '')) || tope !== String(topeGuardado)
  const topeNum = Number(tope)
  const palabras = contarPalabras(textos.proposito)

  const guardar = async (extra: { revisado_el?: string } = {}) => {
    try {
      const c = await guardarContextoHolistico(db, campo.campo.id, { ...textos, tope_palabras_proposito: topeNum, ...extra })
      setGuardado(c)
      setMensaje({ tipo: 'ok', texto: extra.revisado_el ? 'Guardado y marcado como revisado hoy.' : 'Guardado.' })
    } catch (e) {
      setMensaje({ tipo: 'error', texto: (e as Error).message })
    }
  }

  return (
    <div className="pantalla-proposito">
      <section className="panel seccion">
        <header>
          <h1>Contexto holístico · {campo.campo.nombre}</h1>
          <span className="secundario">{guardado?.revisado_el ? `Última revisión: ${fechaLarga(guardado.revisado_el)}` : 'Todavía sin revisar'}</span>
        </header>
        <p className="secundario" style={{ margin: 0 }}>
          Es la brújula del campo: para qué existe, cómo quieren vivir quienes deciden y cómo tiene que quedar la tierra dentro de muchos años. Se escribe
          entre todos los que deciden, se relee seguido y contra él se prueban las decisiones (por ejemplo: ¿este plan de pastoreo nos acerca o nos aleja
          de lo que escribimos acá?). Las preguntas de cada parte son para arrancar: no hay que contestarlas todas.
        </p>
      </section>

      {ORDEN_PARTES.map((k) => (
        <Parte key={k} parte={k} texto={textos[k]} cambiar={(t) => setTextos({ ...textos, [k]: t })} destacada={k === 'proposito'}>
          {k === 'proposito' && (
            <div className="contador-palabras" data-pasado={Number.isFinite(topeNum) && palabras > topeNum}>
              <span>
                {palabras} {palabras === 1 ? 'palabra' : 'palabras'} de {Number.isFinite(topeNum) ? topeNum : '—'}
                {Number.isFinite(topeNum) && palabras > topeNum && ' · conviene acortarla'}
              </span>
              <label className="tope">
                Tope
                <input value={tope} onChange={(e) => setTope(e.target.value.replace(/\D/g, ''))} inputMode="numeric" aria-label="Tope de palabras" />
              </label>
            </div>
          )}
        </Parte>
      ))}

      <div className="panel guardar-contexto">
        {mensaje && <span className={mensaje.tipo === 'ok' ? 'aviso-ok' : 'error'}>{mensaje.texto}</span>}
        {sucio && <span className="secundario">Hay cambios sin guardar.</span>}
        <button className="boton" onClick={() => guardar({ revisado_el: instante.fecha })}>
          Lo revisamos hoy
        </button>
        <button className="boton boton-principal" disabled={!sucio} onClick={() => guardar()}>
          Guardar
        </button>
      </div>
    </div>
  )
}

function Parte({
  parte,
  texto,
  cambiar,
  destacada,
  children,
}: {
  parte: ParteContexto
  texto: string
  cambiar: (t: string) => void
  destacada: boolean
  children?: React.ReactNode
}) {
  const info = PARTES[parte]
  const [i, setI] = useState(0)
  const [todas, setTodas] = useState(false)
  return (
    <section className="panel seccion parte-contexto" data-destacada={destacada}>
      <div>
        <h2>{info.titulo}</h2>
        <div className="secundario">{info.ayuda}</div>
      </div>
      <div className="pregunta-disparadora">
        <div className="etiqueta">Pregunta para pensar</div>
        <div className="pregunta">{info.preguntas[i]}</div>
        <div className="acciones">
          <button className="boton" onClick={() => setI((i + 1) % info.preguntas.length)}>
            Otra pregunta
          </button>
          <button className="boton" aria-expanded={todas} onClick={() => setTodas(!todas)}>
            {todas ? 'Ocultar la lista' : `Ver las ${info.preguntas.length}`}
          </button>
        </div>
        {todas && (
          <div className="lista-preguntas">
            {info.preguntas.map((q, j) => (
              <button key={j} aria-pressed={j === i} onClick={() => setI(j)}>
                {q}
              </button>
            ))}
          </div>
        )}
      </div>
      <textarea value={texto} onChange={(e) => cambiar(e.target.value)} rows={destacada ? 3 : 5} placeholder={`Ej.: ${info.ejemplo}`} aria-label={info.titulo} />
      {children}
    </section>
  )
}

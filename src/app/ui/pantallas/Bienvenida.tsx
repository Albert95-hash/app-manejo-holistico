// Primera apertura: sin campos. Se crea el campo propio (campo + primera célula con su rodeo) o se
// carga el campo de ejemplo para probar.
import { useState } from 'react'
import { crearCampo, crearCelula } from '../../servicios/campos'
import { cargarCampoEjemplo } from '../../servicios/ejemplo'
import { useHolos } from '../estado'
import { Logo } from '../iconos'

export function Bienvenida({ irAAjustes, irACampos }: { irAAjustes: () => void; irACampos: () => void }) {
  const { db, instante, elegir } = useHolos()
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [campo, setCampo] = useState('')
  const [rodeo, setRodeo] = useState('')

  const ejecutar = async (accion: () => Promise<void>) => {
    setCargando(true)
    try {
      await accion()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setCargando(false)
    }
  }

  return (
    <section className="panel seccion" style={{ maxWidth: 720, margin: '24px auto', padding: 28 }}>
      <Logo tam={48} />
      <h1 style={{ fontSize: 30 }}>Bienvenido a HOLOS</h1>
      <p>Todavía no hay un campo cargado en este dispositivo.</p>

      <form
        className="seccion"
        onSubmit={(e) => {
          e.preventDefault()
          void ejecutar(async () => {
            const c = await crearCampo(db, campo)
            const cel = await crearCelula(db, c.id, { nombre: 'Célula 1', rodeo: rodeo })
            await elegir(cel.id)
            irACampos()
          })
        }}
      >
        <div className="etiqueta">Empezar con mi campo</div>
        <div className="formulario">
          <label className="campo">
            Nombre del campo
            <input value={campo} onChange={(e) => setCampo(e.target.value)} placeholder="Ej.: La Esperanza" />
          </label>
          <label className="campo">
            Nombre del rodeo
            <input value={rodeo} onChange={(e) => setRodeo(e.target.value)} placeholder="Ej.: Madres con cría" />
          </label>
        </div>
        <div className="secundario">Después agregás los potreros con su superficie, más células si tenés otro rodeo, y armás el plan.</div>
        <button className="boton boton-principal boton-grande" type="submit" disabled={cargando}>
          Crear mi campo
        </button>
      </form>

      <div className="etiqueta">O probar con datos de ejemplo</div>
      <p className="secundario">
        El campo de ejemplo trae 12 potreros, el rodeo R1 y el plan abierto de los casos de prueba del SPEC (del 01/11/2026 al 29/04/2027). Se puede
        borrar después desde Campos.
      </p>
      <button className="boton" disabled={cargando} onClick={() => ejecutar(async () => elegir(await cargarCampoEjemplo(db, instante)))}>
        Cargar el campo de ejemplo
      </button>
      <button className="boton" onClick={irAAjustes}>
        Importar una copia de seguridad (Ajustes)
      </button>
      {error && <div className="error">{error}</div>}
    </section>
  )
}

// Primera apertura: sin campo cargado.
import { useState } from 'react'
import { cargarCampoEjemplo } from '../../servicios/ejemplo'
import { useHolos } from '../estado'
import { Logo } from '../iconos'

export function Bienvenida({ irAAjustes }: { irAAjustes: () => void }) {
  const { db, instante, recargar } = useHolos()
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const cargar = async () => {
    setCargando(true)
    try {
      await cargarCampoEjemplo(db, instante)
      await recargar()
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
      <p className="secundario">
        Para probar la app, cargá el campo de ejemplo: los 12 potreros, el rodeo R1 y el plan abierto de los casos de prueba del SPEC (del
        01/11/2026 al 29/04/2027). Si hoy cae dentro del plan, se registran los movimientos como si se hubiera seguido el calendario hasta hoy.
      </p>
      <button className="boton boton-principal boton-grande" disabled={cargando} onClick={cargar}>
        Cargar el campo de ejemplo
      </button>
      <p className="secundario">La carga de un campo propio (potreros dibujados en el mapa) viene con la pantalla Mapa. Si tenés una copia de seguridad, importala desde Ajustes.</p>
      <button className="boton" onClick={irAAjustes}>
        Ir a Ajustes
      </button>
      {error && <div className="error">{error}</div>}
    </section>
  )
}

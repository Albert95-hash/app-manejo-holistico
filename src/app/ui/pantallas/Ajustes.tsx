// Ajustes (SPEC 3: se abre desde Hoy). Copia de seguridad (SPEC 8.2), almacenamiento (8.1),
// tema y datos de ejemplo.
import { useEffect, useState } from 'react'
import { estadoAlmacenamiento, pedirAlmacenamientoPersistente, type EstadoAlmacenamiento } from '../../../datos/almacenamiento'
import { exportarCopia, importarCopia, leerCopia, nombreArchivoCopia, resumenCopia } from '../../../datos/copiaSeguridad'
import { fechaLarga, num } from '../../formato'
import { borrarTodo, cargarCampoEjemplo, hayCampoEjemplo } from '../../servicios/ejemplo'
import { cargarDatosIniciales } from '../../../datos/datosIniciales'
import { useHolos } from '../estado'

export function Ajustes({ volver, irATabla }: { volver: () => void; irATabla: () => void }) {
  const { db, instante, recargar, tema, cambiarTema, elegir } = useHolos()
  const [almac, setAlmac] = useState<EstadoAlmacenamiento | null>(null)
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const [campo, setCampo] = useState(false)

  const actualizarEstado = async () => {
    setAlmac(await estadoAlmacenamiento())
    setCampo(await hayCampoEjemplo(db))
  }
  useEffect(() => {
    void actualizarEstado()
  }, [])

  const exportar = async () => {
    const texto = await exportarCopia(db)
    const blob = new Blob([texto], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = nombreArchivoCopia(new Date().toISOString())
    a.click()
    URL.revokeObjectURL(a.href)
    setMensaje({ tipo: 'ok', texto: 'Copia descargada. Guardala en Drive o mandala por WhatsApp para pasarla a otro dispositivo.' })
  }

  const importar = async (archivo: File) => {
    try {
      const copia = leerCopia(await archivo.text())
      const r = resumenCopia(copia)
      const detalle = `${r.potreros} potreros, ${r.planes} planes y ${r.movimientos} movimientos`
      if (!confirm(`La copia es del ${fechaLarga(copia.exportada_en.slice(0, 10))} y tiene ${detalle}. Reemplaza TODOS los datos de este dispositivo. ¿Seguir?`)) return
      await importarCopia(db, copia)
      await recargar()
      await actualizarEstado()
      setMensaje({ tipo: 'ok', texto: `Copia importada: ${detalle}.` })
    } catch (e) {
      setMensaje({ tipo: 'error', texto: (e as Error).message })
    }
  }

  const ejemplo = async () => {
    try {
      const celulaId = await cargarCampoEjemplo(db, instante)
      await elegir(celulaId)
      await actualizarEstado()
      setMensaje({ tipo: 'ok', texto: 'Campo de ejemplo cargado junto a tus campos. Cambiá de campo con el selector de arriba.' })
    } catch (e) {
      setMensaje({ tipo: 'error', texto: (e as Error).message })
    }
  }

  const borrar = async () => {
    if (!confirm('¿Borrar TODOS los datos de este dispositivo? No se puede deshacer. Conviene exportar una copia antes.')) return
    if (!confirm('Confirmá de nuevo: se borran potreros, planes y movimientos.')) return
    await borrarTodo(db)
    await cargarDatosIniciales(db)
    await recargar()
    await actualizarEstado()
    setMensaje({ tipo: 'ok', texto: 'Datos borrados.' })
  }

  return (
    <div className="fila">
      <section className="panel seccion" style={{ flex: '1 1 100%' }}>
        <header>
          <h2>Ajustes</h2>
          <button className="boton" onClick={volver}>
            Volver a Hoy
          </button>
        </header>
        {mensaje && <div className={mensaje.tipo === 'ok' ? 'aviso-ok' : 'error'}>{mensaje.texto}</div>}
      </section>

      <section className="panel seccion" style={{ flex: '1 1 340px' }}>
        <h2>Copia de seguridad</h2>
        <div className="secundario">
          Cada dispositivo guarda sus propios datos. Para pasarlos de la tablet al teléfono: exportá la copia en uno e importala en el otro (los
          datos del segundo se reemplazan).
        </div>
        <button className="boton boton-principal" onClick={exportar}>
          Exportar copia (JSON)
        </button>
        <label className="boton">
          Importar copia…
          <input type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])} />
        </label>
      </section>

      <section className="panel seccion" style={{ flex: '1 1 340px' }}>
        <h2>Tabla de equivalencias EV</h2>
        <div className="secundario">Una sola tabla para todos los campos: de acá sale el EV de cada categoría al cargar el rodeo.</div>
        <button className="boton" onClick={irATabla}>
          Ver y editar la tabla
        </button>
      </section>

      <section className="panel seccion" style={{ flex: '1 1 340px' }}>
        <h2>Pantalla</h2>
        <div className="segmentado" role="group" aria-label="Tema">
          <button aria-pressed={tema === 'dia'} onClick={() => cambiarTema('dia')}>
            Modo día
          </button>
          <button aria-pressed={tema === 'noche'} onClick={() => cambiarTema('noche')}>
            Modo noche
          </button>
        </div>
        <div className="secundario">Modo día: para usar al sol en el campo. Modo noche: para planificar de noche.</div>
      </section>

      <section className="panel seccion" style={{ flex: '1 1 340px' }}>
        <h2>Almacenamiento</h2>
        <div>
          {almac?.persistente
            ? 'Protegido: el navegador no va a borrar los datos.'
            : 'Sin protección: si el teléfono se queda sin espacio, Chrome podría borrar los datos. Instalá la app en la pantalla de inicio y tocá "Pedir protección".'}
        </div>
        {almac?.usado != null && <div className="secundario">Usado: {num(almac.usado / 1e6, 1)} MB</div>}
        {!almac?.persistente && (
          <button className="boton" onClick={async () => (await pedirAlmacenamientoPersistente(), actualizarEstado())}>
            Pedir protección
          </button>
        )}
      </section>

      <section className="panel seccion" style={{ flex: '1 1 340px' }}>
        <h2>Datos de prueba</h2>
        <button className="boton" disabled={campo} onClick={ejemplo}>
          Cargar el campo de ejemplo
        </button>
        <button className="boton boton-peligro" onClick={borrar}>
          Borrar todos los datos
        </button>
      </section>
    </div>
  )
}

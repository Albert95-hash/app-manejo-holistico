// Tabla de equivalencias EV (SPEC 5.2, CM-04): única para toda la app (decisión v1.2). Se edita
// fila por fila, se importa de un CSV con las mismas columnas o se exporta para Excel.
import { useEffect, useState } from 'react'
import { vigentes } from '../../../datos/registros'
import type { CategoriaAnimal, EquivalenciaEV, EspecieAnimal } from '../../../motor/tipos'
import { aTexto, leerDecimal, num } from '../../formato'
import {
  borrarEquivalencia,
  crearCategoria,
  ACLARACION_ESTADO,
  estadosConocidos,
  exportarEquivalenciasCSV,
  guardarEquivalencia,
  importarEquivalenciasCSV,
  ordenarTabla,
  renombrarCategoria,
} from '../../servicios/rodeo'
import { useHolos } from '../estado'
import { Dialogo } from './Campos'

const ESPECIES: { id: EspecieAnimal; nombre: string }[] = [
  { id: 'bovino', nombre: 'Bovino' },
  { id: 'ovino', nombre: 'Ovino' },
  { id: 'equino', nombre: 'Equino' },
  { id: 'porcino', nombre: 'Porcino' },
  { id: 'ave', nombre: 'Ave' },
  { id: 'otro', nombre: 'Otro' },
]

type Edicion = { que: 'fila'; fila?: EquivalenciaEV } | { que: 'categoria'; categoria?: CategoriaAnimal }

export function Equivalencias({ volver }: { volver: () => void }) {
  const { db, recargar } = useHolos()
  const [tabla, setTabla] = useState<EquivalenciaEV[]>([])
  const [categorias, setCategorias] = useState<CategoriaAnimal[]>([])
  const [edicion, setEdicion] = useState<Edicion | null>(null)
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

  const leer = async () => {
    const [t, c] = await Promise.all([vigentes(db.equivalencias), vigentes(db.categorias)])
    c.sort((a, b) => a.orden - b.orden)
    setCategorias(c)
    setTabla(ordenarTabla(t, c))
  }
  useEffect(() => {
    void leer()
  }, [])

  const hacer = async (accion: () => Promise<unknown>, ok: string) => {
    try {
      await accion()
      await leer()
      await recargar()
      setMensaje({ tipo: 'ok', texto: ok })
      return true
    } catch (e) {
      setMensaje({ tipo: 'error', texto: (e as Error).message })
      return false
    }
  }

  const exportar = async () => {
    const blob = new Blob([await exportarEquivalenciasCSV(db)], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'holos-equivalencias-ev.csv'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const importar = async (archivo: File) => {
    try {
      const r = await importarEquivalenciasCSV(db, await archivo.text())
      await leer()
      const errores = r.errores.map((e) => `línea ${e.linea}: ${e.mensaje}`).join(' · ')
      setMensaje({
        tipo: r.errores.length ? 'error' : 'ok',
        texto: `Se agregaron ${r.validas.length} filas.` + (errores ? ` No se cargaron: ${errores}` : ''),
      })
    } catch (e) {
      setMensaje({ tipo: 'error', texto: (e as Error).message })
    }
  }

  const nombreCat = (id: string) => categorias.find((c) => c.id === id)?.nombre ?? '—'

  return (
    <div className="plan">
      <section className="panel seccion">
        <header>
          <h2>Tabla de equivalencias EV</h2>
          <button className="boton" onClick={volver}>
            Volver
          </button>
        </header>
        <div className="secundario">
          Una sola tabla para todos los campos. Para cada categoría y estado, un rango de peso (desde, incluido; hasta, sin incluir) y su EV. Al cargar el
          rodeo, la app busca acá el EV de cada categoría (CM-04).
        </div>
        <div className="acciones">
          <button className="boton boton-principal" onClick={() => setEdicion({ que: 'fila' })}>
            Agregar fila
          </button>
          <button className="boton" onClick={() => setEdicion({ que: 'categoria' })}>
            Nueva categoría
          </button>
          <button className="boton" onClick={exportar}>
            Exportar CSV
          </button>
          <label className="boton">
            Importar CSV…
            <input type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])} />
          </label>
        </div>
        <div className="secundario">
          El CSV lleva las columnas categoria; estado_fisiologico; peso_min_kg; peso_max_kg; ev; fuente (como lo guarda Excel en español). Importar agrega filas,
          no borra las que hay.
        </div>
        {mensaje && <div className={mensaje.tipo === 'ok' ? 'aviso-ok' : 'error'}>{mensaje.texto}</div>}
      </section>

      <section className="panel seccion">
        <div className="tabla-caja">
          <table>
            <thead>
              <tr>
                <th className="texto">Categoría</th>
                <th className="texto">Estado</th>
                <th>Peso desde</th>
                <th>hasta (kg)</th>
                <th>EV</th>
                <th className="texto">Fuente</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tabla.map((e) => (
                <tr key={e.id}>
                  <td className="texto">{nombreCat(e.categoria_id)}</td>
                  <td className="texto">{e.estado_fisiologico}</td>
                  <td>{num(e.peso_min_kg, 1)}</td>
                  <td>{num(e.peso_max_kg, 1)}</td>
                  <td>{num(e.ev, 3)}</td>
                  <td className="texto secundario">{e.fuente ?? ''}</td>
                  <td>
                    <button className="boton" onClick={() => setEdicion({ que: 'fila', fila: e })}>
                      Editar
                    </button>
                  </td>
                </tr>
              ))}
              {tabla.length === 0 && (
                <tr>
                  <td className="texto" colSpan={7}>
                    La tabla está vacía.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel seccion">
        <h2>Categorías</h2>
        <div className="acciones">
          {categorias.map((c) => (
            <button key={c.id} className="boton" onClick={() => setEdicion({ que: 'categoria', categoria: c })}>
              {c.nombre} <span className="secundario">· {ESPECIES.find((x) => x.id === c.especie)?.nombre}</span>
            </button>
          ))}
        </div>
      </section>

      {edicion && (
        <Dialogo
          titulo={edicion.que === 'fila' ? (edicion.fila ? 'Editar fila' : 'Nueva fila') : edicion.categoria ? 'Renombrar categoría' : 'Nueva categoría'}
          cerrar={() => setEdicion(null)}
        >
          {edicion.que === 'fila' ? (
            <FormFila
              fila={edicion.fila}
              categorias={categorias}
              estados={estadosConocidos(tabla)}
              guardar={async (d) => {
                if (await hacer(() => guardarEquivalencia(db, d), 'Fila guardada.')) setEdicion(null)
              }}
              borrar={
                edicion.fila
                  ? async () => {
                      const f = edicion.fila!
                      if (confirm('¿Borrar esta fila de la tabla? Los rodeos ya cargados conservan su EV.') && (await hacer(() => borrarEquivalencia(db, f.id), 'Fila borrada.')))
                        setEdicion(null)
                    }
                  : undefined
              }
            />
          ) : (
            <FormCategoria
              categoria={edicion.categoria}
              guardar={async (nombre, especie) => {
                const c = edicion.categoria
                if (await hacer(() => (c ? renombrarCategoria(db, c.id, nombre) : crearCategoria(db, nombre, especie)), c ? 'Categoría renombrada.' : 'Categoría creada.'))
                  setEdicion(null)
              }}
            />
          )}
          {mensaje?.tipo === 'error' && <div className="error">{mensaje.texto}</div>}
        </Dialogo>
      )}
    </div>
  )
}

function FormFila({
  fila,
  categorias,
  estados,
  guardar,
  borrar,
}: {
  fila?: EquivalenciaEV
  categorias: CategoriaAnimal[]
  estados: string[]
  guardar: (d: Parameters<typeof guardarEquivalencia>[1]) => void
  borrar?: () => void
}) {
  const [categoria, setCategoria] = useState(fila?.categoria_id ?? categorias[0]?.id ?? '')
  const [estado, setEstado] = useState(fila?.estado_fisiologico ?? 'mantenimiento')
  const [min, setMin] = useState(aTexto(fila?.peso_min_kg))
  const [max, setMax] = useState(aTexto(fila?.peso_max_kg))
  const [ev, setEv] = useState(aTexto(fila?.ev))
  const [fuente, setFuente] = useState(fila?.fuente ?? '')
  return (
    <form
      className="seccion"
      onSubmit={(e) => {
        e.preventDefault()
        guardar({
          ...(fila ? { id: fila.id } : {}),
          categoria_id: categoria,
          estado_fisiologico: estado,
          peso_min_kg: leerDecimal(min) ?? NaN,
          peso_max_kg: leerDecimal(max) ?? NaN,
          ev: leerDecimal(ev) ?? NaN,
          fuente,
        })
      }}
    >
      <div className="formulario">
        <label className="campo">
          Categoría
          <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Estado fisiológico
          <input list="estados-tabla" value={estado} onChange={(e) => setEstado(e.target.value)} />
          <datalist id="estados-tabla">
            {estados.map((x) => (
              <option key={x} value={x} label={ACLARACION_ESTADO[x] ? `${x} (${ACLARACION_ESTADO[x]})` : x} />
            ))}
          </datalist>
        </label>
        <label className="campo">
          Peso desde (kg, incluido)
          <input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} />
        </label>
        <label className="campo">
          Peso hasta (kg, sin incluir)
          <input inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} />
        </label>
        <label className="campo">
          EV
          <input inputMode="decimal" value={ev} onChange={(e) => setEv(e.target.value)} placeholder="Ej.: 0,8" />
        </label>
        <label className="campo">
          Fuente
          <input value={fuente} onChange={(e) => setFuente(e.target.value)} placeholder="De qué tabla salió" />
        </label>
      </div>
      <div className="acciones">
        <button className="boton boton-principal" type="submit">
          Guardar
        </button>
        {borrar && (
          <button className="boton boton-peligro" type="button" onClick={borrar}>
            Borrar fila
          </button>
        )}
      </div>
    </form>
  )
}

function FormCategoria({ categoria, guardar }: { categoria?: CategoriaAnimal; guardar: (nombre: string, especie: EspecieAnimal) => void }) {
  const [nombre, setNombre] = useState(categoria?.nombre ?? '')
  const [especie, setEspecie] = useState<EspecieAnimal>(categoria?.especie ?? 'bovino')
  return (
    <form
      className="seccion"
      onSubmit={(e) => {
        e.preventDefault()
        guardar(nombre, especie)
      }}
    >
      <div className="formulario">
        <label className="campo">
          Nombre
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Vaquillona" autoFocus />
        </label>
        {!categoria && (
          <label className="campo">
            Especie
            <select value={especie} onChange={(e) => setEspecie(e.target.value as EspecieAnimal)}>
              {ESPECIES.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nombre}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <button className="boton boton-principal" type="submit">
        Guardar
      </button>
    </form>
  )
}

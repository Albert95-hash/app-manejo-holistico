// Estado compartido de la interfaz: la base, el plan cargado, la hora y el tema.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { HolosDB, ID_CONFIGURACION, type Tema } from '../../datos/db'
import { cargarDatosIniciales } from '../../datos/datosIniciales'
import { actualizar } from '../../datos/registros'
import { pedirAlmacenamientoPersistente } from '../../datos/almacenamiento'
import type { Instante } from '../../motor/tipos'
import { instanteDe } from '../formato'
import { leerContexto, type ContextoPlan } from '../servicios/contexto'
import { celulaElegida, elegirCelula, listarCampos, type CampoResumen } from '../servicios/campos'

export const db = new HolosDB()

interface Holos {
  db: HolosDB
  /** Null mientras carga o si la célula elegida no tiene plan. */
  ctx: ContextoPlan | null
  /** Todos los campos con sus células (para el selector). */
  campos: CampoResumen[]
  /** Célula elegida en el selector (null si no hay ninguna). */
  celulaId: string | null
  cargando: boolean
  recargar: () => Promise<void>
  /** Cambia de célula (y de campo) y recarga. */
  elegir: (celulaId: string | null) => Promise<void>
  ahora: Date
  instante: Instante
  tema: Tema
  cambiarTema: (t: Tema) => void
}

const Contexto = createContext<Holos | null>(null)

export function useHolos(): Holos {
  const h = useContext(Contexto)
  if (!h) throw new Error('useHolos fuera de ProveedorHolos')
  return h
}

/** Fecha de prueba: `?hoy=2026-12-09` en la dirección fija el día (útil para probar el ejemplo). */
function relojInicial(): () => Date {
  const p = new URLSearchParams(location.search).get('hoy')
  if (p && /^\d{4}-\d{2}-\d{2}$/.test(p)) {
    const [a, m, d] = p.split('-').map(Number)
    return () => {
      const real = new Date()
      return new Date(a, m - 1, d, real.getHours(), real.getMinutes())
    }
  }
  return () => new Date()
}

export function ProveedorHolos({ children }: { children: ReactNode }) {
  const [reloj] = useState(relojInicial)
  const [ctx, setCtx] = useState<ContextoPlan | null>(null)
  const [campos, setCampos] = useState<CampoResumen[]>([])
  const [celulaId, setCelulaId] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [ahora, setAhora] = useState(reloj)
  const [tema, setTema] = useState<Tema>('dia')

  const recargar = useCallback(async () => {
    const id = await celulaElegida(db)
    const [lista, c] = await Promise.all([listarCampos(db), id ? leerContexto(db, id) : Promise.resolve(null)])
    setCampos(lista)
    setCelulaId(id)
    setCtx(c)
  }, [])

  const elegir = useCallback(
    async (id: string | null) => {
      await elegirCelula(db, id)
      await recargar()
    },
    [recargar],
  )

  useEffect(() => {
    ;(async () => {
      await cargarDatosIniciales(db)
      void pedirAlmacenamientoPersistente()
      const conf = await db.configuracion.get(ID_CONFIGURACION)
      if (conf?.tema) setTema(conf.tema)
      await recargar()
      setCargando(false)
    })()
    const t = setInterval(() => setAhora(reloj()), 30_000)
    return () => clearInterval(t)
  }, [recargar, reloj])

  useEffect(() => {
    document.documentElement.dataset.tema = tema
  }, [tema])

  const cambiarTema = useCallback((t: Tema) => {
    setTema(t)
    void actualizar(db.configuracion, ID_CONFIGURACION, { tema: t })
  }, [])

  return (
    <Contexto.Provider value={{ db, ctx, campos, celulaId, cargando, recargar, elegir, ahora, instante: instanteDe(ahora), tema, cambiarTema }}>
      {children}
    </Contexto.Provider>
  )
}

// Estructura común (DISENO.md 3): barra superior con logo, navegación, chips, modo día/noche y
// fecha; en el teléfono la navegación pasa a una barra inferior.
import { useState, type ReactNode } from 'react'
import { fechaCorta, hora, num } from '../formato'
import { incluidas } from '../servicios/plan'
import { nombreTasa } from './estados'
import { useHolos } from './estado'
import { IcAjustes, IcHoy, IcMapa, IcMonitoreo, IcPlan, IcProposito, IcRegistro, Logo, Luna, Sol } from './iconos'
import { Ajustes } from './pantallas/Ajustes'
import { Bienvenida } from './pantallas/Bienvenida'
import { Campos } from './pantallas/Campos'
import { Equivalencias } from './pantallas/Equivalencias'
import { SinPlan } from './pantallas/SinPlan'
import { SelectorCelula } from './componentes/SelectorCelula'
import { Hoy } from './pantallas/Hoy'
import { MapaPantalla } from './pantallas/Mapa'
import { Monitoreo } from './pantallas/Monitoreo'
import { PlanPantalla } from './pantallas/Plan'
import { Proposito } from './pantallas/Proposito'
import { Registro } from './pantallas/Registro'
import { resumenHoy } from '../servicios/hoy'

export type Pantalla = 'hoy' | 'mapa' | 'plan' | 'registro' | 'monitoreo' | 'proposito' | 'ajustes' | 'campos' | 'equivalencias'

const NAV: { id: Pantalla; nombre: string; icono: () => ReactNode }[] = [
  { id: 'hoy', nombre: 'Hoy', icono: IcHoy },
  { id: 'mapa', nombre: 'Mapa', icono: IcMapa },
  { id: 'plan', nombre: 'Plan', icono: IcPlan },
  { id: 'registro', nombre: 'Registro', icono: IcRegistro },
  { id: 'monitoreo', nombre: 'Monitoreo', icono: IcMonitoreo },
  { id: 'proposito', nombre: 'Propósito', icono: IcProposito },
]

function pantallaInicial(): Pantalla {
  const p = new URLSearchParams(location.search).get('pantalla')
  return (['hoy', 'mapa', 'plan', 'registro', 'monitoreo', 'proposito', 'ajustes', 'campos', 'equivalencias'] as const).find((x) => x === p) ?? 'hoy'
}

export function App() {
  const { ctx, campos, cargando, ahora, instante, tema, cambiarTema } = useHolos()
  const [pantalla, setPantalla] = useState<Pantalla>(pantallaInicial)
  const [volverA, setVolverA] = useState<Pantalla>('ajustes')
  const irATabla = (desde: Pantalla) => {
    setVolverA(desde)
    setPantalla('equivalencias')
  }

  let chipPlan: string | null = null
  if (ctx) {
    try {
      const r = resumenHoy(ctx, instante)
      chipPlan = `Plan ${ctx.plan.tipo}${ctx.plan.estado === 'borrador' ? ' (borrador)' : ''}` + (r.vuelta ? ` · Vuelta ${r.vuelta.numero} ${nombreTasa(r.vuelta.tasa)}` : '')
    } catch {
      chipPlan = `Plan ${ctx.plan.tipo}`
    }
  }
  const sup = ctx ? incluidas(ctx.filas).reduce((s, f) => s + f.pp.superficie_ha, 0) : null
  const clima = ctx?.ultimoClima

  let contenido: ReactNode
  if (cargando) contenido = <div className="panel">Cargando…</div>
  else if (pantalla === 'ajustes') contenido = <Ajustes volver={() => setPantalla('hoy')} irATabla={() => irATabla('ajustes')} />
  else if (pantalla === 'equivalencias') contenido = <Equivalencias volver={() => setPantalla(volverA)} />
  else if (pantalla === 'campos') contenido = <Campos verCelula={() => setPantalla('hoy')} />
  else if (campos.length === 0) contenido = <Bienvenida irAAjustes={() => setPantalla('ajustes')} irACampos={() => setPantalla('campos')} />
  else if (pantalla === 'mapa') contenido = <MapaPantalla />
  else if (pantalla === 'proposito') contenido = <Proposito />
  else if (!ctx) contenido = <SinPlan irACampos={() => setPantalla('campos')} />
  else if (pantalla === 'hoy') contenido = <Hoy key={ctx.plan.id} ir={setPantalla} />
  else if (pantalla === 'plan') contenido = <PlanPantalla key={ctx.plan.id} irATabla={() => irATabla('plan')} />
  else if (pantalla === 'registro') contenido = <Registro />
  else contenido = <Monitoreo />

  const selector = <SelectorCelula administrar={() => setPantalla('campos')} />

  return (
    <div className="app">
      <header className="barra">
        <div className="logo">
          <Logo />
          <span className="logo-texto">HOLOS</span>
        </div>
        {selector}
        <nav className="nav" aria-label="Principal">
          {NAV.map((n) => (
            <button key={n.id} aria-current={pantalla === n.id ? 'page' : undefined} onClick={() => setPantalla(n.id)}>
              {n.nombre}
            </button>
          ))}
        </nav>
        <div className="barra-datos">
          {sup != null && <span className="chip chip-sup">{num(sup)} ha</span>}
          {clima && (
            <span className="chip">
              {fechaCorta(clima.fecha)} · lluvia {num(clima.lluvia_mm ?? 0, 1)} mm
            </span>
          )}
          {chipPlan && <span className="chip chip-ok">{chipPlan}</span>}
          <button
            className="boton"
            onClick={() => cambiarTema(tema === 'dia' ? 'noche' : 'dia')}
            aria-label={tema === 'dia' ? 'Modo día, tocar para pasar a modo noche' : 'Modo noche, tocar para pasar a modo día'}
          >
            {tema === 'dia' ? <Sol /> : <Luna />}
            <span className="texto-tema">{tema === 'dia' ? 'Modo día' : 'Modo noche'}</span>
          </button>
          <button className="boton boton-icono" aria-label="Ajustes" aria-current={pantalla === 'ajustes' ? 'page' : undefined} onClick={() => setPantalla('ajustes')}>
            <IcAjustes />
          </button>
          <span className="fecha-hora">
            {fechaCorta(instante.fecha)} · {hora(ahora)}
          </span>
        </div>
      </header>
      <main>{contenido}</main>
      <nav className="nav-inferior" aria-label="Principal">
        {NAV.map((n) => (
          <button key={n.id} aria-current={pantalla === n.id ? 'page' : undefined} onClick={() => setPantalla(n.id)}>
            <n.icono />
            {n.nombre}
          </button>
        ))}
      </nav>
    </div>
  )
}

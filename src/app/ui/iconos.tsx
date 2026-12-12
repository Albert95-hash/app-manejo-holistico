// Íconos SVG de trazo simple (DISENO.md 1: sin emojis).
import type { ReactNode } from 'react'

function Icono({ children, tam = 20 }: { children: ReactNode; tam?: number }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

export const Logo = ({ tam = 26 }: { tam?: number }) => (
  <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="var(--acento)" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
    <path d="M12 21c-4-3-7-6.5-7-10.5A7 7 0 0 1 12 3a7 7 0 0 1 7 7.5c0 4-3 7.5-7 10.5z" />
    <path d="M12 7v8M9 10c1.5 0 3 1 3 3M15 9c-1.5 0-3 1-3 3" />
  </svg>
)

export const Sol = () => (
  <Icono tam={18}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </Icono>
)

export const Luna = () => (
  <Icono tam={18}>
    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
  </Icono>
)

export const IcHoy = () => (
  <Icono>
    <path d="M3 11l9-7 9 7" />
    <path d="M5 10v10h14V10" />
  </Icono>
)
export const IcMapa = () => (
  <Icono>
    <path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" />
    <path d="M9 4v14M15 6v14" />
  </Icono>
)
export const IcPlan = () => (
  <Icono>
    <rect x="3" y="4" width="18" height="17" rx="2" />
    <path d="M3 9h18M8 2v4M16 2v4M7 13h4M7 17h8" />
  </Icono>
)
export const IcRegistro = () => (
  <Icono>
    <path d="M9 4h6a2 2 0 0 1 2 2v14H7V6a2 2 0 0 1 2-2z" />
    <path d="M10 9h4M10 13h4M10 17h2" />
  </Icono>
)
export const IcMonitoreo = () => (
  <Icono>
    <path d="M12 21V11" />
    <path d="M12 11c0-4 3-7 7-7 0 4-3 7-7 7zM12 14c0-3-2.5-5.5-6-5.5 0 3 2.5 5.5 6 5.5z" />
  </Icono>
)
export const IcAjustes = () => (
  <Icono>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </Icono>
)
export const Arriba = () => (
  <Icono>
    <path d="M12 19V5M5 12l7-7 7 7" />
  </Icono>
)
export const Abajo = () => (
  <Icono>
    <path d="M12 5v14M5 12l7 7 7-7" />
  </Icono>
)
export const Mas = () => (
  <Icono>
    <path d="M12 5v14M5 12h14" />
  </Icono>
)
export const Menos = () => (
  <Icono>
    <path d="M5 12h14" />
  </Icono>
)
export const Cerrar = () => (
  <Icono>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icono>
)
export const Flecha = () => (
  <Icono>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Icono>
)

/** Brújula: el contexto holístico orienta las decisiones. */
export const IcProposito = () => (
  <Icono>
    <circle cx="12" cy="12" r="9" />
    <path d="M15.5 8.5l-2 5-5 2 2-5z" />
  </Icono>
)

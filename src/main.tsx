// Punto de entrada de la app.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './app/estilos.css'
import { App } from './app/ui/App'
import { ProveedorHolos } from './app/ui/estado'

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <ProveedorHolos>
      <App />
    </ProveedorHolos>
  </StrictMode>,
)

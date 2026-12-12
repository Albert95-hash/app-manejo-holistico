# HOLOS

App de manejo holístico del pastoreo y monitoreo ambiental.

Estado: motor de cálculo (`src/motor/`), capa de datos (`src/datos/`) y primeras pantallas (`src/app/`): Hoy, Plan abierto (con la composición del rodeo por mes), Mover rodeo, Registro (historial), Campos (varios campos, células y potreros, con selector arriba), Tabla de equivalencias EV, Mapa (satelital, importa potreros de Google Earth), Propósito (contexto holístico) y Ajustes. El calendario muestra los eventos del campo (servicio, esquila, marcación…). App para Android (tablet y teléfono). Para probarla: `npm run dev` y "Cargar el campo de ejemplo".

- Especificación: [`SPEC.md`](SPEC.md)
- Diferencias con el SPEC: [`docs/discrepancias.md`](docs/discrepancias.md)

```bash
npm install
```

```bash
npm test
```

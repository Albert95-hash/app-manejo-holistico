# HOLOS

App de manejo holístico del pastoreo y monitoreo ambiental (método Savory), para tablet y teléfonos
Android (Chrome). Hoy el repo contiene el **motor de cálculo** (funciones puras en TypeScript) y la
**capa de datos** (base local IndexedDB con Dexie, copias de seguridad y CSV) y la **interfaz** en React
(pantallas Hoy con esquema o calendario, Plan abierto con composición del rodeo y eventos, Mover rodeo, Registro, Campos, Tabla de equivalencias EV,
Propósito (contexto holístico) y Ajustes, con selector de campo y célula; Mapa satelital con importación KML/KMZ/GeoJSON; Monitoreo es provisoria).
Varios campos independientes, cada uno con varias células (SPEC 11, v1.2 y v1.3).

## Fuente de verdad

`SPEC.md` manda. Las reglas están en su sección 4, el modelo de datos en la 5 y los casos de
prueba en la 7.

- No inventar reglas que no estén en el SPEC. Si falta algo, anotarlo en `docs/discrepancias.md`.
- Si un test falla, revisar primero la implementación. Si el error está en el SPEC (número
  esperado mal calculado o regla contradictoria), **no cambiar el valor esperado**: anotarlo en
  `docs/discrepancias.md` con ID, valor del SPEC, valor calculado y por qué.

## Comandos

- `npm test` — corre todos los tests (Vitest).
- `npm run test:watch` — tests en modo observación.
- `npm run typecheck` — TypeScript estricto, sin emitir.
- `npm run dev` — la app en el navegador (`?hoy=2026-12-09` fija la fecha; `?pantalla=plan` abre una pantalla).
- `npm run build` — typecheck + build de Vite (incluye el service worker para usar sin conexión).
- Publicación: `.github/workflows/publicar.yml` corre los tests, arma la app y la sube a la rama
  `gh-pages` en cada push a `main` o a la rama de trabajo. GitHub Pages sirve esa rama.

`npm test` tiene que terminar en verde. Las decisiones del autor están en la sección 11 del SPEC y
las preguntas abiertas en `docs/preguntas-spec.md`.

El usuario no es programador: explicarle en lenguaje simple, con ejemplos del campo, qué se hizo y
para qué sirve.

## Estructura

- `src/motor/` — un archivo por grupo de reglas: `comunes` (CM), `planAbierto` (PA),
  `planCerrado` (PC), `calendario` (CA), `registro` (RG), `monitoreo` (MO), `mapa` (MP),
  `alertas` (AL), más `tipos.ts` (modelo de datos, SPEC 5) e `index.ts`.
- `tests/` — un test por caso de la sección 7 (`TC-xx` en el nombre), con los datos de 7.1 en
  `tests/datos.ts`. `tests/reglasSinCaso.test.ts` cubre reglas que la sección 7 no prueba.
- `src/datos/` — base local (`db.ts`, una tabla por entidad de SPEC 5), operaciones comunes con borrado
  lógico (`registros.ts`), reglas de guardado de SPEC 3 (`reglasGuardado.ts`), datos iniciales, copia
  de seguridad JSON, CSV, KML/GeoJSON (`geo.ts`) y almacenamiento persistente. Tests en `tests/datos/` con una IndexedDB en
  memoria (`fake-indexeddb`).
- `src/app/servicios/` — puente entre pantallas, motor y base (leer el plan, Hoy, mover rodeo,
  replanificar, campos y células, rodeo y tabla EV, eventos, contexto holístico, campo de ejemplo). Funciones probadas en `tests/app/`.
- `src/app/ui/` — componentes React (`pantallas/`, `componentes/`); estilos en `src/app/estilos.css` con
  los tokens de `docs/DISENO.md` (`data-tema="dia" | "noche"`). La coma decimal y las fechas dd/mm se
  arman solo en `src/app/formato.ts`.
- `docs/DISENO.md` — guía visual. Si choca con el SPEC, manda el SPEC.
- `docs/discrepancias.md` — diferencias, interpretaciones y faltantes respecto del SPEC.

## Convenciones

- Cada función del motor lleva un comentario que cita el ID de su regla (`CM-09`, `PA-05`,
  `AL-03`…). Cada test cita su `TC-xx` y las reglas que cubre.
- El motor es puro: sin fecha actual implícita (`ahora` se pasa como parámetro), sin UUID, sin
  acceso a disco ni red. La capa de datos sí guarda, pero recibe un `Reloj` para poder probarla.
- Si el esquema de la base cambia, se agrega una versión nueva en `db.ts`; nunca se edita una existente.
- Cálculos con precisión completa; solo se redondea donde una regla lo indica. Comparaciones con
  `EPS = 1e-9`.
- Fechas ISO `YYYY-MM-DD`; un instante es `{ fecha, turno }` con turno `AM` o `PM`.
- Código, nombres y comentarios en español; números con punto decimal (la coma es de la interfaz).
- Tolerancia de los tests: ±0.01 en valores con decimales (helper `cerca`); exacta en enteros,
  fechas y TP redondeados.

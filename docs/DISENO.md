# DISEÑO — HOLOS (prototipo 1)

Guía visual para construir la interfaz. Las reglas de negocio y cálculo están en `SPEC.md`; este documento solo define el aspecto y la distribución de las pantallas. Si algo de acá choca con el SPEC, manda el SPEC.

Canvas de diseño (referencia visual, no código para copiar): https://claude.ai/artifact/Pr5nNGmVbAADVK3ExPnghU

- `Referencias`: tablero con las dos imágenes de inspiración (mapa satelital al centro y panel tipo dashboard de dron agrícola).
- `Prototipo 1 · Hoy`: pantalla Hoy, interactiva (selector de tasa de crecimiento y cambio entre modo día y modo noche).
- `Mapa · Calle`: pantalla Mapa con mapa base de calles, potreros coloreados por estado y flechas de rotación.

Los datos que se ven en el prototipo son de ejemplo y salen de los casos de prueba del SPEC (TC-28: plan abierto, modo `garantizada`, rodeo R1).

---

## 1. Principios

- Estética de panel de control: una vista grande con datos superpuestos (HUD), una ficha lateral y una fila inferior de tarjetas.
- Pocos datos por bloque, números grandes y etiquetas chicas.
- Áreas táctiles de 48 px como mínimo; el botón principal ("Mover rodeo") mide 64 px de alto.
- Coma decimal y fechas `dd/mm` en pantalla.
- Íconos SVG de trazo simple. Sin emojis.

## 2. Temas: modo día y modo noche

Un botón en la barra superior (ícono de sol o luna, con el texto "Modo día" o "Modo noche") cambia de tema.

- **Modo día** es el tema por defecto (SPEC 8.3: legible al sol, en el potrero).
- **Modo noche** sirve para el análisis y la planificación de noche.
- Se guarda la elección del usuario en Configuración, en el dispositivo.
- Implementar con variables CSS (tokens) y un atributo en la raíz, por ejemplo `data-tema="dia" | "noche"`.

### Tokens

| Token | Modo día | Modo noche | Uso |
|---|---|---|---|
| `--bg` | `#F3F4F1` | `#111316` | Fondo de la app |
| `--panel` | `#FFFFFF` | `#1A1D21` | Tarjetas y barra superior |
| `--chip` | `#EEF0EC` | `#22262B` | Bloques internos, chips, botones apagados |
| `--line` | `#D9DDD6` | `#2C3137` | Bordes |
| `--track` | `#DDE1DA` | `#2C3137` | Fondo de barras de progreso y escalas |
| `--text` | `#15181B` | `#ECEEF0` | Texto principal |
| `--muted` | `#5B636C` | `#9BA3AD` | Texto secundario |
| `--tab-off` | `#424A52` | `#C3C9D0` | Pestañas no activas |
| `--overlay` | `rgba(255,255,255,0.92)` | `rgba(17,19,22,0.85)` | Cajas del HUD sobre el mapa |
| `--map-bg` | `#DCE0DA` | `#2B2C2E` | Fondo del mapa sin teselas |
| `--ok-bg` / `--ok-text` | `#DDF3E6` / `#1E6B45` | `#1F3A2C` / `#7FE0AE` | Chip "Plan abierto · Vuelta n" |
| `--warn-bg` / `--warn-line` / `--warn-text` | `#FFF1E6` / `#F3C9A6` / `#A8470F` | `#2A2320` / `#4A3527` / `#FFB27A` | Tarjetas de alerta |

Pestaña activa: fondo `--text` y texto `--bg`.

### Colores fijos (iguales en los dos temas)

| Color | Hex | Uso |
|---|---|---|
| Acento | `#F2762E` | Botón principal, potrero ocupado, flechas de rotación, barra de días, selector activo. Texto encima: `#111316`. |
| En recuperación | `#5AA9E6` | Estado RG-06 y tramo TR mín–máx |
| Recuperado | `#4CC38A` | Estado RG-06 |
| Pendiente | `#8A929C` | Estado RG-06 |
| Sin conexión / grabando | `#E5484D` | Punto de estado en el HUD |

Faltan definir los colores de `pastoreado`, `fuera_de_plan` y `bloqueado` (RG-06). Tienen que diferenciarse por luminosidad, no solo por tono.
**Propuesta provisoria (en el código, a confirmar):** pastoreado verde oscuro `#2F6F57`; fuera del plan sin relleno y con borde punteado gris; bloqueado con rayas violetas `#5B2A86`.

### Tipografía y formas

- Títulos y números: **Space Grotesk** 600–700. Texto: **Inter** 400–600.
- Tamaños: título de la ficha 30 px; números de las tarjetas 22 px; texto 14–15 px; etiquetas 12–13 px (las mayúsculas con 1 px de espaciado).
- Radios: tarjetas 16 px, barra superior 14 px, chips y botones 10–12 px.
- Espaciado: 16 px entre bloques y 8–18 px dentro de cada bloque.

## 3. Estructura común

**Barra superior**, de izquierda a derecha:

1. Logo HOLOS.
1b. Selector "Campo · Célula" (v1.2) con el punto de color de la célula. Al tocarlo se abre la lista de campos con sus células (rodeo, potreros, estado del plan) y el acceso a "Administrar campos, células y potreros". En la tablet (hasta 1400 px de ancho) se ocultan el texto "HOLOS", el chip de hectáreas y el texto del botón de tema para que la barra entre en una línea; en el teléfono se muestra solo el nombre de la célula.
2. Navegación con las cinco entradas del SPEC 3: Hoy, Mapa, Plan, Registro, Monitoreo.
3. Chips de superficie de la célula, clima (última lluvia y temperatura) y plan activo con su vuelta.
4. Botón de modo día / noche.
5. Fecha y hora.

En el teléfono, la barra pasa a varias líneas y la navegación se convierte en una barra inferior (pendiente de diseñar).

## 4. Pantalla Hoy (SPEC 3.0)

Distribución en tablet o escritorio, en horizontal:

1. **Centro: mapa grande** (600 px de alto) con el HUD encima:
   - Arriba a la izquierda: estado de conexión ("Satelital · sin conexión OK") y selector de capas (estado de potreros, calidad relativa, cobertura del monitoreo).
   - Arriba a la derecha: día del plan ("Día 7 / 180").
   - Abajo a la izquierda: leyenda de estados RG-06.
   - Abajo a la derecha: brújula con la precisión del GPS.
2. **Ficha lateral derecha** (320 px como mínimo):
   - Rodeo y cabezas; potrero actual como título; superficie y densidad (CM-08).
   - Barra "Días en el potrero": días transcurridos sobre el TP vigente, con la entrada y la salida prevista debajo.
   - Escala "Tiempo de recuperación" con TR mín y TR máx.
   - ~~Selector "Tasa de crecimiento" (Rápida / Lenta / Nula)~~. **Reemplazado (SPEC v1.1, PA-10):** la tasa ya no se elige a diario; sale de la vuelta. La ficha muestra "Vuelta n · corta/larga" con el TP y el descanso que corresponden. Para cambiar cuántas vueltas son cortas (por ejemplo, por sequía) se edita "Vueltas cortas" en Plan y se replanifica. AL-08 ya no existe.
   - En su lugar, la escala "Tiempo de recuperación" marca con cuántos días de descanso va a llegar el rodeo al próximo potrero, entre TR mín y TR máx.
3. **Fila inferior**, en tres tarjetas:
   - Indicadores: EV del rodeo, carga (CM-07), densidad, duración de la vuelta, cantidad de potreros y último relevamiento, junto a una miniatura del mapa.
   - Próximos movimientos: potrero, fecha y turno de entrada, y días.
   - Acción: botón grande "Mover rodeo → [próximo potrero]" (como máximo tres toques hasta registrar el movimiento, SPEC 8.3) y las alertas vigentes (sección 4.7 del SPEC).

En el teléfono, en vertical, los bloques se apilan en este orden: ficha del rodeo, botón Mover rodeo, alertas, mapa, próximos movimientos e indicadores.

## 5. Pantalla Mapa (SPEC 3.1)

Prototipo `Mapa · Calle`: un campo de ejemplo en la Comarca Andina.

- **Mapa base:** de calles por defecto (rutas, caminos, ríos, lagos, cerros y localidades), con la opción de pasar a satelital desde la capa "Satelital". En el prototipo el mapa de calles está dibujado a mano; en la app sale de las teselas de `url_teselas` (MapLibre GL JS), guardadas para usar sin conexión (SPEC 8.1).
- **Potreros:** polígonos rellenos con el color de su estado (RG-06) al 50 % de opacidad, borde blanco y un borde punteado marrón (`#5C4A3A`) para el perímetro del campo. Cada uno lleva su etiqueta MP-01 (el nombre y, si entra con el zoom, la superficie y los días).
- **Rodeo:** un círculo oscuro con borde de acento y la sigla del rodeo ("R1"), sobre el potrero ocupado.
- **Rotación:** flechas curvas de color acento entre potreros consecutivos de la secuencia del plan, con círculos numerados (1, 2, 3…) que indican el orden de los próximos movimientos. Se muestran los próximos tres o cuatro.
- **HUD:**
  - Arriba a la izquierda: tipo de mapa base y capas (estado de potreros, rotación del rodeo, satelital).
  - Arriba a la derecha: tarjeta "Rotación propuesta" con cada movimiento ("discordia → pitranto") y su fecha.
  - Abajo a la izquierda: leyenda de estados.
  - Abajo a la derecha: escala gráfica y brújula con GPS.
- Al tocar un potrero se abre su ficha (SPEC 3.1). Falta diseñarla.

**Estado actual (implementado):** mapa satelital (Leaflet + Esri World Imagery) con los potreros dibujados, colores de estado, etiqueta MP-01 (completa o solo el nombre según el zoom), marcador del rodeo, GPS (botón de la mira, arriba a la derecha) y ficha al tocar (flota sobre el mapa; en el teléfono va debajo). Sin conexión y sin imagen guardada, fondo liso con el aviso "Sin imagen satelital". Debajo del mapa, datos del campo; importar/exportar en una sección desplegable. Desde v1.3 Hoy no usa el mapa satelital: muestra el esquema o el calendario cercano (selector arriba a la izquierda). **Pendiente:** mapa de calles y selector de capas, flechas de rotación, perímetro del campo, escala, dibujar y editar vértices en la app, puntos de interés, selector de plan en borrador y "Guardar mapa del campo".

Nota: el prototipo `Mapa · Calle` está solo en modo noche. Al construirlo, aplicar los mismos tokens de los dos temas que en Hoy.

## 6. Pendiente de diseño

- Versión para teléfono en vertical de Hoy y Mapa, con la barra de navegación inferior.
- Ficha del potrero y dibujo de potreros (vértices).
- ~~Flujo "Mover rodeo" (los tres toques).~~ Hecho: botón → potrero (viene elegido el del plan) → Guardar. Si sale del orden, muestra los salteados y propone replanificar con vista previa y fecha de salida editable.
- Pantallas Plan (tabla y calendario), Registro y Monitoreo.
- Colores de los estados `pastoreado`, `fuera_de_plan` y `bloqueado`.


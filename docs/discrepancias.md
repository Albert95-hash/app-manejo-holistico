# Discrepancias entre SPEC.md y el motor

Registro de lo que no cierra entre `SPEC.md` y `src/motor/`. Regla del proyecto: si el error está en el
SPEC, **no se cambia el valor esperado del test**; se anota acá y lo decide el autor. Las decisiones del
autor quedan en la sección 11 del SPEC.

## 1. Resueltas en el SPEC v1.1

| ID | Caso / regla | Qué pasaba | Resolución |
|---|---|---|---|
| D-01 | TC-08, CM-08 | Esperado 27.1 cabezas/ha; la cuenta da 27.1429 (fuera de ±0.01). | SPEC corregido a 27.14. |
| D-02 | TC-40, PC-04 | Esperado `disp_campo` 1895.7; la cuenta da 1895.6522. | SPEC corregido a 1895.65. |
| D-03 | TC-43, PC-10 | Esperado `dias_cubiertos` 1010.9; la cuenta da 1010.8871. | SPEC corregido a 1010.89. |
| I-01 | TC-26, PA-09 | La fórmula daba una fracción y el caso un porcentaje redondeado (10.5 %, 29.9 %). | PA-09 ahora en %; SPEC corregido a 10.46 % y 29.88 %. |
| I-04 | RG-04 | Solo se controlaba el descanso si empezaba y terminaba dentro del plan. | Se controla si la nueva entrada cae dentro del plan abierto. Implementado. |

## 2. Confirmadas por el autor (el motor ya funcionaba así)

| ID | Regla | Comportamiento confirmado |
|---|---|---|
| I-03 | AL-07 | En plan cerrado se evalúa con `TPsel` (cada selección). Potreros con `DAT = 0` no emiten AL-07. |
| I-05 | RG-06 | `pastoreado`: movimientos reales cerrados en el potrero ≥ selecciones planificadas para él. |
| I-06 | RG-06 | `bloqueado` prevalece también sobre `fuera_de_plan`. |
| I-08 | CA-02 | Si todos los potreros están bloqueados, se avanza medio día y se retoma en el mismo potrero y vuelta. |
| I-09 | MO-06 | Una muestra sin filas válidas no emite AL-10. |
| F-01 | CM-03 | Área geodésica con la aproximación esférica de Turf.js (radio 6378137 m). |
| F-02 | CM-04, CM-05 | `ev_unitario` vacío cuenta como 0 EV; las cabezas se suman igual. |
| F-03 | CM-06 | Fecha anterior al primer mes con composición: 0 EV y 0 cabezas. |
| F-04 | CA-06 | Plan cerrado: se sigue en la selección en curso; si era el último potrero, la siguiente. |
| F-05 | CA-05 | Tras una edición manual se encadenan los siguientes sin recortar al final. |
| F-06 | CA-02, CA-03 | TP redondeado 0: el potrero se saltea sin período ni alerta. |
| F-07 | 5.3 PeriodoRecuperacion | Descanso cerrado fuera de plan abierto (`tr_exigido` nulo): `cumple`. |
| F-08 | AL-01 a AL-10 | Textos con punto decimal y fechas ISO; la interfaz localiza con `datos`. |
| F-09 | PA-05 | `n − f_max = 0`: error de validación. |

## 3. Resueltas en la segunda ronda (implementadas)

| ID | Regla | Resolución |
|---|---|---|
| P-01, I-07 | RG-01 | El movimiento se vincula con el próximo período pendiente de ese mismo potrero; los anteriores sin registrar quedan "salteados" (calculados, no guardados). Se propone replanificar desde la salida prevista. |
| P-02 | CA-06, CA-07 | Con movimiento abierto, la replanificación arranca en la salida prevista (o la que elija el productor). Nueva regla CA-07 para probar fechas sin guardar. |
| P-03 | PA-10, CA-02, AL-08 | Vueltas cortas y largas con `vueltas_rapidas` (por defecto 1). Se eliminan los tramos de crecimiento, la tasa `nula` y AL-08. |
| P-04 | PC-12 | El plan cerrado tiene un TR (el máximo) y controla el descanso entre selecciones. |
| I-02 | PA-11 | El TR exigido es el de la vuelta en que empieza el descanso (confirmado en la tercera ronda). |

## 4. Pendientes de confirmación

| ID | Regla | Tema | Qué hace hoy el motor |
|---|---|---|---|
| I-10 | RG-01 | Si el rodeo vuelve a un potrero que ya pastoreó en esta vuelta, se vincula con su período de la vuelta siguiente y todo lo del medio queda "salteado". | Así, con la propuesta de replanificar. Conviene revisarlo cuando haya pantallas para probarlo. |
| I-11 | RG-01 × CA-06 | Encontrado al armar la pantalla Hoy. Ejemplo: el rodeo saltea P. Casa y entra a P. Compañero, que estaba planificado para unos días después. Al replanificar, el calendario nuevo arranca a la salida prevista de P. Compañero, antes de la fecha que tenía planificada. | (1) Los períodos que genera una replanificación posterior a la entrada no cuentan como salteados por esa entrada: solo se saltea lo que ya estaba planificado (versión igual o anterior a la del período vinculado). (2) Al replanificar con el rodeo en un potrero, los salteados siguen vigentes aunque su fecha planificada sea posterior a la salida prevista: así quedan a la vista como salteados. Los casos de la sección 7 no cambian. |

## 5. Decisiones de la capa de datos (`src/datos/`)

Detalles que el SPEC no fija y se resolvieron así. Se pueden cambiar sin tocar el motor.

| ID | Tema | Qué se hizo |
|---|---|---|
| DT-01 | Nombres de potrero repetidos (SPEC 3.1) | Se comparan sin distinguir mayúsculas, tildes ni espacios de más (misma normalización que MO-02): "Discordia" y " discordia" son el mismo nombre. |
| DT-02 | Copia de seguridad (SPEC 8.2) | Incluye los registros borrados lógicamente, para poder restaurarlos después. Las fotos van dentro del JSON (base64). Importar es todo o nada. |
| DT-03 | Activar un plan con otro activo en la célula (SPEC 5.3) | Se rechaza con un mensaje; el productor finaliza el anterior primero. |
| DT-04 | `url_teselas` inicial (SPEC 5.6) | Vacía: se define cuando se haga el mapa. |
| DT-05 | Formato CSV (SPEC 8.2) | Excel en español: punto y coma, coma decimal, BOM. Agregado al SPEC 8.2. |

## 6. Fuera del motor (no implementado a propósito)

Partes de reglas que son de persistencia o de interfaz:

- CM-03: guardar la copia de `sup` en el plan al incluir el potrero.
- MO-02: crear la especie en el catálogo al guardar la muestra (el motor solo normaliza y busca).
- CA-05: pedir confirmación al regenerar.
- MP-01: mostrar solo el nombre cuando la etiqueta no entra por el zoom.
- Validaciones de formularios de la sección 3 (nombres únicos, mínimo de vértices, rangos de calidad).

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

## 3. Pendientes (esperan la segunda ronda de preguntas)

Ver `docs/preguntas-spec.md`, "Segunda ronda". Hasta que se definan, el motor mantiene el comportamiento
del SPEC v1.

| ID | Regla | Tema |
|---|---|---|
| P-01 | RG-01, RG-04 | Entrada fuera de orden: potreros "salteados" y con qué se compara el movimiento. Hoy un desvío deja "no planificado" a todos los movimientos siguientes. |
| P-02 | CA-06 | Replanificar: arrancar en la salida prevista del potrero actual y permitir probar otras fechas de salida. Hoy arranca en la fecha del plan viejo. |
| P-03 | PA-10, PA-11, CA-02, AL-08 | La tasa de crecimiento no es un dato diario: cómo se pasa del TR mínimo al máximo entre vueltas. |
| P-04 | Plan cerrado | El autor indica que el plan cerrado también tiene tiempo de recuperación (el máximo). El SPEC v1 no lo usa. |
| I-02 | PA-11 | Tramo que empieza el mismo día de la nueva entrada: depende de P-03. |
| I-07 | RG-01 | "Próximo período sin registrar": depende de P-01. |

## 4. Fuera del motor (no implementado a propósito)

Partes de reglas que son de persistencia o de interfaz:

- CM-03: guardar la copia de `sup` en el plan al incluir el potrero.
- MO-02: crear la especie en el catálogo al guardar la muestra (el motor solo normaliza y busca).
- CA-05: pedir confirmación al regenerar.
- MP-01: mostrar solo el nombre cuando la etiqueta no entra por el zoom.
- Validaciones de formularios de la sección 3 (nombres únicos, mínimo de vértices, rangos de calidad).

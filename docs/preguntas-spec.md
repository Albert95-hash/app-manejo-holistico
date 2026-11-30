# Preguntas para cerrar el SPEC (versión 1.1)

**Para qué sirve este documento.** El SPEC es el "manual de reglas" de HOLOS: dice cómo se calcula
cada cosa. Con ese manual ya se programó la parte que hace las cuentas (el "motor"). En el camino
aparecieron casos donde el manual no dice qué hacer, o lo dice de una manera que admite dos
lecturas. Acá están esas preguntas, explicadas con ejemplos del campo.

**Cómo responder.** Cada pregunta trae opciones y una **recomendada**. Alcanza con escribir al lado
"A", "B", "la recomendada" u otra cosa con tus palabras. Las preguntas están ordenadas de más a
menos importante: las 3 primeras cambian cómo funciona la app en el día a día; las últimas son
confirmaciones rápidas.

---

## Parte 1 — Preguntas importantes

### 1. El rodeo entra a un potrero distinto del que decía el plan

**Qué pasa hoy.** El plan dice: discordia → pitranto → chacrita → R.Ovejas 1. En el campo, el
productor saltea pitranto y va de discordia directo a chacrita. La app compara cada movimiento real
con "lo que tocaba según el plan". Como tocaba pitranto y fue a chacrita, lo marca como **"no
planificado"**. El problema es que se queda esperando pitranto para siempre: el movimiento
siguiente a R.Ovejas 1 (que sí estaba en el plan) también sale "no planificado", y lo mismo todos
los que siguen.

**Por qué importa.** Con un solo cambio de orden, la pantalla "plan vs. real" deja de comparar
nada: ya no se ven los días de más o de menos de cada potrero.

**Opciones.**

- **A (recomendada).** Cuando el rodeo entra a un potrero, se lo compara con **la próxima vez que
  ese mismo potrero aparece en el plan**. Los potreros que quedaron atrás sin usarse se marcan
  "salteados". En el ejemplo: chacrita se compara con su turno planificado, y pitranto queda
  "salteado".
- **B.** Como hoy: un movimiento fuera de orden queda "no planificado", y la app le pide al
  productor que **replanifique** (rearmar el calendario desde hoy) para volver a tener comparación.
- **C.** Otra regla que prefieras.

### 2. Rearmar el calendario cuando el rodeo está en un potrero distinto del planeado

**Qué pasa hoy.** Siguiendo el ejemplo: el rodeo está en P. Mosquetas, pero según el plan
debería estar en otro potrero. El productor toca "Replanificar". La app arma el calendario nuevo
empezando por el potrero que sigue a P. Mosquetas (bien), pero **en la fecha que decía el plan
viejo**, sin tener en cuenta cuándo entró el rodeo de verdad a P. Mosquetas ni cuántos días le
quedan ahí. Puede pasar que el calendario nuevo diga "entrar a P. Pasto (Tio) el 22/11" cuando el
rodeo recién entró a P. Mosquetas el 24/11.

**Opciones.**

- **A (recomendada).** El calendario nuevo arranca cuando termina la estadía actual: **fecha real
  de entrada a P. Mosquetas + los días que el plan le da a P. Mosquetas**. Si esa fecha ya pasó,
  arranca hoy.
- **B.** Arranca hoy mismo con el potrero siguiente (como si el rodeo saliera ya de P. Mosquetas).
- **C.** La app le pregunta al productor cuándo piensa sacar el rodeo, y arranca desde esa fecha.

### 3. Números de los casos de prueba escritos con un solo decimal

**Qué pasa hoy.** Los "casos de prueba" de la sección 7 son ejemplos con el resultado correcto,
para verificar que la app hace bien las cuentas. El SPEC dice que el resultado puede diferir como
máximo en 0,01. En cuatro casos el resultado está escrito con un solo decimal, y entonces el
redondeo del propio SPEC se pasa de ese margen. La cuenta de la app está bien; lo que está corto
es el número escrito.

| Caso | Qué es | Dice el SPEC | Da la cuenta |
|---|---|---|---|
| TC-08 | Cabezas por hectárea del rodeo R1 en discordia (190 cabezas en 7 ha) | 27,1 | 27,14 |
| TC-40 | Pasto promedio del campo (kg MS/ha) | 1895,7 | 1895,65 |
| TC-43 | Días que alcanza el pasto con el rodeo R1 | 1010,9 | 1010,89 |
| TC-26 | % del plan con animales en discordia y en puesto palma | 10,5 % y 29,9 % | 10,46 % y 29,88 % |

**Por qué importa.** Mientras no se corrijan, la verificación automática de la app da siempre
"3 fallas", y así cuesta notar cuando aparece una falla nueva de verdad.

**Opciones.**

- **A (recomendada).** Corregir esos números en el SPEC con 2 decimales (la columna "Da la cuenta").
- **B.** Dejar los números y aclarar en el SPEC que el margen depende de cuántos decimales tiene el
  número escrito (con un decimal, el margen es 0,05).

---

## Parte 2 — Preguntas de criterio

### 4. Descanso real de un potrero que empieza antes del plan o termina después

**Qué pasa hoy.** La app avisa si un potrero se volvió a pastorear sin descansar lo necesario
(alerta AL-02). Hoy solo controla los descansos que **empiezan y terminan dentro de las fechas del
plan abierto**. Si el rodeo salió del potrero en octubre (antes de que empiece el plan, el 1/11) y
volvió a entrar en diciembre, la app no controla ese descanso.

- **A (recomendada).** Controlar el descanso si **la nueva entrada** cae dentro del plan abierto,
  aunque la salida haya sido antes. Es el momento en que importa si el pasto se recuperó.
- **B.** Como hoy: solo si el descanso entero queda dentro del plan.

### 5. Cambio de velocidad de crecimiento el mismo día que el rodeo vuelve a un potrero

**Contexto.** En el plan abierto, el productor indica si el pasto crece rápido o lento. Con
crecimiento rápido, cada potrero necesita 60 días de descanso; con lento, 120. Si durante el
descanso de un potrero hubo aunque sea un día de crecimiento lento, la app le exige 120.

**La duda.** Si el productor marca "lento" justo el mismo día en que el rodeo vuelve a entrar al
potrero, ¿ese día cuenta como parte del descanso?

- **A (recomendada, es lo que hace hoy).** No cuenta: ese día el potrero ya está ocupado. Se exigen 60.
- **B.** Cuenta: se exigen 120.

### 6. Cuándo un potrero del plan cerrado se pinta como "ya pastoreado"

**Contexto.** En el plan cerrado (estación sin crecimiento) se puede pasar por cada potrero 1, 2 o
3 veces ("selecciones"). En el mapa, un potrero se pinta "pastoreado" cuando ya recibió todas sus
pasadas.

- **A (recomendada, es lo que hace hoy).** Se cuentan las veces que el rodeo entró y salió del
  potrero. Si el plan le daba 2 pasadas y el rodeo ya entró y salió 2 veces, está "pastoreado".
- **B.** Se cuentan solo las entradas que coinciden con una pasada del plan (no cuentan las
  entradas fuera de plan).

### 7. Rearmar el calendario del plan cerrado a mitad de una pasada

**La duda.** Si se replanifica en la mitad de la segunda pasada, ¿el calendario nuevo sigue en la
segunda pasada o empieza otra vez desde la primera?

- **A (recomendada, es lo que hace hoy).** Sigue en la pasada en curso, desde el potrero siguiente
  al que está ocupado. Si ese era el último potrero de la lista, empieza la pasada siguiente.
- **B.** Otra regla.

### 8. Aviso "el potrero da para menos de un día" en el plan cerrado

**Contexto.** La alerta AL-07 avisa cuando a un potrero le toca menos de un día de pastoreo. Con 2
pasadas, el potrero "12" tiene 1,40 días en total, pero 0,70 días en cada pasada.

- **A (recomendada, es lo que hace hoy).** Avisar según lo que dura **cada pasada** (0,70 → avisa),
  porque es lo que el rodeo va a estar realmente en el potrero cada vez.
- **B.** Avisar según el total del potrero (1,40 → no avisa).

### 9. Color del mapa: potrero bloqueado que no está en el plan

**Contexto.** Un potrero puede estar "bloqueado" (por ejemplo, por un evento que impide pastorearlo
esos días) y además estar fuera del plan.

- **A (recomendada, es lo que hace hoy).** Se pinta "bloqueado": es la información más urgente.
- **B.** Se pinta "fuera de plan".

---

## Parte 3 — Confirmaciones rápidas

Son detalles que el SPEC no menciona. La app ya los resuelve como dice la columna de la derecha;
alcanza con un "OK" o con la corrección.

| # | Situación | Qué hace la app hoy |
|---|---|---|
| 10 | Una categoría del rodeo todavía no tiene su valor de EV cargado (ej.: OV madre de 60 kg, que no está en la tabla). | La cuenta como 0 EV hasta que el productor lo cargue. Las cabezas sí se cuentan. |
| 11 | Se pide el rodeo de una fecha anterior al primer mes que tiene la composición cargada. | Rodeo vacío (0 EV, 0 cabezas). |
| 12 | A un potrero le queda 0 días de pastoreo (por ejemplo, el productor escribió 0 a mano). | Se saltea en el calendario, sin aviso. |
| 13 | El productor alarga a mano un período del calendario y eso empuja el final más allá de la fecha de fin del plan. | Los períodos siguientes se corren, pero no se recortan. El productor puede usar "Regenerar". |
| 14 | Una muestra de monitoreo no tiene ninguna fila con cobertura cargada. | No avisa "la muestra no suma 100"; la muestra no cuenta para los promedios. |
| 15 | Un potrero concentra toda la calidad del plan abierto (el cálculo da una división por cero). | Muestra un error y pide revisar los datos del plan. |
| 16 | Cálculo de la superficie del potrero a partir del dibujo en el mapa. | Usa el mismo método que la herramienta de mapas sugerida en el SPEC (Turf.js). La diferencia con un cálculo de agrimensor es de centésimas de hectárea. |
| 17 | Textos de las alertas. | El motor los arma con punto decimal y fechas tipo 2026-11-30; la pantalla los muestra con coma y como 30/11/2026. |

---

## Respuestas de la primera ronda (30/11/2026)

| # | Respuesta | Estado |
|---|---|---|
| 1 | C: los potreros que se saltean quedan "salteados" y su descanso sigue sumando (ej.: 5 días de pastoreo y 60 de descanso; si se saltea, la próxima entrada tiene 60 + los días que el rodeo pasó en otros potreros). La app tiene que permitir diseñar el circuito y evaluar cuál conviene, no imponer uno fijo. | Falta detalle (pregunta 2.2) |
| 2 | A: se replanifica desde la salida prevista del potrero actual. Se tiene que poder cambiar esa fecha (salir antes o quedarse más) y ver si el pasto alcanza. | Falta detalle (pregunta 2.4) |
| 3 | A: corregir los números con 2 decimales. | Aplicada en el SPEC |
| 4 | A. | Aplicada en el motor |
| 5 | Error conceptual: la tasa de crecimiento no se cambia día a día. El plan abierto coincide con la estación de crecimiento: una primera pasada con descansos de 60 días (TR mínimo) y después pasadas con descansos de 120 (TR máximo). El plan cerrado corresponde al crecimiento lento o nulo. | Falta detalle (pregunta 2.1) |
| 6 | A. Además, la cantidad de pasadas (selecciones) tiene que poder elegirse, porque afecta la recuperación invernal y el sobrepastoreo. | Confirmada. Elegir 1, 2 o 3 pasadas ya está en el SPEC. |
| 7, 8, 9 | A. | Confirmadas |
| 10 a 17 | OK. | Confirmadas |

---

## Segunda ronda

### 2.1 Cómo se pasa de descansos de 60 a descansos de 120 (sobre la respuesta 5)

Entendido: no es un dato que se cambia todos los días. Falta definir **cuándo** el plan pasa de usar
los tiempos cortos (para descansos de 60 días) a los largos (para descansos de 120).

- **A (recomendada).** Al armar el plan, el productor elige **cuántas vueltas son cortas** (por
  defecto 1). Las demás vueltas son largas. Con el valor por defecto queda exactamente como lo
  describiste: primera pasada con 60, las siguientes con 120.
- **B.** Al armar el plan, el productor elige **una fecha** a partir de la cual se usan los tiempos largos.
- **C.** Gradual: cada vuelta un poco más larga que la anterior, desde 60 hasta 120.

Dos consultas más sobre lo mismo:

- Si en plena temporada pasa algo (por ejemplo una sequía), ¿el productor puede **replanificar** y
  pasar antes a los tiempos largos? *Recomendado: sí, usando "Replanificar".*
- Hoy el SPEC tiene una tercera tasa, "sin crecimiento", dentro del plan abierto, con un aviso
  "evaluá pasar al plan cerrado". Si la estación sin crecimiento es directamente el plan cerrado,
  ¿la sacamos del plan abierto? *Recomendado: sí, sacarla.*

### 2.2 Qué hace la app cuando el rodeo entra fuera de orden (sobre la respuesta 1)

Ejemplo: el plan dice discordia → pitranto → chacrita, y el rodeo va de discordia a chacrita.
Propuesta, para confirmar o corregir:

1. Pitranto queda marcado **"salteado"**. Su descanso sigue contando desde la última vez que salió
   el rodeo (esto la app ya lo hace con los movimientos reales).
2. La entrada a chacrita se compara con **el turno que el plan le daba a chacrita**, así se ve si
   llegó antes o después y cuántos días se quedó de más o de menos.
3. La app **propone** replanificar el resto del circuito desde la salida prevista de chacrita (no
   lo hace sola).

Sobre "diseñar el circuito y evaluar cuál conviene":

- **A (recomendada para empezar).** Al armar el plan, el productor cambia el orden de los
  potreros (arrastrándolos) y ve **al instante** cómo cambian los días y los descansos de cada uno.
- **B.** Además, guardar varios circuitos distintos y **compararlos lado a lado** antes de elegir uno.

### 2.3 Tiempo de recuperación en el plan cerrado (nuevo)

Dijiste que el plan cerrado también tiene tiempo de recuperación (el máximo). El SPEC actual no lo
usa: en el plan cerrado solo reparte los días según el pasto disponible.

- **A (recomendada).** El plan cerrado tiene un tiempo de recuperación (por defecto, el máximo del
  plan abierto). Con 2 o 3 pasadas, la app controla que **entre una pasada y la siguiente** cada
  potrero descanse al menos ese tiempo, y avisa si no llega (riesgo de sobrepastoreo).
- **B.** Otra cosa (contanos qué tiene que calcular o controlar).

¿El tiempo de recuperación es **el mismo para todos los potreros** o puede ser **distinto en cada
potrero**? *Recomendado para esta primera versión: el mismo para todos (el SPEC dejaba "distinto por
potrero" para más adelante).*

### 2.4 Probar otra fecha de salida (sobre la respuesta 2)

En el plan abierto, los días de cada potrero salen de **la superficie y la calidad** (el puntaje de
1 a 10). No se cargan kilos de pasto. Por eso, en el plan abierto la app hoy no puede decir "el pasto
alcanza o no": eso lo calcula solo el plan cerrado.

Cuando el productor prueba otra fecha de salida, ¿qué tiene que mostrar la app?

- **A (recomendada).** En el plan abierto: cómo quedan **los descansos de los demás potreros**
  (si siguen llegando a 60 o 120 días) y cuándo termina la vuelta. En el plan cerrado: cómo cambia el
  **balance de raciones** (si sobra o falta pasto). La prueba no se guarda hasta que el productor
  confirma.
- **B.** Lo de A y, además, cargar **kilos de pasto por hectárea también en el plan abierto**, para
  poder decir si alcanza. Es un dato más que el productor tiene que medir o estimar en cada potrero.

---

## Respuestas de la segunda ronda (30/11/2026)

| # | Respuesta | Estado |
|---|---|---|
| 2.1 | A: el productor elige cuántas vueltas cortas hay (por defecto 1); las demás son largas. | Aplicada (PA-10). Se quitó "sin crecimiento" del plan abierto. |
| 2.2 | Todo OK (salteado, comparar con el turno del potrero, proponer replanificar) y A (reordenar y ver al instante). | Aplicada (RG-01, CA-06) |
| 2.3 | A: el plan cerrado controla que cada potrero descanse el tiempo máximo. Una sola pasada por defecto; se pueden elegir 2 o más. Es el mismo para todos los potreros: el tiempo sin animales durante el plan cerrado, para evitar sobrepastoreo en invierno. | Aplicada (PC-12) |
| 2.4 | A. | Aplicada (CA-07) |

## Tercera ronda (una sola pregunta)

### 3.1 Descanso que empieza en una vuelta corta y termina en una larga

Ejemplo: puesto palma se pastorea al final de la primera vuelta (corta) y vuelve a recibir animales
en la segunda vuelta (larga). ¿Contra qué tiempo se mide ese descanso?

- **A (recomendada, es lo que hace hoy la app).** Contra el de la vuelta en que el potrero se
  pastoreó: si salió en una vuelta corta, tiene que descansar 60; si salió en una larga, 120.
- **B.** Contra el de la vuelta en que vuelve a entrar: si vuelve en una vuelta larga, tiene que
  haber descansado 120.

## Respuestas de la tercera ronda (30/11/2026)

| # | Respuesta | Estado |
|---|---|---|
| 3.1 | A: el descanso se mide contra el tiempo de la vuelta en que el potrero se pastoreó. | Confirmada (es lo que ya hacía la app) |
| Consulta sobre los 88 días de vuelta | Se entendió el cálculo; se deja el modo `garantizada` por defecto. | Confirmada |

Con esto quedan cerradas las reglas de cálculo de la v1.1.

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

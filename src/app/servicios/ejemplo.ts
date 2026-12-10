// Campo de ejemplo para probar la app: los datos de los casos de prueba del SPEC (7.1 y 7.3):
// potreros A, rodeo R1 y el plan abierto del 01/11/2026 al 29/04/2027 (TR 60 y 120, garantizada).
// Si la fecha de hoy cae dentro del plan, se registran los movimientos como si se hubiera seguido
// el calendario al pie de la letra hasta hoy.

import type { HolosDB } from '../../datos/db'
import { cargarDatosIniciales } from '../../datos/datosIniciales'
import { ErrorDatos, crear, relojDelSistema, vigentes, type Reloj } from '../../datos/registros'
import { compararInstantes, mesesPlan } from '../../motor/comunes'
import type { Instante, Plan, PlanPotrero, Potrero } from '../../motor/tipos'
import { crearCampo, crearCelula } from './campos'
import { leerContexto } from './contexto'
import { moverRodeo } from './movimientos'
import { calcularReprogramacion, calcularTabla, guardarReprogramacion } from './plan'

/** SPEC 7.1 — Potreros A: nombre, superficie (ha) y calidad. */
export const POTREROS_EJEMPLO: [string, number, number][] = [
  ['discordia', 7, 10],
  ['pitranto', 6, 7],
  ['chacrita', 12.7, 5],
  ['R.Ovejas 1', 27.4, 2],
  ['P. Mosquetas', 13.5, 5],
  ['P. Pasto (Tio)', 5.44, 7],
  ['P. Casa', 4.6, 3],
  ['P. Compañero', 0.5, 9],
  ['P. Pasto (victor)', 2.9, 10],
  ['mallin', 17.5, 6],
  ['puesto palma', 40, 5],
  ['P. Mosquetas victor', 7, 6],
]

export const NOMBRE_EJEMPLO = 'Campo de ejemplo'

export async function hayCampoEjemplo(db: HolosDB): Promise<boolean> {
  return (await vigentes(db.campos)).some((c) => c.nombre === NOMBRE_EJEMPLO)
}

/**
 * Carga el campo de ejemplo junto a los campos que ya haya. `ahora` decide hasta dónde se
 * registran movimientos. Devuelve el id de su célula.
 */
export async function cargarCampoEjemplo(db: HolosDB, ahora: Instante, reloj: Reloj = relojDelSistema): Promise<string> {
  await cargarDatosIniciales(db, reloj)
  if (await hayCampoEjemplo(db)) throw new ErrorDatos('el campo de ejemplo ya está cargado')

  const campo = await crearCampo(db, NOMBRE_EJEMPLO, reloj)
  const celula = await crearCelula(db, campo.id, { nombre: 'Célula 1', rodeo: 'R1', color: '#F2762E' }, reloj)
  const potreros: Potrero[] = []
  for (const [nombre, sup] of POTREROS_EJEMPLO) {
    potreros.push(
      await crear<Potrero>(
        db.potreros,
        { campo_id: campo.id, celula_id: celula.id, nombre, geometria: null, superficie_calculada_ha: null, superficie_declarada_ha: sup, activo: true, notas: null },
        reloj,
      ),
    )
  }
  const plan = await crear<Plan>(
    db.planes,
    {
      celula_id: celula.id,
      tipo: 'abierto',
      nombre: 'Plan abierto 2026-27',
      fecha_inicio: '2026-11-01',
      fecha_fin: '2027-04-29',
      estado: 'activo',
      version_calendario: 1,
      tr_min_dias: 60,
      tr_max_dias: 120,
      modo_recuperacion: 'garantizada',
      vueltas_rapidas: 1,
      asignacion_kg_ms_por_da: null,
      selecciones: null,
      dias_reserva_sequia: null,
      tolerancia_balance_pct: null,
      notas: null,
    },
    reloj,
  )
  for (const [i, [, sup, calidad]] of POTREROS_EJEMPLO.entries()) {
    await crear<PlanPotrero>(
      db.planPotreros,
      { plan_id: plan.id, potrero_id: potreros[i].id, incluido: true, orden: i + 1, superficie_ha: sup, calidad, disponibilidad_kg_ms_ha: null, tp_min_manual: null, tp_max_manual: null, tp_manual: null },
      reloj,
    )
  }
  // Rodeo R1 (SPEC 7.1), igual todos los meses.
  const categorias = await vigentes(db.categorias)
  const idDe = (n: string) => categorias.find((c) => c.nombre === n)!.id
  for (const { mes } of mesesPlan(plan.fecha_inicio, plan.fecha_fin)) {
    await crear(db.composiciones, { plan_id: plan.id, mes, categoria_id: idDe('OV madre'), estado_fisiologico: 'mantenimiento', cantidad: 120, peso_promedio_kg: 40, ev_unitario: 0.16, ev_manual: false }, reloj)
    await crear(db.composiciones, { plan_id: plan.id, mes, categoria_id: idDe('Cordero'), estado_fisiologico: 'mantenimiento', cantidad: 70, peso_promedio_kg: 10, ev_unitario: 0.08, ev_manual: false }, reloj)
  }

  // Calendario (CA-02).
  let ctx = (await leerContexto(db, celula.id))!
  await guardarReprogramacion(db, ctx, calcularReprogramacion(ctx, ctx.plan, calcularTabla(ctx.plan, ctx.filas)), reloj)

  // Movimientos siguiendo el plan hasta hoy.
  ctx = (await leerContexto(db, celula.id))!
  const vigentesOrdenados = ctx.periodos
    .filter((p) => p.vigente)
    .sort((a, b) => compararInstantes({ fecha: a.fecha_entrada, turno: a.turno_entrada }, { fecha: b.fecha_entrada, turno: b.turno_entrada }))
  for (const p of vigentesOrdenados) {
    const entrada: Instante = { fecha: p.fecha_entrada, turno: p.turno_entrada }
    if (compararInstantes(entrada, ahora) > 0) break
    const potrero_id = ctx.filas.find((f) => f.pp.id === p.plan_potrero_id)!.potrero.id
    await moverRodeo(db, ctx, { potrero_id, instante: entrada }, reloj)
    ctx = (await leerContexto(db, celula.id))!
  }
  return celula.id
}

/** Borra todos los datos del dispositivo (la interfaz pide confirmación antes, SPEC 8.2). */
export async function borrarTodo(db: HolosDB): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear()
  })
}

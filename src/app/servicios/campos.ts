// Varios campos y varias células (decisión del autor v1.2, SPEC 11): alta, edición y borrado de
// campos, células (cada una con su rodeo) y potreros, y creación de planes abiertos por célula.
// Cada campo es independiente; cada célula tiene su rodeo, su circuito de potreros y su plan.

import type { HolosDB } from '../../datos/db'
import { ID_CONFIGURACION } from '../../datos/db'
import { ErrorDatos, actualizar, borrar, crear, relojDelSistema, vigentes, type Reloj } from '../../datos/registros'
import { activarPlan, guardarPotrero } from '../../datos/reglasGuardado'
import { superficiePotrero, sumarDiasAFecha } from '../../motor/comunes'
import { claveNormalizada } from '../../motor/monitoreo'
import type { Campo, Celula, Fecha, Plan, PlanPotrero, Potrero, Rodeo } from '../../motor/tipos'
import { leerContexto } from './contexto'
import { calcularReprogramacion, calcularTabla, guardarReprogramacion } from './plan'

/** Colores para distinguir células en el mapa (se reparten en orden). */
export const COLORES_CELULA = ['#F2762E', '#5AA9E6', '#4CC38A', '#B07CD8', '#E8C547', '#E5484D']

export interface CelulaResumen {
  celula: Celula
  rodeo: Rodeo | null
  potreros: number
  plan: Pick<Plan, 'id' | 'nombre' | 'tipo' | 'estado'> | null
}

export interface CampoResumen {
  campo: Campo
  celulas: CelulaResumen[]
  potreros: Potrero[]
}

/** Todos los campos con sus células, rodeos, potreros y plan vigente de cada célula. */
export async function listarCampos(db: HolosDB): Promise<CampoResumen[]> {
  const [campos, celulas, rodeos, potreros, planes] = await Promise.all([
    vigentes(db.campos),
    vigentes(db.celulas),
    vigentes(db.rodeos),
    vigentes(db.potreros),
    vigentes(db.planes),
  ])
  const porNombre = <T extends { nombre: string }>(a: T, b: T) => a.nombre.localeCompare(b.nombre, 'es')
  return campos.sort(porNombre).map((campo) => ({
    campo,
    potreros: potreros.filter((p) => p.campo_id === campo.id).sort(porNombre),
    celulas: celulas
      .filter((c) => c.campo_id === campo.id)
      .sort(porNombre)
      .map((celula) => {
        const propios = planes.filter((p) => p.celula_id === celula.id)
        const plan =
          propios.find((p) => p.estado === 'activo') ??
          propios.filter((p) => p.estado === 'borrador').sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ??
          null
        return {
          celula,
          rodeo: rodeos.find((r) => r.celula_id === celula.id) ?? null,
          potreros: potreros.filter((p) => p.celula_id === celula.id).length,
          plan: plan ? { id: plan.id, nombre: plan.nombre, tipo: plan.tipo, estado: plan.estado } : null,
        }
      }),
  }))
}

/** Planes de una célula (todos los estados), el más nuevo primero. */
export async function planesDeCelula(db: HolosDB, celulaId: string): Promise<Plan[]> {
  return (await vigentes(db.planes, { indice: 'celula_id', valor: celulaId })).sort((a, b) => b.created_at.localeCompare(a.created_at))
}

// ---------- Selección ----------

/** Célula elegida en el selector; si ya no existe, la primera que haya. */
export async function celulaElegida(db: HolosDB): Promise<string | null> {
  const conf = await db.configuracion.get(ID_CONFIGURACION)
  const id = conf?.celula_activa_id
  if (id) {
    const c = await db.celulas.get(id)
    if (c && c.deleted_at === null) return id
  }
  const campos = await listarCampos(db)
  return campos.flatMap((c) => c.celulas)[0]?.celula.id ?? null
}

export async function elegirCelula(db: HolosDB, celulaId: string | null, reloj: Reloj = relojDelSistema): Promise<void> {
  await actualizar(db.configuracion, ID_CONFIGURACION, { celula_activa_id: celulaId }, reloj)
}

// ---------- Campos ----------

function nombreObligatorio(nombre: string, que: string): string {
  const n = nombre.trim()
  if (n === '') throw new ErrorDatos(`${que} necesita un nombre`)
  return n
}

/** Crea un campo. Los nombres de campo no se repiten (sin distinguir mayúsculas ni tildes). */
export async function crearCampo(db: HolosDB, nombre: string, reloj: Reloj = relojDelSistema): Promise<Campo> {
  const n = nombreObligatorio(nombre, 'el campo')
  const otros = await vigentes(db.campos)
  if (otros.some((c) => claveNormalizada(c.nombre) === claveNormalizada(n))) throw new ErrorDatos(`ya hay un campo llamado "${n}"`)
  return crear<Campo>(db.campos, { nombre: n, centro_lat: null, centro_lon: null, notas: null }, reloj)
}

export async function renombrarCampo(db: HolosDB, id: string, nombre: string, reloj: Reloj = relojDelSistema): Promise<void> {
  const n = nombreObligatorio(nombre, 'el campo')
  const otros = await vigentes(db.campos)
  if (otros.some((c) => c.id !== id && claveNormalizada(c.nombre) === claveNormalizada(n))) throw new ErrorDatos(`ya hay un campo llamado "${n}"`)
  await actualizar(db.campos, id, { nombre: n }, reloj)
}

/** Borrado lógico del campo y de todo lo que cuelga de él (la interfaz pide confirmación, SPEC 8.2). */
export async function borrarCampo(db: HolosDB, id: string, reloj: Reloj = relojDelSistema): Promise<void> {
  await db.transaction('rw', [db.campos, db.celulas, db.rodeos, db.potreros, db.planes, db.contextos], async () => {
    for (const c of await vigentes(db.celulas, { indice: 'campo_id', valor: id })) await borrarCelulaEnTransaccion(db, c.id, reloj)
    for (const p of await vigentes(db.potreros, { indice: 'campo_id', valor: id })) await borrar(db.potreros, p.id, reloj)
    for (const x of await vigentes(db.contextos, { indice: 'campo_id', valor: id })) await borrar(db.contextos, x.id, reloj)
    await borrar(db.campos, id, reloj)
  })
}

// ---------- Células ----------

/** Crea una célula con su rodeo (SPEC 5.2: un rodeo por célula). */
export async function crearCelula(
  db: HolosDB,
  campoId: string,
  datos: { nombre: string; rodeo: string; color?: string },
  reloj: Reloj = relojDelSistema,
): Promise<Celula> {
  const nombre = nombreObligatorio(datos.nombre, 'la célula')
  const rodeo = nombreObligatorio(datos.rodeo, 'el rodeo')
  const hermanas = await vigentes(db.celulas, { indice: 'campo_id', valor: campoId })
  if (hermanas.some((c) => claveNormalizada(c.nombre) === claveNormalizada(nombre))) throw new ErrorDatos(`ya hay una célula llamada "${nombre}" en este campo`)
  const color = datos.color ?? COLORES_CELULA[hermanas.length % COLORES_CELULA.length]
  return db.transaction('rw', [db.celulas, db.rodeos], async () => {
    const celula = await crear<Celula>(db.celulas, { campo_id: campoId, nombre, color }, reloj)
    await crear<Rodeo>(db.rodeos, { celula_id: celula.id, nombre: rodeo }, reloj)
    return celula
  })
}

export async function editarCelula(
  db: HolosDB,
  id: string,
  datos: { nombre: string; rodeo: string; color: string },
  reloj: Reloj = relojDelSistema,
): Promise<void> {
  const nombre = nombreObligatorio(datos.nombre, 'la célula')
  const rodeo = nombreObligatorio(datos.rodeo, 'el rodeo')
  const celula = await db.celulas.get(id)
  if (!celula) throw new ErrorDatos('la célula no existe')
  const hermanas = await vigentes(db.celulas, { indice: 'campo_id', valor: celula.campo_id })
  if (hermanas.some((c) => c.id !== id && claveNormalizada(c.nombre) === claveNormalizada(nombre))) throw new ErrorDatos(`ya hay una célula llamada "${nombre}" en este campo`)
  await db.transaction('rw', [db.celulas, db.rodeos], async () => {
    await actualizar(db.celulas, id, { nombre, color: datos.color }, reloj)
    const r = (await vigentes(db.rodeos, { indice: 'celula_id', valor: id }))[0]
    if (r) await actualizar(db.rodeos, r.id, { nombre: rodeo }, reloj)
    else await crear<Rodeo>(db.rodeos, { celula_id: id, nombre: rodeo }, reloj)
  })
}

async function borrarCelulaEnTransaccion(db: HolosDB, id: string, reloj: Reloj): Promise<void> {
  for (const r of await vigentes(db.rodeos, { indice: 'celula_id', valor: id })) await borrar(db.rodeos, r.id, reloj)
  for (const p of await vigentes(db.planes, { indice: 'celula_id', valor: id })) await borrar(db.planes, p.id, reloj)
  const celula = await db.celulas.get(id)
  if (celula) {
    // Los potreros quedan en el campo, sin célula.
    for (const p of await vigentes(db.potreros, { indice: 'celula_id', valor: id })) await actualizar(db.potreros, p.id, { celula_id: null }, reloj)
  }
  await borrar(db.celulas, id, reloj)
}

/** Borrado lógico de la célula, su rodeo y sus planes. Sus potreros quedan en el campo sin célula. */
export async function borrarCelula(db: HolosDB, id: string, reloj: Reloj = relojDelSistema): Promise<void> {
  await db.transaction('rw', [db.celulas, db.rodeos, db.potreros, db.planes], () => borrarCelulaEnTransaccion(db, id, reloj))
}

// ---------- Potreros ----------

export interface DatosPotrero {
  id?: string
  campo_id: string
  celula_id: string | null
  nombre: string
  superficie_declarada_ha: number | null
}

/**
 * SPEC 3.1 — Guarda un potrero sin dibujo (superficie declarada). El dibujo llega con el mapa.
 * Si queda en una célula, se agrega (sin incluir) a los planes no finalizados de esa célula para
 * que aparezca en la pantalla Plan.
 */
export async function guardarPotreroSimple(db: HolosDB, datos: DatosPotrero, reloj: Reloj = relojDelSistema): Promise<Potrero> {
  if (datos.superficie_declarada_ha != null && !(datos.superficie_declarada_ha > 0)) throw new ErrorDatos('la superficie tiene que ser mayor que 0')
  const existente = datos.id ? await db.potreros.get(datos.id) : undefined
  const potrero = await guardarPotrero(
    db,
    {
      ...(datos.id ? { id: datos.id } : {}),
      campo_id: datos.campo_id,
      celula_id: datos.celula_id,
      nombre: datos.nombre,
      geometria: existente?.geometria ?? null,
      superficie_declarada_ha: datos.superficie_declarada_ha,
      activo: true,
      notas: existente?.notas ?? null,
    },
    reloj,
  )
  if (potrero.celula_id) await sumarAPlanesAbiertos(db, potrero, reloj)
  return potrero
}

export async function sumarAPlanesAbiertos(db: HolosDB, potrero: Potrero, reloj: Reloj): Promise<void> {
  const planes = (await vigentes(db.planes, { indice: 'celula_id', valor: potrero.celula_id as string })).filter((p) => p.estado !== 'finalizado')
  for (const plan of planes) {
    const pps = await vigentes(db.planPotreros, { indice: 'plan_id', valor: plan.id })
    if (pps.some((pp) => pp.potrero_id === potrero.id)) continue
    await crear<PlanPotrero>(
      db.planPotreros,
      {
        plan_id: plan.id,
        potrero_id: potrero.id,
        incluido: false,
        orden: 1000 + pps.length,
        superficie_ha: superficiePotrero(potrero) ?? 0,
        calidad: null,
        disponibilidad_kg_ms_ha: null,
        tp_min_manual: null,
        tp_max_manual: null,
        tp_manual: null,
      },
      reloj,
    )
  }
}

export async function borrarPotrero(db: HolosDB, id: string, reloj: Reloj = relojDelSistema): Promise<void> {
  const usado = (await vigentes(db.movimientos, { indice: 'potrero_id', valor: id })).length > 0
  if (usado) throw new ErrorDatos('el potrero tiene movimientos registrados: no se puede borrar')
  await db.transaction('rw', [db.potreros, db.planPotreros], async () => {
    for (const pp of await vigentes(db.planPotreros, { indice: 'potrero_id', valor: id })) {
      await actualizar(db.planPotreros, pp.id, { incluido: false }, reloj)
    }
    await borrar(db.potreros, id, reloj)
  })
}

// ---------- Planes ----------

/**
 * SPEC 3.2 — Crea un plan abierto en borrador para la célula, con todos sus potreros incluidos
 * (calidad 5 para empezar) en orden alfabético. Valores por defecto: 180 días desde `inicio`,
 * TR 60 y 120, modo garantizada, 1 vuelta corta. Si hay 2 potreros o más, genera el calendario.
 */
export async function crearPlanAbierto(
  db: HolosDB,
  celulaId: string,
  datos: { nombre: string; fecha_inicio: Fecha },
  reloj: Reloj = relojDelSistema,
): Promise<Plan> {
  const nombre = nombreObligatorio(datos.nombre, 'el plan')
  const potreros = (await vigentes(db.potreros, { indice: 'celula_id', valor: celulaId })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const plan = await db.transaction('rw', [db.planes, db.planPotreros], async () => {
    const plan = await crear<Plan>(
      db.planes,
      {
        celula_id: celulaId,
        tipo: 'abierto',
        nombre,
        fecha_inicio: datos.fecha_inicio,
        fecha_fin: sumarDiasAFecha(datos.fecha_inicio, 179),
        estado: 'borrador',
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
    for (const [i, p] of potreros.entries()) {
      await crear<PlanPotrero>(
        db.planPotreros,
        {
          plan_id: plan.id,
          potrero_id: p.id,
          incluido: true,
          orden: i + 1,
          superficie_ha: superficiePotrero(p) ?? 0,
          calidad: 5,
          disponibilidad_kg_ms_ha: null,
          tp_min_manual: null,
          tp_max_manual: null,
          tp_manual: null,
        },
        reloj,
      )
    }
    return plan
  })
  if (potreros.length >= 2) {
    const ctx = await leerContextoDePlan(db, celulaId, plan.id)
    if (ctx) await guardarReprogramacion(db, ctx, calcularReprogramacion(ctx, ctx.plan, calcularTabla(ctx.plan, ctx.filas)), reloj)
  }
  return plan
}

/** Contexto de un plan puntual (el recién creado puede no ser el que elige leerContexto). */
async function leerContextoDePlan(db: HolosDB, celulaId: string, planId: string) {
  return leerContexto(db, celulaId, planId)
}

/** SPEC 5.3 — Activa el plan (como máximo uno activo por célula). */
export async function activar(db: HolosDB, planId: string, reloj: Reloj = relojDelSistema): Promise<void> {
  await activarPlan(db, planId, reloj)
}

/** Da por terminado el plan activo: deja lugar para activar otro. */
export async function finalizarPlan(db: HolosDB, planId: string, reloj: Reloj = relojDelSistema): Promise<void> {
  await actualizar(db.planes, planId, { estado: 'finalizado' }, reloj)
}

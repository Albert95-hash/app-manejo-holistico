// Reglas que se controlan al guardar (SPEC 3 criterios de aceptación y SPEC 5 reglas del modelo).
// La interfaz muestra el mensaje del error; los cálculos siguen en el motor.

import { superficieCalculadaHa } from '../motor/comunes'
import { claveNormalizada } from '../motor/monitoreo'
import type { Plan, Potrero } from '../motor/tipos'
import type { HolosDB } from './db'
import { ErrorDatos, actualizar, crear, relojDelSistema, vigentes, type Nuevo, type Reloj } from './registros'

/** Cantidad de vértices distintos del anillo exterior (el último repite al primero en GeoJSON). */
function verticesExterior(potrero: Pick<Potrero, 'geometria'>): number {
  const anillo = potrero.geometria?.coordinates[0] ?? []
  const n = anillo.length
  const cerrado = n > 1 && anillo[0][0] === anillo[n - 1][0] && anillo[0][1] === anillo[n - 1][1]
  return cerrado ? n - 1 : n
}

/**
 * SPEC 3.1 y 5.1 — Guarda un potrero (nuevo o existente):
 * - nombre obligatorio y único dentro del campo (sin distinguir mayúsculas, tildes ni espacios de más);
 * - si tiene dibujo, al menos 3 vértices;
 * - necesita dibujo o superficie declarada;
 * - la superficie calculada se recalcula desde el dibujo (CM-03).
 */
export async function guardarPotrero(
  db: HolosDB,
  datos: Omit<Nuevo<Potrero>, 'superficie_calculada_ha'>,
  reloj: Reloj = relojDelSistema,
): Promise<Potrero> {
  const nombre = datos.nombre.trim()
  if (nombre === '') throw new ErrorDatos('el potrero necesita un nombre')
  if (datos.geometria && verticesExterior(datos) < 3) throw new ErrorDatos('el potrero necesita al menos 3 vértices')
  if (!datos.geometria && datos.superficie_declarada_ha == null) {
    throw new ErrorDatos('el potrero necesita un dibujo o una superficie declarada')
  }
  const clave = claveNormalizada(nombre)
  const otros = await vigentes(db.potreros, { indice: 'campo_id', valor: datos.campo_id })
  if (otros.some((p) => p.id !== datos.id && claveNormalizada(p.nombre) === clave)) {
    throw new ErrorDatos(`ya hay un potrero llamado "${nombre}" en este campo`)
  }
  const superficie_calculada_ha = datos.geometria ? superficieCalculadaHa(datos.geometria) : null
  const completo = { ...datos, nombre, superficie_calculada_ha }
  const existente = datos.id ? await db.potreros.get(datos.id) : undefined
  if (existente && existente.deleted_at === null) {
    const { id: _id, ...cambios } = completo
    return actualizar(db.potreros, existente.id, cambios, reloj)
  }
  return crear(db.potreros, completo, reloj)
}

/** SPEC 5.3 — Una célula tiene como máximo un plan activo. Activa el plan indicado. */
export async function activarPlan(db: HolosDB, planId: string, reloj: Reloj = relojDelSistema): Promise<Plan> {
  return db.transaction('rw', db.planes, async () => {
    const plan = await db.planes.get(planId)
    if (!plan || plan.deleted_at !== null) throw new ErrorDatos('el plan no existe')
    const activos = (await vigentes(db.planes, { indice: 'celula_id', valor: plan.celula_id })).filter(
      (p) => p.estado === 'activo' && p.id !== planId,
    )
    if (activos.length > 0) {
      throw new ErrorDatos(`ya hay un plan activo en esta célula ("${activos[0].nombre}"): finalizalo antes de activar otro`)
    }
    if (plan.fecha_inicio > plan.fecha_fin) throw new ErrorDatos('la fecha de inicio no puede ser posterior a la de fin')
    return actualizar(db.planes, planId, { estado: 'activo' }, reloj)
  })
}

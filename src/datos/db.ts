// Base de datos local en el dispositivo (SPEC 6 y 8.1): IndexedDB mediante Dexie.
// Una tabla por entidad del modelo de datos (SPEC 5). Todo queda en el dispositivo; no hay servidor.

import Dexie, { type EntityTable } from 'dexie'
import type {
  ContextoHolistico,
  CategoriaAnimal,
  Campo,
  Celula,
  ComposicionRodeo,
  EquivalenciaEV,
  Especie,
  Evento,
  FilaMuestra,
  GrupoFuncional,
  MovimientoReal,
  Muestra,
  PeriodoPastoreo,
  Plan,
  PlanPotrero,
  Potrero,
  PuntoInteres,
  RegistroBase,
  RegistroClima,
  Relevamiento,
  Rodeo,
  Configuracion,
} from '../motor/tipos'

/** Tema de la interfaz (DISENO.md 2): se guarda en el dispositivo. */
export type Tema = 'dia' | 'noche'

/**
 * Configuración (SPEC 5.6): registro único con id fijo. `tema` y `celula_activa_id` son de la
 * interfaz (no son campos indexados, así que no cambian el esquema).
 */
export type ConfiguracionGuardada = Configuracion &
  RegistroBase & {
    tema?: Tema
    /** Célula elegida en el selector (varios campos y células, decisión del autor v1.2). */
    celula_activa_id?: string | null
  }
export const ID_CONFIGURACION = 'configuracion'

export const NOMBRE_DB = 'holos'

/**
 * Esquema de las tablas. La clave primaria es `id` (UUID); el resto son índices para buscar.
 * Si el esquema cambia, se agrega una versión nueva (nunca se edita una existente).
 */
export const ESQUEMA_V1 = {
  campos: 'id',
  celulas: 'id, campo_id',
  potreros: 'id, campo_id, celula_id',
  puntosInteres: 'id, campo_id',
  rodeos: 'id, celula_id',
  categorias: 'id',
  equivalencias: 'id, categoria_id',
  planes: 'id, celula_id, estado',
  planPotreros: 'id, plan_id, potrero_id',
  composiciones: 'id, plan_id, mes',
  periodos: 'id, plan_id, plan_potrero_id',
  eventos: 'id, campo_id',
  movimientos: 'id, celula_id, potrero_id, plan_id',
  clima: 'id, campo_id, fecha',
  grupos: 'id',
  especies: 'id, clave_normalizada',
  relevamientos: 'id, campo_id, fecha',
  muestras: 'id, relevamiento_id, potrero_id',
  filas: 'id, muestra_id',
  configuracion: 'id',
} as const

/** v2 (v1.3 de la app): contexto holístico de cada campo. */
export const ESQUEMA_V2 = {
  ...ESQUEMA_V1,
  contextos: 'id, campo_id',
} as const

export type NombreTabla = keyof typeof ESQUEMA_V2
export const TABLAS = Object.keys(ESQUEMA_V2) as NombreTabla[]

export class HolosDB extends Dexie {
  campos!: EntityTable<Campo, 'id'>
  celulas!: EntityTable<Celula, 'id'>
  potreros!: EntityTable<Potrero, 'id'>
  puntosInteres!: EntityTable<PuntoInteres, 'id'>
  rodeos!: EntityTable<Rodeo, 'id'>
  categorias!: EntityTable<CategoriaAnimal, 'id'>
  equivalencias!: EntityTable<EquivalenciaEV, 'id'>
  planes!: EntityTable<Plan, 'id'>
  planPotreros!: EntityTable<PlanPotrero, 'id'>
  composiciones!: EntityTable<ComposicionRodeo, 'id'>
  periodos!: EntityTable<PeriodoPastoreo, 'id'>
  eventos!: EntityTable<Evento, 'id'>
  movimientos!: EntityTable<MovimientoReal, 'id'>
  clima!: EntityTable<RegistroClima, 'id'>
  grupos!: EntityTable<GrupoFuncional, 'id'>
  especies!: EntityTable<Especie, 'id'>
  relevamientos!: EntityTable<Relevamiento, 'id'>
  muestras!: EntityTable<Muestra, 'id'>
  filas!: EntityTable<FilaMuestra, 'id'>
  configuracion!: EntityTable<ConfiguracionGuardada, 'id'>
  contextos!: EntityTable<ContextoHolistico, 'id'>

  constructor(nombre: string = NOMBRE_DB) {
    super(nombre)
    this.version(1).stores(ESQUEMA_V1)
    this.version(2).stores(ESQUEMA_V2)
  }

  /** Tabla por nombre, para las operaciones genéricas (copia de seguridad). */
  tablaPorNombre(nombre: NombreTabla): EntityTable<RegistroBase, 'id'> {
    return this.table(nombre) as unknown as EntityTable<RegistroBase, 'id'>
  }
}

// Datos iniciales (SPEC 5.2, 3.5 y 5.6). Se cargan una sola vez, cuando la base está vacía.

import type { CategoriaAnimal, EspecieAnimal, GrupoFuncional } from '../motor/tipos'
import { ID_CONFIGURACION, type ConfiguracionGuardada, type HolosDB } from './db'
import { crear, nuevoRegistro, relojDelSistema, type Reloj } from './registros'

/** SPEC 5.2 — Categorías animales (nombres del Excel). */
export const CATEGORIAS_INICIALES: [string, EspecieAnimal][] = [
  ['OV madre', 'ovino'],
  ['Cordero', 'ovino'],
  ['Borrega', 'ovino'],
  ['Carnero', 'ovino'],
  ['Capón', 'ovino'],
  ['Vaca c/cría', 'bovino'],
  ['Vaca Vc', 'bovino'],
  ['Novillo', 'bovino'],
  ['Ternero', 'bovino'],
  ['Toro', 'bovino'],
  ['Yegua', 'equino'],
  ['Cerdo', 'porcino'],
  ['Gallina', 'ave'],
]

/** SPEC 3.5 — Grupos funcionales de la v1. */
export const GRUPOS_INICIALES: [string, string, boolean][] = [
  ['Forrajeras de invierno', 'F. invierno', false],
  ['Forrajeras de verano', 'F. verano', false],
  ['Leguminosas', 'Leguminosas', false],
  ['Maleza de invierno', 'M. invierno', false],
  ['Maleza de verano', 'M. verano', false],
  ['Suelo desnudo', 'Suelo', true],
]

/** True si ya se cargaron los datos iniciales. */
export async function tieneDatosIniciales(db: HolosDB): Promise<boolean> {
  return (await db.configuracion.get(ID_CONFIGURACION)) !== undefined
}

/**
 * Carga categorías, las dos equivalencias EV de ejemplo, los grupos funcionales y la configuración
 * por defecto. No hace nada si ya estaban cargados.
 */
export async function cargarDatosIniciales(db: HolosDB, reloj: Reloj = relojDelSistema): Promise<boolean> {
  return db.transaction('rw', [db.categorias, db.equivalencias, db.grupos, db.configuracion], async () => {
    if (await tieneDatosIniciales(db)) return false
    const categorias: CategoriaAnimal[] = []
    for (const [i, [nombre, especie]] of CATEGORIAS_INICIALES.entries()) {
      categorias.push(await crear(db.categorias, { nombre, especie, orden: i + 1 }, reloj))
    }
    const idDe = (nombre: string) => categorias.find((c) => c.nombre === nombre)!.id
    const fuente = 'Ejemplo del Excel de origen'
    await crear(db.equivalencias, { categoria_id: idDe('OV madre'), estado_fisiologico: 'mantenimiento', peso_min_kg: 35, peso_max_kg: 45, ev: 0.16, fuente }, reloj)
    await crear(db.equivalencias, { categoria_id: idDe('Cordero'), estado_fisiologico: 'mantenimiento', peso_min_kg: 5, peso_max_kg: 15, ev: 0.08, fuente }, reloj)
    for (const [i, [nombre, etiqueta_corta, es_suelo_desnudo]] of GRUPOS_INICIALES.entries()) {
      await crear<GrupoFuncional>(db.grupos, { nombre, etiqueta_corta, es_suelo_desnudo, orden: i + 1, activo: true }, reloj)
    }
    await db.configuracion.add(
      nuevoRegistro<ConfiguracionGuardada>(
        { id: ID_CONFIGURACION, url_teselas: '', tolerancia_suma_cobertura_pct: 5, factor_disponibilidad_atipica: 3 },
        reloj,
      ),
    )
    return true
  })
}

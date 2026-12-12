// Contexto holístico del campo (Savory, Manejo Holístico): el todo bajo manejo, la declaración de
// propósito, la calidad de vida y la base de recursos futura. No entra en ningún cálculo: es la
// referencia contra la que se prueban las decisiones. Pedido del autor en v1.3 (SPEC 11).

import type { HolosDB } from '../../datos/db'
import { actualizar, crear, relojDelSistema, vigentes, type Reloj } from '../../datos/registros'
import type { ContextoHolistico, Fecha } from '../../motor/tipos'

export type ParteContexto = 'todo_bajo_manejo' | 'proposito' | 'calidad_de_vida' | 'base_futura'

/** Tope orientativo para la declaración de propósito; se puede cambiar en la pantalla. */
export const TOPE_PALABRAS_POR_DEFECTO = 30

export interface InfoParte {
  titulo: string
  ayuda: string
  ejemplo: string
  preguntas: string[]
}

export const PARTES: Record<ParteContexto, InfoParte> = {
  todo_bajo_manejo: {
    titulo: 'Lo que manejamos',
    ayuda: 'Quiénes toman las decisiones, con qué recursos cuentan y de dónde sale la plata.',
    ejemplo: 'Decidimos Juan, Ana y el encargado. Tenemos 145 ha, 190 ovejas, galpón de esquila y el ahorro de la lana.',
    preguntas: [
      '¿Quiénes toman las decisiones sobre este campo? (familia, socios, encargado)',
      '¿Quiénes más influyen o se ven afectados por esas decisiones? (vecinos, compradores, asesores)',
      '¿Con qué recursos contamos: tierra, animales, agua, instalaciones, máquinas, conocimientos?',
      '¿De dónde sale la plata y cuánta hay para trabajar o invertir?',
      '¿Quién tiene la última palabra cuando no hay acuerdo?',
    ],
  },
  proposito: {
    titulo: 'Declaración de propósito',
    ayuda: 'Para qué existe este campo. Tiene que ser corta: que todos la puedan recordar y repetir sin leerla.',
    ejemplo: 'Producir carne y lana regenerando el suelo, para que la familia viva bien del campo y lo deje mejor de lo que lo recibió.',
    preguntas: [
      '¿Para qué existe este campo?',
      'Si un vecino te pregunta por qué hacés lo que hacés, ¿qué le contestás en una frase?',
      '¿Qué le aporta este campo a tu familia y a la comunidad?',
      '¿Qué se perdería si este campo dejara de funcionar mañana?',
      '¿Qué querés que se diga de este lugar dentro de veinte años?',
    ],
  },
  calidad_de_vida: {
    titulo: 'Calidad de vida',
    ayuda: 'Cómo quieren vivir quienes deciden: lo que de verdad importa, no lo que se produce.',
    ejemplo: 'Tiempo para la familia, trabajo sin apuro, cuentas al día, seguir aprendiendo y orgullo de lo que hacemos.',
    preguntas: [
      '¿Cómo queremos que sea un día común de trabajo?',
      '¿Cuánto tiempo libre queremos tener y para qué?',
      '¿Qué relaciones queremos en la familia, con el personal y con los vecinos?',
      '¿Qué seguridad económica necesitamos para estar tranquilos?',
      '¿Qué queremos seguir aprendiendo?',
      '¿De qué queremos sentirnos orgullosos?',
      '¿Qué tendría que pasar para tener ganas de levantarnos cada mañana?',
    ],
  },
  base_futura: {
    titulo: 'Base de recursos futura',
    ayuda: 'Cómo tiene que estar todo dentro de muchos años (50, 100) para sostener esa calidad de vida: la tierra, la gente y cómo nos ven.',
    ejemplo: 'Suelo cubierto todo el año, mallines con agua, más especies de pastos; una comunidad que confía en nosotros y compradores que vuelven.',
    preguntas: [
      '¿Cómo tiene que verse la tierra dentro de 50 años: suelo cubierto, mallines, arroyos, fauna?',
      '¿Qué plantas queremos ver en los potreros que hoy no hay?',
      '¿Cómo tenemos que comportarnos hoy para lograr esa calidad de vida?',
      '¿Cómo queremos que nos vean los vecinos, los clientes y los proveedores?',
      '¿Qué van a pensar de nosotros quienes vengan después?',
      '¿Cómo tiene que estar el agua: lluvia que entra al suelo o que se escurre?',
    ],
  },
}

export const ORDEN_PARTES: ParteContexto[] = ['todo_bajo_manejo', 'proposito', 'calidad_de_vida', 'base_futura']

/** Palabras de un texto (separadas por espacios; los signos sueltos no cuentan). */
export function contarPalabras(texto: string): number {
  return texto.split(/\s+/).filter((p) => /[\p{L}\p{N}]/u.test(p)).length
}

export async function leerContextoHolistico(db: HolosDB, campoId: string): Promise<ContextoHolistico | null> {
  return (await vigentes(db.contextos, { indice: 'campo_id', valor: campoId }))[0] ?? null
}

export type CambiosContexto = Partial<Pick<ContextoHolistico, ParteContexto | 'tope_palabras_proposito' | 'revisado_el'>>

/** Guarda los cambios del contexto de un campo (lo crea la primera vez). */
export async function guardarContextoHolistico(db: HolosDB, campoId: string, cambios: CambiosContexto, reloj: Reloj = relojDelSistema): Promise<ContextoHolistico> {
  if (cambios.tope_palabras_proposito !== undefined) {
    const t = cambios.tope_palabras_proposito
    if (!Number.isInteger(t) || t < 5 || t > 500) throw new Error('El tope de palabras tiene que ser un número entero entre 5 y 500.')
  }
  const actual = await leerContextoHolistico(db, campoId)
  if (actual) return actualizar(db.contextos, actual.id, cambios, reloj)
  return crear(
    db.contextos,
    {
      campo_id: campoId,
      todo_bajo_manejo: '',
      proposito: '',
      calidad_de_vida: '',
      base_futura: '',
      tope_palabras_proposito: TOPE_PALABRAS_POR_DEFECTO,
      revisado_el: null as Fecha | null,
      ...cambios,
    },
    reloj,
  )
}

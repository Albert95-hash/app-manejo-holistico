// Calendario (SPEC 4.4): CA-01 a CA-07.

import { alertaAL01, alertaAL05, alertaAL09 } from './alertas'
import { EPS, ErrorValidacion, diasEntre, fechaADia, instanteAMedios, mediosAInstante } from './comunes'
import { inicioFaseLenta, tasaDeVuelta, trExigido } from './planAbierto'
import type { Alerta, EventoEntrada, Fecha, Instante, MovimientoCalculado, PeriodoCalculado, PeriodoRecuperacion } from './tipos'

/** CA-01 — Secuencia: ordena los potreros incluidos por su `orden`, que debe ser único. */
export function secuencia<T extends { orden: number }>(potreros: T[]): T[] {
  const ordenados = [...potreros].sort((a, b) => a.orden - b.orden)
  for (let i = 1; i < ordenados.length; i++) {
    if (ordenados[i].orden === ordenados[i - 1].orden) {
      throw new ErrorValidacion(`el orden ${ordenados[i].orden} está repetido en la secuencia`)
    }
  }
  return ordenados
}

/**
 * CA-04 — Potrero bloqueado: existe un evento con bloquea_pastoreo = true que lo incluye
 * (lista de potreros vacía = todo el campo) y cuya fecha cae entre fecha_desde y fecha_hasta.
 * Devuelve el evento que bloquea, o null.
 */
export function eventoQueBloquea(eventos: EventoEntrada[], potreroId: string, fecha: Fecha): EventoEntrada | null {
  return (
    eventos.find(
      (e) =>
        e.bloquea_pastoreo &&
        (e.potrero_ids.length === 0 || e.potrero_ids.includes(potreroId)) &&
        e.fecha_desde <= fecha &&
        fecha <= e.fecha_hasta,
    ) ?? null
  )
}

/** CA-04 — Potrero bloqueado en un instante. */
export function estaBloqueado(eventos: EventoEntrada[], potreroId: string, instante: Instante): boolean {
  return eventoQueBloquea(eventos, potreroId, instante.fecha) !== null
}

/** Salida de un período: entrada + duracion_dias (SPEC 5.3). */
export function salidaPeriodo(p: Pick<PeriodoCalculado, 'fecha_entrada' | 'turno_entrada' | 'duracion_dias'>): Instante {
  return mediosAInstante(entradaMedios(p) + Math.round(p.duracion_dias * 2))
}

function entradaMedios(p: Pick<PeriodoCalculado, 'fecha_entrada' | 'turno_entrada'>): number {
  return instanteAMedios({ fecha: p.fecha_entrada, turno: p.turno_entrada })
}

function salidaMedios(p: Pick<PeriodoCalculado, 'fecha_entrada' | 'turno_entrada' | 'duracion_dias'>): number {
  return entradaMedios(p) + Math.round(p.duracion_dias * 2)
}

/** Acumula AL-09 sin repetir la misma combinación potrero + evento. */
function registrarBloqueo(alertas: Alerta[], vistos: Set<string>, potrero: { potrero_id: string; nombre: string }, evento: EventoEntrada): void {
  const clave = `${potrero.potrero_id}|${evento.id ?? ''}|${evento.fecha_desde}|${evento.fecha_hasta}`
  if (vistos.has(clave)) return
  vistos.add(clave)
  alertas.push(alertaAL09({ potrero_id: potrero.potrero_id, nombre: potrero.nombre, fecha_desde: evento.fecha_desde, fecha_hasta: evento.fecha_hasta }))
}

export interface ResultadoCalendario {
  periodos: PeriodoCalculado[]
  alertas: Alerta[]
}

// ---------- CA-02 ----------

export interface PotreroCalendarioAbierto {
  potrero_id: string
  nombre: string
  /** TP redondeados (PA-06, CM-09). */
  tp_min: number
  tp_max: number
}

export interface CalendarioAbiertoEntrada {
  /** En el orden de la secuencia (CA-01). */
  potreros: PotreroCalendarioAbierto[]
  fecha_inicio: Fecha
  fecha_fin: Fecha
  /** PA-10: cantidad de vueltas cortas (TP mínimo); las siguientes usan el TP máximo. Por defecto 1. */
  vueltas_rapidas?: number
  eventos?: EventoEntrada[]
  /** Instante inicial. Por defecto (fecha_inicio, AM). */
  inicio?: Instante
  /** Posición en la secuencia del primer potrero a recorrer. Por defecto 0. */
  indice_inicial?: number
  /** Por defecto 1. */
  vuelta_inicial?: number
  /** Versión de los períodos generados. Por defecto 1. */
  version?: number
}

/** CA-02 — Generación del calendario en plan abierto. La tasa de cada período sale de su vuelta (PA-10). Emite AL-09. */
export function generarCalendarioAbierto(e: CalendarioAbiertoEntrada): ResultadoCalendario {
  const n = e.potreros.length
  const periodos: PeriodoCalculado[] = []
  const alertas: Alerta[] = []
  if (n === 0) return { periodos, alertas }
  const vueltasRapidas = e.vueltas_rapidas ?? 1
  const eventos = e.eventos ?? []
  const fin = (fechaADia(e.fecha_fin) + 1) * 2
  let t = instanteAMedios(e.inicio ?? { fecha: e.fecha_inicio, turno: 'AM' })
  let k = (e.indice_inicial ?? 0) % n
  let vuelta = e.vuelta_inicial ?? 1
  const bloqueosVistos = new Set<string>()
  // Potreros salteados seguidos y posición donde empezó la racha.
  let salteados = 0
  let kRacha = k
  let vueltaRacha = vuelta

  const siguiente = () => {
    k += 1
    if (k === n) {
      k = 0
      vuelta += 1
    }
  }
  const saltear = () => {
    if (salteados === 0) {
      kRacha = k
      vueltaRacha = vuelta
    }
    salteados += 1
    siguiente()
    if (salteados >= n) {
      // Paso 6: todos bloqueados en t → se avanza medio día y se retoma donde empezó la racha.
      t += 1
      k = kRacha
      vuelta = vueltaRacha
      salteados = 0
    }
  }

  while (t < fin) {
    const potrero = e.potreros[k]
    const fecha = mediosAInstante(t).fecha
    const evento = eventoQueBloquea(eventos, potrero.potrero_id, fecha)
    if (evento) {
      registrarBloqueo(alertas, bloqueosVistos, potrero, evento)
      saltear()
      continue
    }
    const tasa = tasaDeVuelta(vuelta, vueltasRapidas)
    const dur = Math.round((tasa === 'rapida' ? potrero.tp_min : potrero.tp_max) * 2)
    if (dur <= 0) {
      saltear()
      continue
    }
    salteados = 0
    const recortado = t + dur > fin
    const durFinal = recortado ? fin - t : dur
    const entrada = mediosAInstante(t)
    periodos.push({
      potrero_id: potrero.potrero_id,
      version: e.version ?? 1,
      vigente: true,
      vuelta,
      numero_seleccion: null,
      fecha_entrada: entrada.fecha,
      turno_entrada: entrada.turno,
      duracion_dias: durFinal / 2,
      tasa_aplicada: tasa,
      editado_manual: false,
      recortado,
    })
    t += durFinal
    siguiente()
  }
  return { periodos, alertas }
}

// ---------- CA-03 ----------

export interface PotreroCalendarioCerrado {
  potrero_id: string
  nombre: string
  /** PC-03. Los potreros con DAT = 0 no entran en la secuencia. */
  dat: number
  /** TPsel redondeado (PC-06, CM-09). */
  tp_sel: number
  /** Necesaria solo para simular (CA-07, PC-11). */
  superficie_ha?: number
}

export interface CalendarioCerradoEntrada {
  /** En el orden de la secuencia (CA-01). */
  potreros: PotreroCalendarioCerrado[]
  fecha_inicio: Fecha
  fecha_fin: Fecha
  selecciones: number
  dias_reserva?: number
  eventos?: EventoEntrada[]
  /** Instante inicial. Por defecto (fecha_inicio, AM). */
  inicio?: Instante
  /** Por defecto 1. */
  seleccion_inicial?: number
  /** Posición, entre los potreros con DAT > 0, del primero a recorrer en la selección inicial. Por defecto 0. */
  indice_inicial?: number
  /** Versión de los períodos generados. Por defecto 1. */
  version?: number
}

export interface ResultadoCalendarioCerrado extends ResultadoCalendario {
  /** Nombres de los potreros recortados o que quedaron sin entrar (AL-05). */
  recortados: string[]
}

/** CA-03 — Generación del calendario en plan cerrado. Emite AL-05 y AL-09. */
export function generarCalendarioCerrado(e: CalendarioCerradoEntrada): ResultadoCalendarioCerrado {
  const periodos: PeriodoCalculado[] = []
  const alertas: Alerta[] = []
  const recortados: string[] = []
  const eventos = e.eventos ?? []
  const diasReserva = e.dias_reserva ?? 0
  const fin = (fechaADia(e.fecha_fin) + 1 + diasReserva) * 2
  let t = instanteAMedios(e.inicio ?? { fecha: e.fecha_inicio, turno: 'AM' })
  const conPasto = e.potreros.filter((p) => p.dat > EPS)
  const bloqueosVistos = new Set<string>()
  const anotarRecortado = (nombre: string) => {
    if (!recortados.includes(nombre)) recortados.push(nombre)
  }
  const selInicial = e.seleccion_inicial ?? 1

  for (let sel = selInicial; sel <= e.selecciones; sel++) {
    const cola = sel === selInicial ? conPasto.slice(e.indice_inicial ?? 0) : [...conPasto]
    const pospuestos = new Set<string>()
    while (cola.length > 0) {
      const potrero = cola.shift() as PotreroCalendarioCerrado
      const dur = Math.round(potrero.tp_sel * 2)
      if (dur <= 0) continue
      if (t >= fin) {
        anotarRecortado(potrero.nombre)
        continue
      }
      const evento = eventoQueBloquea(eventos, potrero.potrero_id, mediosAInstante(t).fecha)
      if (evento) {
        if (!pospuestos.has(potrero.potrero_id)) {
          // Paso 3: bloqueado → al final de esta selección.
          pospuestos.add(potrero.potrero_id)
          cola.push(potrero)
        } else {
          registrarBloqueo(alertas, bloqueosVistos, potrero, evento)
        }
        continue
      }
      const recortado = t + dur > fin
      const durFinal = recortado ? fin - t : dur
      if (recortado) anotarRecortado(potrero.nombre)
      const entrada = mediosAInstante(t)
      periodos.push({
        potrero_id: potrero.potrero_id,
        version: e.version ?? 1,
        vigente: true,
        vuelta: null,
        numero_seleccion: sel,
        fecha_entrada: entrada.fecha,
        turno_entrada: entrada.turno,
        duracion_dias: durFinal / 2,
        tasa_aplicada: null,
        editado_manual: false,
        recortado,
      })
      t += durFinal
    }
  }

  if (recortados.length > 0) {
    const suma = conPasto.reduce((s, p) => s + p.tp_sel, 0)
    const al05 = alertaAL05({
      suma_tp_redondeados: suma,
      selecciones: e.selecciones,
      dias_requeridos: fechaADia(e.fecha_fin) - fechaADia(e.fecha_inicio) + 1 + diasReserva,
      recortados,
    })
    if (al05) alertas.push(al05)
  }
  return { periodos, alertas, recortados }
}

// ---------- CA-05 ----------

/**
 * CA-05 — Edición manual: cambia la duración (múltiplo de 0.5) del período `indice` de una lista
 * de períodos vigentes ordenada por entrada. El período queda editado_manual = true y los
 * posteriores se corren para quedar encadenados (entrada = salida del anterior).
 */
export function editarDuracion(periodos: PeriodoCalculado[], indice: number, nuevaDuracion: number): PeriodoCalculado[] {
  if (indice < 0 || indice >= periodos.length) throw new ErrorValidacion('el período no existe')
  if (nuevaDuracion < 0 || Math.abs(nuevaDuracion * 2 - Math.round(nuevaDuracion * 2)) > EPS) {
    throw new ErrorValidacion('la duración debe ser un múltiplo de 0.5')
  }
  const resultado = periodos.map((p) => ({ ...p }))
  resultado[indice].duracion_dias = nuevaDuracion
  resultado[indice].editado_manual = true
  for (let i = indice + 1; i < resultado.length; i++) {
    const entrada = salidaPeriodo(resultado[i - 1])
    resultado[i].fecha_entrada = entrada.fecha
    resultado[i].turno_entrada = entrada.turno
  }
  return resultado
}


// ---------- CA-06 ----------

/** Movimiento real abierto, tal como lo usa la replanificación (CA-06). */
export interface MovimientoAbiertoReplan {
  potrero_id: string
  entrada: Instante
  /** Período al que está vinculado (RG-01); null si es "no planificado". */
  periodo_pastoreo_id: string | null
}

interface BaseReplanificacion {
  /** Todos los períodos, con los reemplazados ya marcados como no vigentes. */
  periodos: PeriodoCalculado[]
  /** Instante donde empieza la generación nueva. */
  inicio: Instante
  /** Potrero ocupado: el del movimiento abierto o, si no hay, el del último período conservado. */
  ocupado: string | null
  /** Vuelta (plan abierto) o selección (plan cerrado) del potrero ocupado. */
  vuelta: number | null
  seleccion: number | null
}

/**
 * CA-06, pasos 1 y 2.
 * - Sin movimiento abierto: los períodos con entrada ≥ T dejan de estar vigentes; si uno contiene a
 *   T se conserva y la generación empieza a su salida.
 * - Con movimiento abierto (v1.1): la generación empieza exactamente en T (la salida prevista o
 *   elegida del potrero actual). Dejan de estar vigentes los períodos sin registrar posteriores al
 *   del movimiento abierto (su período vinculado o, si no tiene, su entrada real). Los anteriores
 *   sin registrar quedan vigentes: son los "salteados" (RG-01).
 */
function prepararReplanificacion(
  periodos: PeriodoCalculado[],
  T: Instante,
  movimiento: MovimientoAbiertoReplan | null,
  registrados: Set<string>,
): BaseReplanificacion {
  const tMedios = instanteAMedios(T)
  const registrado = (p: PeriodoCalculado) => p.id !== undefined && registrados.has(p.id)
  const vinculado = movimiento?.periodo_pastoreo_id
    ? (periodos.find((p) => p.id === movimiento.periodo_pastoreo_id) ?? null)
    : null
  const corte = movimiento ? (vinculado ? entradaMedios(vinculado) : instanteAMedios(movimiento.entrada)) : null

  const actualizados = periodos.map((p) => {
    if (!p.vigente || registrado(p)) return { ...p }
    const e = entradaMedios(p)
    // Con movimiento abierto manda el corte: los anteriores al vinculado quedan (salteados, RG-01)
    // aunque su entrada planificada sea posterior a T (discrepancias I-11).
    const reemplazado = corte === null ? e >= tMedios : vinculado ? e > corte : e >= corte
    return reemplazado ? { ...p, vigente: false } : { ...p }
  })

  let ultimo: PeriodoCalculado | null = null
  for (const p of actualizados) {
    if (p.vigente && (ultimo === null || entradaMedios(p) > entradaMedios(ultimo))) ultimo = p
  }

  if (movimiento) {
    const ref = vinculado ?? ultimo
    return {
      periodos: actualizados,
      inicio: T,
      ocupado: movimiento.potrero_id,
      vuelta: ref?.vuelta ?? null,
      seleccion: ref?.numero_seleccion ?? null,
    }
  }
  const inicioMedios = ultimo && salidaMedios(ultimo) > tMedios ? salidaMedios(ultimo) : tMedios
  return {
    periodos: actualizados,
    inicio: mediosAInstante(inicioMedios),
    ocupado: ultimo?.potrero_id ?? null,
    vuelta: ultimo?.vuelta ?? null,
    seleccion: ultimo?.numero_seleccion ?? null,
  }
}

export interface ResultadoReplanificacion {
  /** Períodos anteriores (vigentes y no vigentes) más los nuevos. */
  periodos: PeriodoCalculado[]
  /** Solo los períodos generados. */
  nuevos: PeriodoCalculado[]
  version_calendario: number
  alertas: Alerta[]
}

interface OpcionesReplanificacion {
  periodos: PeriodoCalculado[]
  /**
   * Instante T desde el que se replanifica. Con movimiento abierto es la salida prevista del
   * potrero actual (RG-01, `salida_prevista`) o la que elija el productor.
   */
  desde: Instante
  version_calendario: number
  /** Movimiento real abierto, si existe. */
  movimiento_abierto?: MovimientoAbiertoReplan | null
  /** Ids de los períodos ya vinculados a movimientos reales (RG-01). */
  periodos_registrados?: string[]
}

export interface ReplanificacionAbiertaEntrada
  extends Omit<CalendarioAbiertoEntrada, 'inicio' | 'indice_inicial' | 'vuelta_inicial' | 'version'>,
    OpcionesReplanificacion {}

/**
 * CA-06 — Replanificación de un plan abierto desde el instante T. Sirve también para cambiar la
 * cantidad de vueltas cortas a mitad de temporada (por ejemplo, por sequía): se pasa el nuevo
 * `vueltas_rapidas`.
 */
export function replanificarAbierto(e: ReplanificacionAbiertaEntrada): ResultadoReplanificacion {
  const base = prepararReplanificacion(e.periodos, e.desde, e.movimiento_abierto ?? null, new Set(e.periodos_registrados ?? []))
  const version = e.version_calendario + 1
  const pos = base.ocupado === null ? -1 : e.potreros.findIndex((p) => p.potrero_id === base.ocupado)
  let indice = pos + 1
  let vuelta = base.vuelta ?? 1
  if (pos >= 0 && indice >= e.potreros.length) {
    indice = 0
    vuelta += 1
  }
  const generado = generarCalendarioAbierto({ ...e, inicio: base.inicio, indice_inicial: indice, vuelta_inicial: vuelta, version })
  return {
    periodos: [...base.periodos, ...generado.periodos],
    nuevos: generado.periodos,
    version_calendario: version,
    alertas: generado.alertas,
  }
}

export interface ReplanificacionCerradaEntrada
  extends Omit<CalendarioCerradoEntrada, 'inicio' | 'indice_inicial' | 'seleccion_inicial' | 'version'>,
    OpcionesReplanificacion {}

/** CA-06 — Replanificación de un plan cerrado desde el instante T. */
export function replanificarCerrado(e: ReplanificacionCerradaEntrada): ResultadoReplanificacion & { recortados: string[] } {
  const base = prepararReplanificacion(e.periodos, e.desde, e.movimiento_abierto ?? null, new Set(e.periodos_registrados ?? []))
  const version = e.version_calendario + 1
  const conPasto = e.potreros.filter((p) => p.dat > EPS)
  const pos = base.ocupado === null ? -1 : conPasto.findIndex((p) => p.potrero_id === base.ocupado)
  let indice = pos + 1
  let seleccion = base.seleccion ?? 1
  if (pos >= 0 && indice >= conPasto.length) {
    indice = 0
    seleccion += 1
  }
  const generado = generarCalendarioCerrado({ ...e, inicio: base.inicio, indice_inicial: indice, seleccion_inicial: seleccion, version })
  return {
    periodos: [...base.periodos, ...generado.periodos],
    nuevos: generado.periodos,
    version_calendario: version,
    alertas: generado.alertas,
    recortados: generado.recortados,
  }
}

// ---------- Recuperación prevista sobre una línea de tiempo ----------

/** Un pastoreo, real o planificado, con su entrada y su salida. */
export interface Pastoreo {
  potrero_id: string
  entrada: Instante
  salida: Instante
}

/**
 * Recuperación prevista (PeriodoRecuperacion con origen `plan`): para dos pastoreos consecutivos
 * del mismo potrero, dias(salida_anterior, entrada_siguiente), contra el TR exigido que devuelve
 * `trDe` (PA-11 en plan abierto, PC-12 en plan cerrado). Emite AL-01 si no alcanza.
 */
export function recuperacionesPrevistas(
  pastoreos: Pastoreo[],
  trDe: (desde: Instante) => number | null,
  nombres: Record<string, string> = {},
): { recuperaciones: PeriodoRecuperacion[]; alertas: Alerta[] } {
  const recuperaciones: PeriodoRecuperacion[] = []
  const alertas: Alerta[] = []
  const ordenados = [...pastoreos].sort((a, b) => instanteAMedios(a.entrada) - instanteAMedios(b.entrada))
  const ultimo = new Map<string, Pastoreo>()
  for (const p of ordenados) {
    const previo = ultimo.get(p.potrero_id)
    if (previo) {
      const dias = diasEntre(previo.salida, p.entrada)
      const tr = trDe(previo.salida)
      const al01 = tr === null ? null : alertaAL01({ potrero_id: p.potrero_id, nombre: nombres[p.potrero_id] ?? p.potrero_id, recuperacion: dias, tr })
      if (al01) alertas.push(al01)
      recuperaciones.push({
        potrero_id: p.potrero_id,
        origen: 'plan',
        desde: previo.salida,
        hasta: p.entrada,
        dias,
        tr_exigido: tr,
        estado: al01 ? 'no_cumple' : 'cumple',
      })
    }
    ultimo.set(p.potrero_id, p)
  }
  return { recuperaciones, alertas }
}

// ---------- CA-07 ----------

/** Pastoreos ya ocurridos (movimientos cerrados) más la estadía actual hasta `salida`. */
function pastoreosReales(movimientos: MovimientoCalculado[], salida: Instante): { pastoreos: Pastoreo[]; abierto: MovimientoCalculado } {
  const abiertos = movimientos.filter((m) => m.fecha_salida === null)
  if (abiertos.length !== 1) throw new ErrorValidacion('para simular hace falta exactamente un movimiento abierto')
  const abierto = abiertos[0]
  const entradaAbierto: Instante = { fecha: abierto.fecha_entrada, turno: abierto.turno_entrada }
  if (instanteAMedios(salida) <= instanteAMedios(entradaAbierto)) {
    throw new ErrorValidacion('la salida tiene que ser posterior a la entrada del rodeo')
  }
  const pastoreos = movimientos.map<Pastoreo>((m) => ({
    potrero_id: m.potrero_id,
    entrada: { fecha: m.fecha_entrada, turno: m.turno_entrada },
    salida: m === abierto ? salida : { fecha: m.fecha_salida as Fecha, turno: m.turno_salida ?? 'AM' },
  }))
  return { pastoreos, abierto }
}

const aPastoreo = (p: PeriodoCalculado): Pastoreo => ({
  potrero_id: p.potrero_id,
  entrada: { fecha: p.fecha_entrada, turno: p.turno_entrada },
  salida: salidaPeriodo(p),
})

function opcionesDesdeMovimientos(movimientos: MovimientoCalculado[], abierto: MovimientoCalculado) {
  return {
    movimiento_abierto: {
      potrero_id: abierto.potrero_id,
      entrada: { fecha: abierto.fecha_entrada, turno: abierto.turno_entrada },
      periodo_pastoreo_id: abierto.periodo_pastoreo_id,
    },
    periodos_registrados: movimientos.map((m) => m.periodo_pastoreo_id).filter((id): id is string => id !== null),
  }
}

export interface SimulacionAbiertaEntrada
  extends Omit<ReplanificacionAbiertaEntrada, 'desde' | 'movimiento_abierto' | 'periodos_registrados'> {
  /** Movimientos reales del plan; exactamente uno abierto (el rodeo está en ese potrero). */
  movimientos: MovimientoCalculado[]
  /** Salida que se quiere probar para el potrero actual. */
  salida: Instante
  tr_min: number
  tr_max: number
}

export interface ResultadoSimulacionAbierta extends ResultadoReplanificacion {
  /** Descansos previstos: los pastoreos reales más el calendario nuevo (PA-11). */
  recuperaciones: PeriodoRecuperacion[]
  /** Salida del último potrero de la vuelta en curso. Null si no quedan potreros en esa vuelta. */
  fin_vuelta: Instante | null
}

/**
 * CA-07 — Simulación de la salida del potrero actual en un plan abierto: replanifica desde la
 * salida elegida (CA-06) sin guardar nada y muestra los descansos previstos de cada potrero y cuándo
 * termina la vuelta. AL-01 si algún descanso previsto no llega a su TR (PA-11).
 */
export function simularSalidaAbierto(e: SimulacionAbiertaEntrada): ResultadoSimulacionAbierta {
  const { pastoreos, abierto } = pastoreosReales(e.movimientos, e.salida)
  const r = replanificarAbierto({ ...e, desde: e.salida, ...opcionesDesdeMovimientos(e.movimientos, abierto) })
  const inicioLenta = inicioFaseLenta(r.periodos)
  const nombres = Object.fromEntries(e.potreros.map((p) => [p.potrero_id, p.nombre]))
  const previstas = recuperacionesPrevistas(
    [...pastoreos, ...r.nuevos.map(aPastoreo)],
    (desde) => trExigido(inicioLenta, desde, e.tr_min, e.tr_max),
    nombres,
  )
  const vueltaActual = r.nuevos[0]?.vuelta ?? null
  const deLaVuelta = r.nuevos.filter((p) => p.vuelta === vueltaActual)
  return {
    ...r,
    alertas: [...r.alertas, ...previstas.alertas],
    recuperaciones: previstas.recuperaciones,
    fin_vuelta: deLaVuelta.length > 0 ? salidaPeriodo(deLaVuelta[deLaVuelta.length - 1]) : null,
  }
}

export interface SimulacionCerradaEntrada
  extends Omit<ReplanificacionCerradaEntrada, 'desde' | 'movimiento_abierto' | 'periodos_registrados'> {
  /** Movimientos reales del plan; exactamente uno abierto. */
  movimientos: MovimientoCalculado[]
  /** Salida que se quiere probar para el potrero actual. */
  salida: Instante
  /** CM-06: EV del rodeo en una fecha. */
  ev_en_fecha: (fecha: Fecha) => number
  /** PC-12: descanso exigido entre selecciones. Opcional. */
  tr?: number | null
}

export interface UtilizacionSimulada {
  potrero_id: string
  /** PC-11 (DA): lo ya pastoreado más lo planificado. */
  demanda: number
  /** PC-11. Más de 100 = se come más pasto del que tiene el potrero. */
  utilizacion_pct: number | null
}

export interface ResultadoSimulacionCerrada extends ResultadoReplanificacion {
  /** Potreros recortados o que quedan sin entrar (AL-05). */
  recortados: string[]
  utilizaciones: UtilizacionSimulada[]
  /** PC-12: descansos entre selecciones, si se indicó `tr`. */
  recuperaciones: PeriodoRecuperacion[]
}

/**
 * CA-07 — Simulación de la salida del potrero actual en un plan cerrado: replanifica desde la
 * salida elegida (CA-06) sin guardar nada y muestra, por potrero, cuánto pasto se usa (PC-11) y
 * qué potreros quedan recortados o sin entrar (AL-05).
 */
export function simularSalidaCerrado(e: SimulacionCerradaEntrada): ResultadoSimulacionCerrada {
  const { pastoreos, abierto } = pastoreosReales(e.movimientos, e.salida)
  const r = replanificarCerrado({ ...e, desde: e.salida, ...opcionesDesdeMovimientos(e.movimientos, abierto) })
  const futuros = r.nuevos.map(aPastoreo)
  const demandaPorPotrero = new Map<string, number>()
  const sumar = (id: string, x: number) => demandaPorPotrero.set(id, (demandaPorPotrero.get(id) ?? 0) + x)
  for (const m of e.movimientos) {
    const salida = m === abierto ? e.salida : { fecha: m.fecha_salida as Fecha, turno: m.turno_salida ?? 'AM' }
    sumar(m.potrero_id, m.ev_rodeo * diasEntre({ fecha: m.fecha_entrada, turno: m.turno_entrada }, salida))
  }
  for (const p of r.nuevos) sumar(p.potrero_id, e.ev_en_fecha(p.fecha_entrada) * p.duracion_dias)
  const utilizaciones = e.potreros.map<UtilizacionSimulada>((p) => {
    const demanda = demandaPorPotrero.get(p.potrero_id) ?? 0
    return { potrero_id: p.potrero_id, demanda, utilizacion_pct: p.dat > EPS ? (demanda / p.dat) * 100 : null }
  })
  const tr = e.tr ?? null
  const nombres = Object.fromEntries(e.potreros.map((p) => [p.potrero_id, p.nombre]))
  const previstas = tr === null ? { recuperaciones: [], alertas: [] } : recuperacionesPrevistas([...pastoreos, ...futuros], () => tr, nombres)
  return {
    ...r,
    alertas: [...r.alertas, ...previstas.alertas],
    utilizaciones,
    recuperaciones: previstas.recuperaciones,
  }
}

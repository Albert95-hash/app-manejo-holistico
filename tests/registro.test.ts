// SPEC 7.5 — Registro: TC-50 a TC-53.
import { describe, expect, it } from 'vitest'
import {
  calcularPlanAbierto,
  calcularPlanCerrado,
  generarCalendarioCerrado,
  recuperacionesReales,
  replanificarAbierto,
  simularSalidaAbierto,
  simularSalidaCerrado,
  cosechaReal,
  desvio,
  diasReales,
  estadoPotrero,
  evRodeo,
  generarCalendarioAbierto,
  periodosSalteados,
  registrarEntrada,
  sumarDias,
  type Instante,
  type MovimientoCalculado,
} from '../src/motor'
import { ABIERTO, CERRADO, R1, cerca, potrerosA, potrerosC } from './datos'

// Plan de TC-28, con un id por período para poder vincular los movimientos.
const tabla = calcularPlanAbierto({ potreros: potrerosA, tr_min: ABIERTO.tr_min, tr_max: ABIERTO.tr_max })
const periodos = generarCalendarioAbierto({ potreros: tabla.filas, fecha_inicio: ABIERTO.inicio, fecha_fin: ABIERTO.fin }).periodos.map(
  (p, i) => ({ ...p, id: `periodo-${i + 1}` }),
)
const r1 = evRodeo(R1)
const entrar = (movs: MovimientoCalculado[], potrero_id: string, fecha: string) =>
  registrarEntrada(movs, periodos, { potrero_id, instante: { fecha, turno: 'AM' }, ev_rodeo: r1.ev, cabezas: r1.cabezas })

describe('7.5 Registro', () => {
  it('TC-50 (RG-01, RG-02, RG-03) discordia y después pitranto', () => {
    const paso1 = entrar([], 'discordia', '2026-11-01')
    expect(paso1.nuevo.periodo_pastoreo_id).toBe('periodo-1')
    const paso2 = entrar(paso1.movimientos, 'pitranto', '2026-11-10')
    const [discordia, pitranto] = paso2.movimientos
    expect([discordia.fecha_salida, discordia.turno_salida]).toEqual(['2026-11-10', 'AM'])
    expect(diasReales(discordia)).toBe(9)
    expect(desvio(discordia, periodos[0]).desvio_dias).toBe(1)
    expect(pitranto.periodo_pastoreo_id).toBe('periodo-2')
    expect(pitranto.fecha_salida).toBeNull()
    expect(desvio(pitranto, periodos[1], { fecha: '2026-11-12', turno: 'AM' }).desvio_entrada).toBe(1)
    expect(paso2.movimientos.filter((m) => m.fecha_salida === null)).toHaveLength(1)
    expect([paso2.salteados, paso2.fuera_de_orden]).toEqual([[], false])
    cerca(pitranto.ev_rodeo, 24.8, 'ev_rodeo copiado')
    expect(pitranto.cabezas).toBe(190)
  })

  it('TC-51 (RG-01) chacrita en vez de pitranto: se vincula a chacrita y pitranto queda salteado', () => {
    const paso1 = entrar([], 'discordia', '2026-11-01')
    const paso2 = entrar(paso1.movimientos, 'chacrita', '2026-11-09')
    expect(paso2.nuevo.periodo_pastoreo_id).toBe('periodo-3')
    expect(desvio(paso2.nuevo, periodos[2], { fecha: '2026-11-10', turno: 'AM' }).desvio_entrada).toBe(-5)
    expect(paso2.salteados.map((p) => [p.id, p.potrero_id])).toEqual([['periodo-2', 'pitranto']])
    expect(paso2.fuera_de_orden).toBe(true)
    expect(paso2.salida_prevista).toEqual({ fecha: '2026-11-17', turno: 'AM' })
    expect(periodosSalteados(paso2.movimientos, periodos).map((p) => p.id)).toEqual(['periodo-2'])
    // Un potrero sin período pendiente queda "no planificado".
    const paso3 = registrarEntrada(paso2.movimientos, periodos, {
      potrero_id: 'potrero nuevo',
      instante: { fecha: '2026-11-12', turno: 'AM' },
      ev_rodeo: r1.ev,
      cabezas: r1.cabezas,
    })
    expect([paso3.nuevo.periodo_pastoreo_id, paso3.fuera_de_orden, paso3.salida_prevista]).toEqual([null, true, null])
  })

  it('TC-52 (RG-05) R1, discordia (7 ha), 8 días reales', () => {
    const c = cosechaReal(r1.ev, 8, 7)
    cerca(c.da_cosechados, 198.4, 'DA_cosechados')
    cerca(c.da_ha_real, 28.34, 'DAha_real')
  })

  it('TC-53 (RG-06) discordia en recuperación y recuperado', () => {
    const salida: Instante = { fecha: '2026-11-09', turno: 'AM' }
    const movimientos: MovimientoCalculado[] = [
      { potrero_id: 'discordia', periodo_pastoreo_id: null, fecha_entrada: '2026-11-01', turno_entrada: 'AM', fecha_salida: salida.fecha, turno_salida: salida.turno, ev_rodeo: r1.ev, cabezas: r1.cabezas },
      { potrero_id: 'pitranto', periodo_pastoreo_id: null, fecha_entrada: salida.fecha, turno_entrada: salida.turno, fecha_salida: null, turno_salida: null, ev_rodeo: r1.ev, cabezas: r1.cabezas },
    ]
    const estado = (dias: number) =>
      estadoPotrero({
        potrero_id: 'discordia',
        ahora: sumarDias(salida, dias),
        plan: { tipo: 'abierto', potrero_ids: potrerosA.map((p) => p.potrero_id), tr_min: 60, tr_max: 120 },
        movimientos,
      })
    const a30 = estado(30)
    expect([a30.estado, a30.avance, a30.tr_vigente]).toEqual(['en_recuperacion', 0.5, 60])
    expect(estado(61).estado).toBe('recuperado')
  })
  it('TC-54 (RG-01, RG-04) el descanso de un potrero salteado sigue sumando', () => {
    // discordia se pastoreó del 2026-11-01 al 2026-11-09; en la vuelta 2 el rodeo la saltea.
    const mov = (potrero_id: string, e: string, s: string | null): MovimientoCalculado => ({
      potrero_id, periodo_pastoreo_id: null, fecha_entrada: e, turno_entrada: 'AM',
      fecha_salida: s, turno_salida: s ? 'AM' : null, ev_rodeo: r1.ev, cabezas: r1.cabezas,
    })
    const movimientos = [mov('discordia', '2026-11-01', '2026-11-09'), mov('pitranto', '2026-11-09', '2027-01-28'), mov('pitranto', '2027-01-28', null)]
    const r = recuperacionesReales(movimientos, { ahora: { fecha: '2027-02-10', turno: 'AM' } })
    const discordia = r.recuperaciones.find((x) => x.potrero_id === 'discordia')!
    expect([discordia.dias, discordia.estado]).toEqual([93, 'en_curso'])
  })

  it('TC-55 (CA-06) replanificar desde la salida prevista del potrero actual', () => {
    const paso1 = entrar([], 'discordia', '2026-11-01')
    const paso2 = entrar(paso1.movimientos, 'chacrita', '2026-11-09')
    const r = replanificarAbierto({
      potreros: tabla.filas,
      fecha_inicio: ABIERTO.inicio,
      fecha_fin: ABIERTO.fin,
      periodos,
      desde: paso2.salida_prevista!,
      version_calendario: 1,
      movimiento_abierto: { potrero_id: 'chacrita', entrada: { fecha: '2026-11-09', turno: 'AM' }, periodo_pastoreo_id: 'periodo-3' },
      periodos_registrados: ['periodo-1', 'periodo-3'],
    })
    expect(r.version_calendario).toBe(2)
    expect(r.nuevos.slice(0, 2).map((p) => [p.potrero_id, p.fecha_entrada, p.duracion_dias, p.vuelta, p.version])).toEqual([
      ['R.Ovejas 1', '2026-11-17', 7, 1, 2],
      ['P. Mosquetas', '2026-11-24', 8, 1, 2],
    ])
    // Pitranto sigue vigente (salteado); el R.Ovejas 1 del plan viejo se reemplaza.
    const vigentes = (id: string) => r.periodos.find((p) => p.id === id)?.vigente
    expect([vigentes('periodo-2'), vigentes('periodo-3'), vigentes('periodo-4')]).toEqual([true, true, false])
  })

  it('TC-56 (CA-07, PA-11) simular otra salida en plan abierto', () => {
    const paso1 = entrar([], 'discordia', '2026-11-01')
    const paso2 = entrar(paso1.movimientos, 'chacrita', '2026-11-09')
    const simular = (fecha: string) =>
      simularSalidaAbierto({
        potreros: tabla.filas,
        fecha_inicio: ABIERTO.inicio,
        fecha_fin: ABIERTO.fin,
        periodos,
        version_calendario: 1,
        movimientos: paso2.movimientos,
        salida: { fecha, turno: 'AM' },
        tr_min: 60,
        tr_max: 120,
      })
    const prevista = simular('2026-11-17')
    expect(prevista.fin_vuelta).toEqual({ fecha: '2027-01-23', turno: 'AM' })
    expect(prevista.recuperaciones.find((x) => x.potrero_id === 'discordia')?.dias).toBe(75)

    const tarde = simular('2026-11-20')
    expect([tarde.nuevos[0].potrero_id, tarde.nuevos[0].fecha_entrada]).toEqual(['R.Ovejas 1', '2026-11-20'])
    expect(tarde.fin_vuelta).toEqual({ fecha: '2027-01-26', turno: 'AM' })
    const rec = (id: string) => tarde.recuperaciones.find((x) => x.potrero_id === id)!
    expect([rec('discordia').dias, rec('discordia').tr_exigido, rec('discordia').estado]).toEqual([78, 60, 'cumple'])
    expect([rec('chacrita').dias, rec('chacrita').estado]).toEqual([93, 'cumple'])
    expect(tarde.alertas.filter((a) => a.id === 'AL-01')).toEqual([])
    // La simulación no modifica los datos de entrada.
    expect(periodos[3].vigente).toBe(true)
  })

  it('TC-57 (CA-07, PC-11, AL-05) simular otra salida en plan cerrado', () => {
    const filas = calcularPlanCerrado({ potreros: potrerosC, dias_plan: CERRADO.dias }).filas
    const per = generarCalendarioCerrado({ potreros: filas, fecha_inicio: CERRADO.inicio, fecha_fin: CERRADO.fin, selecciones: 1 }).periodos.map(
      (p, i) => ({ ...p, id: `c-${i + 1}` }),
    )
    const ent = registrarEntrada([], per, { potrero_id: '2', instante: { fecha: '2027-05-01', turno: 'AM' }, ev_rodeo: r1.ev, cabezas: r1.cabezas })
    expect(ent.salida_prevista).toEqual({ fecha: '2027-05-13', turno: 'AM' })
    const simular = (fecha: string) =>
      simularSalidaCerrado({
        potreros: filas,
        fecha_inicio: CERRADO.inicio,
        fecha_fin: CERRADO.fin,
        selecciones: 1,
        periodos: per,
        version_calendario: 1,
        movimientos: ent.movimientos,
        salida: { fecha, turno: 'AM' },
        ev_en_fecha: () => r1.ev,
      })
    const prevista = simular('2027-05-13')
    cerca(prevista.utilizaciones.find((u) => u.potrero_id === '2')?.utilizacion_pct, 18.48, 'utilización "2" con salida prevista')
    expect(prevista.recortados).toEqual(['16'])

    const tarde = simular('2027-05-20')
    cerca(tarde.utilizaciones.find((u) => u.potrero_id === '2')?.utilizacion_pct, 29.27, 'utilización "2" saliendo el 20/5')
    expect(tarde.recortados).toEqual(['15', '16'])
    expect(tarde.alertas.some((a) => a.id === 'AL-05')).toBe(true)
  })
})

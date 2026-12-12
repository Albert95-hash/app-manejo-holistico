// Mejoras v1.3 (SPEC 11): eventos del campo en el calendario, especies del rodeo en la ficha y
// contexto holístico del campo.
import { describe, expect, it } from 'vitest'
import { borrarCampo, crearCampo, crearCelula, crearPlanAbierto, guardarPotreroSimple } from '../../src/app/servicios/campos'
import { especiesEnFecha, leerContexto } from '../../src/app/servicios/contexto'
import { contarPalabras, guardarContextoHolistico, leerContextoHolistico, TOPE_PALABRAS_POR_DEFECTO } from '../../src/app/servicios/contextoHolistico'
import { borrarEvento, eventosEntre, fondoTrazo, guardarEvento, ORDEN_TIPOS, TIPOS_EVENTO } from '../../src/app/servicios/eventos'
import { resumenHoy } from '../../src/app/servicios/hoy'
import { completarEv, ESTADOS_BASE, estadosConocidos, guardarMes } from '../../src/app/servicios/rodeo'
import { exportarCopia, importarCopia, leerCopia, VERSION_COPIA } from '../../src/datos/copiaSeguridad'
import { cargarDatosIniciales } from '../../src/datos/datosIniciales'
import { vigentes } from '../../src/datos/registros'
import { baseNueva, relojDePrueba } from '../datos/ayuda'

async function campoConPlan() {
  const db = baseNueva()
  const reloj = relojDePrueba()
  await cargarDatosIniciales(db, reloj)
  const campo = await crearCampo(db, 'La Esperanza', reloj)
  const cel = await crearCelula(db, campo.id, { nombre: 'Célula 1', rodeo: 'Ovejas' }, reloj)
  for (const n of ['A', 'B']) await guardarPotreroSimple(db, { campo_id: campo.id, celula_id: cel.id, nombre: n, superficie_declarada_ha: 10 }, reloj)
  const plan = await crearPlanAbierto(db, cel.id, { nombre: 'Plan', fecha_inicio: '2026-12-15' }, reloj)
  const categorias = await vigentes(db.categorias)
  const idDe = (n: string) => categorias.find((c) => c.nombre === n)!.id
  return { db, reloj, campo, cel, plan, idDe, tabla: await vigentes(db.equivalencias) }
}

describe('eventos del campo', () => {
  it('se guardan, se editan y se borran; sin fecha de fin es de un solo día y sin nombre toma el del tipo', async () => {
    const { db, reloj, campo, cel } = await campoConPlan()
    const ev = await guardarEvento(
      db,
      campo.id,
      { tipo: 'servicio', titulo: ' ', fecha_desde: '2026-12-20', fecha_hasta: null, potrero_ids: [], bloquea_pastoreo: false, notas: '' },
      null,
      reloj,
    )
    expect(ev).toMatchObject({ titulo: 'Servicio', fecha_hasta: '2026-12-20', notas: null })
    await guardarEvento(db, campo.id, { tipo: 'servicio', titulo: 'Servicio toros', fecha_desde: '2026-12-20', fecha_hasta: '2027-02-15', potrero_ids: [], bloquea_pastoreo: false, notas: null }, ev.id, reloj)
    let ctx = (await leerContexto(db, cel.id))!
    expect(ctx.eventos.map((e) => [e.titulo, e.fecha_hasta])).toEqual([['Servicio toros', '2027-02-15']])
    expect(eventosEntre(ctx.eventos, '2027-03-01', '2027-04-01')).toEqual([])
    await borrarEvento(db, ev.id, reloj)
    ctx = (await leerContexto(db, cel.id))!
    expect(ctx.eventos).toEqual([])
  })

  it('rechaza un fin anterior al inicio', async () => {
    const { db, reloj, campo } = await campoConPlan()
    await expect(
      guardarEvento(db, campo.id, { tipo: 'esquila', titulo: '', fecha_desde: '2027-01-10', fecha_hasta: '2027-01-05', potrero_ids: [], bloquea_pastoreo: false, notas: null }, null, reloj),
    ).rejects.toThrow('anterior')
  })

  it('CA-04 / RG-06: un evento que bloquea un potrero lo deja bloqueado en Hoy; el resto no cambia', async () => {
    const { db, reloj, campo, cel } = await campoConPlan()
    let ctx = (await leerContexto(db, cel.id))!
    const a = ctx.filas.find((f) => f.potrero.nombre === 'A')!.potrero.id
    await guardarEvento(db, campo.id, { tipo: 'potrero_no_disponible', titulo: 'Inundado', fecha_desde: '2026-12-01', fecha_hasta: '2027-06-30', potrero_ids: [a], bloquea_pastoreo: true, notas: null }, null, reloj)
    ctx = (await leerContexto(db, cel.id))!
    const r = resumenHoy(ctx, { fecha: '2026-12-15', turno: 'AM' })
    expect(r.estados.find((e) => e.nombre === 'A')?.estado).toBe('bloqueado')
    expect(r.estados.find((e) => e.nombre === 'B')?.estado).not.toBe('bloqueado')
  })

  it('cada tipo tiene un trazo distinto, incluida la marcación', () => {
    expect(ORDEN_TIPOS).toContain('marcacion')
    const trazos = ORDEN_TIPOS.map((t) => TIPOS_EVENTO[t].trazo.join(','))
    expect(new Set(trazos).size).toBe(ORDEN_TIPOS.length)
    expect(fondoTrazo(TIPOS_EVENTO.servicio)).toBe('repeating-linear-gradient(to bottom, #b0408a 0px 8px, transparent 8px 13px)')
  })
})

describe('rodeo en la ficha', () => {
  it('especies del mes que rige (CM-06)', async () => {
    const { db, reloj, cel, plan, idDe, tabla } = await campoConPlan()
    const ovejas = completarEv(tabla, { categoria_id: idDe('OV madre'), estado_fisiologico: 'mantenimiento', cantidad: 120, peso_promedio_kg: 40, ev_unitario: null, ev_manual: false })
    const vacas = completarEv(tabla, { categoria_id: idDe('Vaca c/cría'), estado_fisiologico: 'mantenimiento', cantidad: 10, peso_promedio_kg: 450, ev_unitario: 1, ev_manual: true })
    await guardarMes(db, plan.id, '2026-12', [ovejas], {}, reloj)
    await guardarMes(db, plan.id, '2027-02', [ovejas, vacas], {}, reloj)
    const ctx = (await leerContexto(db, cel.id))!
    expect(especiesEnFecha(ctx, '2027-01-20')).toEqual(['ovino'])
    expect(especiesEnFecha(ctx, '2027-03-05').sort()).toEqual(['bovino', 'ovino'])
  })

  it('estados fisiológicos sugeridos: la lista del autor, sin repetir los de la tabla', () => {
    expect(ESTADOS_BASE).toEqual(['mantenimiento', 'preñada', 'parida', 'crecimiento', 'terminación'])
    expect(estadosConocidos([{ estado_fisiologico: 'Mantenimiento' }, { estado_fisiologico: 'lactancia' }])).toEqual([...ESTADOS_BASE, 'lactancia'])
  })
})

describe('contexto holístico', () => {
  it('cuenta palabras sin contar signos sueltos', () => {
    expect(contarPalabras('  Producir carne — y lana,  regenerando el suelo. ')).toBe(7)
    expect(contarPalabras('')).toBe(0)
  })

  it('se crea la primera vez, se modifica después y se borra con el campo', async () => {
    const { db, reloj, campo } = await campoConPlan()
    expect(await leerContextoHolistico(db, campo.id)).toBeNull()
    await guardarContextoHolistico(db, campo.id, { proposito: 'Producir regenerando' }, reloj)
    await guardarContextoHolistico(db, campo.id, { calidad_de_vida: 'Tiempo para la familia', revisado_el: '2026-12-10' }, reloj)
    expect(await leerContextoHolistico(db, campo.id)).toMatchObject({
      proposito: 'Producir regenerando',
      calidad_de_vida: 'Tiempo para la familia',
      tope_palabras_proposito: TOPE_PALABRAS_POR_DEFECTO,
      revisado_el: '2026-12-10',
    })
    expect(await db.contextos.count()).toBe(1)
    await expect(guardarContextoHolistico(db, campo.id, { tope_palabras_proposito: 2 }, reloj)).rejects.toThrow('entre 5 y 500')
    await borrarCampo(db, campo.id, reloj)
    expect(await leerContextoHolistico(db, campo.id)).toBeNull()
  })

  it('viaja en la copia de seguridad (versión 2) y una copia de la versión 1 se sigue leyendo', async () => {
    const { db, reloj, campo } = await campoConPlan()
    await guardarContextoHolistico(db, campo.id, { proposito: 'Dejar la tierra mejor' }, reloj)
    const copia = leerCopia(await exportarCopia(db, reloj))
    expect(VERSION_COPIA).toBe(2)
    const otro = baseNueva()
    await importarCopia(otro, copia)
    expect((await leerContextoHolistico(otro, campo.id))?.proposito).toBe('Dejar la tierra mejor')
    const vieja = leerCopia(JSON.stringify({ formato: 'holos-copia', version: 1, exportada_en: '', tablas: { campos: [] } }))
    expect(vieja.tablas.contextos).toEqual([])
  })
})

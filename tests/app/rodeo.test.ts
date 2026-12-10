// Composición del rodeo (SPEC 3.2 paso 3; CM-04, CM-05, CM-06) y tabla de equivalencias EV.
import { describe, expect, it } from 'vitest'
import { crearCampo, crearCelula, crearPlanAbierto, guardarPotreroSimple } from '../../src/app/servicios/campos'
import { leerContexto, rodeoEnFecha } from '../../src/app/servicios/contexto'
import {
  completarEv,
  corregirEv,
  crearCategoria,
  exportarEquivalenciasCSV,
  filasDelMes,
  guardarEquivalencia,
  guardarMes,
  igualarAlAnterior,
  importarEquivalenciasCSV,
  mesesDelPlan,
  totalesMes,
  type FilaEditable,
} from '../../src/app/servicios/rodeo'
import { cargarDatosIniciales } from '../../src/datos/datosIniciales'
import { vigentes } from '../../src/datos/registros'
import { baseNueva, relojDePrueba } from '../datos/ayuda'

async function planNuevo() {
  const db = baseNueva()
  const reloj = relojDePrueba()
  await cargarDatosIniciales(db, reloj)
  const campo = await crearCampo(db, 'La Esperanza', reloj)
  const cel = await crearCelula(db, campo.id, { nombre: 'Célula 1', rodeo: 'Ovejas' }, reloj)
  for (const n of ['A', 'B']) await guardarPotreroSimple(db, { campo_id: campo.id, celula_id: cel.id, nombre: n, superficie_declarada_ha: 10 }, reloj)
  const plan = await crearPlanAbierto(db, cel.id, { nombre: 'Plan', fecha_inicio: '2026-12-15' }, reloj)
  const categorias = await vigentes(db.categorias)
  const idDe = (n: string) => categorias.find((c) => c.nombre === n)!.id
  const tabla = await vigentes(db.equivalencias)
  return { db, reloj, cel, plan, idDe, tabla }
}

describe('composición del rodeo', () => {
  it('meses del plan: de diciembre a junio para 180 días desde el 15/12', async () => {
    expect(mesesDelPlan({ fecha_inicio: '2026-12-15', fecha_fin: '2027-06-12' })).toEqual([
      '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06',
    ])
  })

  it('CM-04: el EV unitario sale de la tabla (TC-12) y sin fila queda manual (TC-13)', async () => {
    const { idDe, tabla } = await planNuevo()
    const base: FilaEditable = { categoria_id: idDe('OV madre'), estado_fisiologico: 'mantenimiento', cantidad: 120, peso_promedio_kg: 40, ev_unitario: null, ev_manual: false }
    expect(completarEv(tabla, base)).toMatchObject({ ev_unitario: 0.16, ev_manual: false })
    expect(completarEv(tabla, { ...base, peso_promedio_kg: 60 })).toMatchObject({ ev_unitario: null, ev_manual: true })
    // Corrección a mano: se respeta aunque cambie el peso; vacío vuelve a la tabla.
    const manual = corregirEv(tabla, base, 0.2)
    expect(completarEv(tabla, { ...manual, peso_promedio_kg: 42 }).ev_unitario).toBe(0.2)
    expect(corregirEv(tabla, manual, null)).toMatchObject({ ev_unitario: 0.16, ev_manual: false })
  })

  it('CM-05 y CM-06: un mes cargado rige para los siguientes hasta que otro mes cambie', async () => {
    const { db, reloj, cel, plan, idDe, tabla } = await planNuevo()
    const madres: FilaEditable = completarEv(tabla, { categoria_id: idDe('OV madre'), estado_fisiologico: 'mantenimiento', cantidad: 120, peso_promedio_kg: 40, ev_unitario: null, ev_manual: false })
    const corderos: FilaEditable = completarEv(tabla, { categoria_id: idDe('Cordero'), estado_fisiologico: 'mantenimiento', cantidad: 70, peso_promedio_kg: 10, ev_unitario: null, ev_manual: false })
    await guardarMes(db, plan.id, '2026-12', [madres, corderos], {}, reloj)
    let ctx = (await leerContexto(db, cel.id))!
    expect(totalesMes(filasDelMes(ctx.composicion, '2026-12').filas)).toMatchObject({ cabezas: 190 })
    expect(rodeoEnFecha(ctx, '2027-03-10').ev).toBeCloseTo(24.8, 2) // TC-05

    // Marzo: se venden 20 madres. Febrero sigue con diciembre; abril en adelante con marzo.
    const marzo = filasDelMes(ctx.composicion, '2027-03')
    expect(marzo).toMatchObject({ propio: false, mes_origen: '2026-12' })
    marzo.filas[0] = { ...marzo.filas[0], cantidad: 100 }
    await guardarMes(db, plan.id, '2027-03', marzo.filas, {}, reloj)
    ctx = (await leerContexto(db, cel.id))!
    expect(rodeoEnFecha(ctx, '2027-02-10').cabezas).toBe(190)
    expect(rodeoEnFecha(ctx, '2027-05-10').cabezas).toBe(170)

    // Diciembre aplicado hasta el fin borra marzo; igualar al anterior también lo quita.
    await guardarMes(db, plan.id, '2026-12', filasDelMes(ctx.composicion, '2026-12').filas, { hastaElFin: true }, reloj)
    ctx = (await leerContexto(db, cel.id))!
    expect(rodeoEnFecha(ctx, '2027-05-10').cabezas).toBe(190)
    await expect(igualarAlAnterior(db, plan.id, '2026-12', reloj)).rejects.toThrow(/mes anterior/)
  })

  it('no guarda filas sin EV, sin categoría o con cantidades inválidas', async () => {
    const { db, reloj, plan, idDe, tabla } = await planNuevo()
    const sinEv = completarEv(tabla, { categoria_id: idDe('Vaca c/cría'), estado_fisiologico: 'lactancia', cantidad: 50, peso_promedio_kg: 450, ev_unitario: null, ev_manual: false })
    await expect(guardarMes(db, plan.id, '2026-12', [sinEv], {}, reloj)).rejects.toThrow(/EV a mano/)
    await expect(guardarMes(db, plan.id, '2026-12', [{ ...sinEv, ev_unitario: 1.1, cantidad: 2.5 }], {}, reloj)).rejects.toThrow(/entero/)
    await guardarMes(db, plan.id, '2026-12', [{ ...sinEv, ev_unitario: 1.1 }], {}, reloj)
  })
})

describe('tabla de equivalencias', () => {
  it('agrega filas, rechaza superposiciones y exporta un CSV que se vuelve a importar', async () => {
    const { db, reloj, idDe } = await planNuevo()
    const vaca = idDe('Vaca c/cría')
    await guardarEquivalencia(db, { categoria_id: vaca, estado_fisiologico: 'lactancia', peso_min_kg: 400, peso_max_kg: 500, ev: 1.17, fuente: 'propia' }, reloj)
    await expect(
      guardarEquivalencia(db, { categoria_id: vaca, estado_fisiologico: 'Lactancia', peso_min_kg: 450, peso_max_kg: 550, ev: 1.3, fuente: null }, reloj),
    ).rejects.toThrow(/superpone/)
    await guardarEquivalencia(db, { categoria_id: vaca, estado_fisiologico: 'lactancia', peso_min_kg: 500, peso_max_kg: 600, ev: 1.3, fuente: null }, reloj)
    const cat = await crearCategoria(db, 'Vaquillona', 'bovino', reloj)
    await expect(crearCategoria(db, 'vaquillona', 'bovino', reloj)).rejects.toThrow(/ya hay/)
    await guardarEquivalencia(db, { categoria_id: cat.id, estado_fisiologico: 'mantenimiento', peso_min_kg: 250, peso_max_kg: 350, ev: 0.7, fuente: null }, reloj)

    const csv = await exportarEquivalenciasCSV(db)
    expect(csv).toContain('Vaca c/cría;lactancia;400;500;1,17;propia')
    const otra = baseNueva()
    await cargarDatosIniciales(otra, reloj)
    await crearCategoria(otra, 'Vaquillona', 'bovino', reloj)
    const lectura = await importarEquivalenciasCSV(otra, csv, reloj)
    expect(lectura.errores).toEqual([])
    expect(lectura.validas).toHaveLength(5)
  })
})

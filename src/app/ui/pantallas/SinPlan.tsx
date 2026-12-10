// La célula elegida todavía no tiene plan: se crea uno (necesita al menos 2 potreros, PA).
import { useHolos } from '../estado'
import { NuevoPlan } from './Campos'

export function SinPlan({ irACampos }: { irACampos: () => void }) {
  const { campos, celulaId } = useHolos()
  const campo = campos.find((c) => c.celulas.some((x) => x.celula.id === celulaId))
  const cel = campo?.celulas.find((x) => x.celula.id === celulaId)

  if (!campo || !cel) {
    return (
      <section className="panel seccion" style={{ maxWidth: 720, margin: '24px auto' }}>
        <h2>Falta una célula</h2>
        <p>Este campo todavía no tiene células. Creá una (con su rodeo) y asignale potreros para armar el plan.</p>
        <button className="boton boton-principal boton-grande" onClick={irACampos}>
          Ir a Campos
        </button>
      </section>
    )
  }
  return (
    <section className="panel seccion" style={{ maxWidth: 720, margin: '24px auto' }}>
      <h2>
        {campo.campo.nombre} · {cel.celula.nombre}
        {cel.rodeo && ` · rodeo ${cel.rodeo.nombre}`}
      </h2>
      <p>Esta célula todavía no tiene plan de pastoreo.</p>
      {cel.potreros < 2 ? (
        <>
          <p className="secundario">
            Tiene {cel.potreros} {cel.potreros === 1 ? 'potrero' : 'potreros'}. Para armar un plan hacen falta al menos 2: agregalos en Campos.
          </p>
          <button className="boton boton-principal boton-grande" onClick={irACampos}>
            Agregar potreros
          </button>
        </>
      ) : (
        <NuevoPlan celulaId={cel.celula.id} />
      )}
    </section>
  )
}

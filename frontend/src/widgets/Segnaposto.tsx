// Card segnaposto per KPI non ancora disponibili: owner ed endpoint previsto.
export default function Segnaposto({ owner, nota }: { owner: string; nota: string }) {
  return (
    <div className="segnaposto">
      <span className="badge-arrivo">in arrivo</span>
      <p>{nota}</p>
      <p className="tenue">a cura di {owner}</p>
    </div>
  )
}
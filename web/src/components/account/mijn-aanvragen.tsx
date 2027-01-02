import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { haalMijnAanvragen, haalPremieKeuzes, vraagPremieAan } from '@/lib/server/premie-aanvragen'

export function MijnAanvragen() {
  const keuzes = useQuery({ queryKey: ['premie-keuzes'], queryFn: () => haalPremieKeuzes() })
  const aanvragen = useQuery({ queryKey: ['mijn-aanvragen'], queryFn: () => haalMijnAanvragen() })
  const [premiumId, setPremiumId] = useState('')
  const [fout, setFout] = useState('')

  async function aanvragenKlik() {
    setFout('')
    try {
      await vraagPremieAan({ data: Number(premiumId) })
      setPremiumId('')
      await aanvragen.refetch()
    } catch {
      setFout('Aanvragen is mislukt.')
    }
  }

  return (
    <section className="mt-4 rounded-[4px] border border-line bg-paper p-5">
      <h2 className="font-slab text-lg font-bold text-ink">Mijn premieaanvragen</h2>

      <select
        value={premiumId}
        onChange={(e) => setPremiumId(e.target.value)}
        aria-label="Kies een premie"
        className="mt-3 w-full rounded-[4px] border border-line bg-white px-3 py-2 text-sm text-ink"
      >
        <option value="">Kies een premie...</option>
        {keuzes.data?.map((p) => (
          <option key={p.id} value={p.id}>
            {p.land}: {p.soort}, {p.bedrijf}, {p.valuta} {p.bedrag.toFixed(2)}
          </option>
        ))}
      </select>
      <Button type="button" onClick={aanvragenKlik} disabled={!premiumId} className="mt-3 bg-stamp-dark hover:bg-stamp-dark/90">
        Premie aanvragen
      </Button>
      {fout && <p className="mt-2 text-sm text-red-600">{fout}</p>}

      {aanvragen.data?.length === 0 && <p className="mt-3 text-sm text-ink-soft">Je hebt nog niets aangevraagd.</p>}
      <ul className="mt-3 space-y-2 text-sm text-ink">
        {aanvragen.data?.map((a) => (
          <li key={a.id} className="rounded-[4px] border border-line bg-white p-3">
            {a.soort}verzekering bij {a.bedrijf}: {a.valuta} {a.bedrag.toFixed(2)} per maand
          </li>
        ))}
      </ul>
    </section>
  )
}

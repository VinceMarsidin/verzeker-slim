import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { bewaarMijnVerzekeringen, haalMijnVerzekeringen } from '@/lib/server/mijn-verzekeringen'

const SOORTEN = [
  { id: 'motor', label: 'Motorverzekering' },
  { id: 'reis', label: 'Reisverzekering' },
  { id: 'woon', label: 'Woonverzekering' },
  { id: 'leven', label: 'Levensverzekering' },
] as const

type Soort = (typeof SOORTEN)[number]['id']

export function MijnVerzekeringen() {
  const [gekozen, setGekozen] = useState<Soort[]>([])
  const [geladen, setGeladen] = useState(false)
  const [melding, setMelding] = useState('')
  const [advies, setAdvies] = useState('')
  const [bezig, setBezig] = useState(false)

  useEffect(() => {
    haalMijnVerzekeringen()
      .then((soorten) => {
        setGekozen(soorten as Soort[])
        setGeladen(true)
      })
      .catch(() => setMelding('Laden is mislukt.'))
  }, [])

  function wissel(soort: Soort) {
    setMelding('')
    setAdvies('')
    setGekozen((oud) => (oud.includes(soort) ? oud.filter((s) => s !== soort) : [...oud, soort]))
  }

  async function bewaar() {
    try {
      await bewaarMijnVerzekeringen({ data: gekozen })
      setMelding('Opgeslagen.')
    } catch {
      setMelding('Opslaan is mislukt.')
    }
  }

  async function vraagAdvies() {
    setBezig(true)
    try {
      const res = await fetch('http://localhost:8000/aanbeveling', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ soorten: gekozen }),
      })
      if (!res.ok) throw new Error()
      const data = (await res.json()) as { antwoord: string }
      setAdvies(data.antwoord)
    } catch {
      setAdvies('De AI-bot is niet bereikbaar. Draait het Python-programma?')
    } finally {
      setBezig(false)
    }
  }

  return (
    <section className="mt-4 rounded-[4px] border border-line bg-paper p-5">
      <h2 className="font-slab text-lg font-bold text-ink">Mijn verzekeringen</h2>
      <p className="mt-1 text-sm text-ink-soft">Vink aan welke verzekeringen je al hebt.</p>
      <div className="mt-3 space-y-2">
        {SOORTEN.map((s) => (
          <label key={s.id} className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={gekozen.includes(s.id)} onChange={() => wissel(s.id)} />
            {s.label}
          </label>
        ))}
      </div>
      <Button type="button" onClick={bewaar} disabled={!geladen} className="mt-4 bg-stamp-dark hover:bg-stamp-dark/90">
        Opslaan
      </Button>
      <Button type="button" variant="outline" onClick={vraagAdvies} disabled={!geladen || bezig} className="ml-2 mt-4">
        {bezig ? 'Bezig...' : 'Geef mij advies'}
      </Button>
      {advies && <p className="mt-3 whitespace-pre-line text-sm text-ink">{advies}</p>}
      {melding && <p className="mt-2 text-sm text-ink-soft">{melding}</p>}
    </section>
  )
}

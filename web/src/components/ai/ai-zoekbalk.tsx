import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { authClient } from '@/lib/auth-client'
import { bewaarMijnVerzekeringen, haalMijnVerzekeringen } from '@/lib/server/mijn-verzekeringen'

const BOT_URL = 'http://localhost:8000'
const SOORTEN = ['motor', 'reis', 'woon', 'leven']

export function AiZoekbalk() {
  const [vraag, setVraag] = useState('')
  const [antwoord, setAntwoord] = useState('')
  const [bezig, setBezig] = useState(false)
  const [open, setOpen] = useState(false) // staan de vinkjes open?
  const [gekozen, setGekozen] = useState<string[]>([])

  const { data: session } = authClient.useSession()
  const userId = session?.user.id
  const [melding, setMelding] = useState('')

  // Opgeslagen vinkjes ophalen als het paneel opengaat
  useEffect(() => {
    setMelding('')
    setGekozen([])
    if (!open || !userId) return
    haalMijnVerzekeringen()
      .then(setGekozen)
      .catch(() => setMelding('Laden is mislukt.'))
  }, [open, userId])

  async function bewaar() {
    try {
      await bewaarMijnVerzekeringen({ data: gekozen as ('motor' | 'reis' | 'woon' | 'leven')[] })
      setMelding('Opgeslagen op je profiel.')
    } catch {
      setMelding('Opslaan is mislukt.')
    }
  }

  function wissel(soort: string) {
    setMelding('')
    setGekozen((oud) => (oud.includes(soort) ? oud.filter((s) => s !== soort) : [...oud, soort]))
  }

  async function zoek(e: React.FormEvent) {
    e.preventDefault()
    // Vinkjes open = advies vragen, anders een gewone vraag
    if (!open && !vraag.trim()) return
    setBezig(true)
    try {
      const res = await fetch(`${BOT_URL}/${open ? 'aanbeveling' : 'chat'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(open ? { soorten: gekozen } : { bericht: vraag }),
      })
      if (!res.ok) throw new Error()
      const data = (await res.json()) as { antwoord: string }
      setAntwoord(data.antwoord)
    } catch {
      setAntwoord('De AI-bot is niet bereikbaar. Draait het Python-programma?')
    } finally {
      setBezig(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-8 pt-6">
      <form onSubmit={zoek} className="flex gap-2">
        <input
          value={vraag}
          onChange={(e) => setVraag(e.target.value)}
          placeholder="Vraag de bot, bijv. goedkoopste autoverzekering in Suriname"
          className="flex-1 rounded-[4px] border border-line bg-white px-4 py-2 text-sm text-ink"
        />
        <Button type="submit" disabled={bezig} className="bg-stamp-dark hover:bg-stamp-dark/90">
          {bezig ? 'Zoeken...' : 'Search'}
        </Button>
        <Button
          type="button"
          variant="outline"
          aria-label="Mijn verzekeringen aanvinken"
          aria-expanded={open}
          onClick={() => {
            setOpen(!open)
            setAntwoord('')
          }}
        >
          {open ? '×' : '+'}
        </Button>
      </form>
      {open && (
        <fieldset className="mt-3 flex flex-wrap gap-4 rounded-[4px] border border-line bg-white p-4 text-sm text-ink">
          <legend className="px-1">Welke verzekeringen heb je al? Klik daarna op Search.</legend>
          {SOORTEN.map((soort) => (
            <label key={soort} className="flex items-center gap-2 capitalize">
              <input type="checkbox" checked={gekozen.includes(soort)} onChange={() => wissel(soort)} />
              {soort}
            </label>
          ))}
          {userId ? (
            <Button type="button" variant="outline" size="sm" onClick={bewaar}>
              Opslaan
            </Button>
          ) : (
            <span className="text-ink-soft">Log in om je keuze op te slaan.</span>
          )}
          {melding && <span className="text-ink-soft">{melding}</span>}
        </fieldset>
      )}
      {antwoord && (
        <p className="mt-3 whitespace-pre-line rounded-[4px] border border-line bg-white p-4 text-sm text-ink">
          {antwoord}
        </p>
      )}
    </div>
  )
}

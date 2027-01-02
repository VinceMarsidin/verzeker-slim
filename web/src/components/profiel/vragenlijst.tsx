import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'

import { Button } from '@/components/ui/button'
import { bewaarMijnProfiel } from '@/lib/server/profiel'
import {
  INTERESSE_OPTIES,
  LEGE_PROFIEL,
  POLIS_OPTIES,
  REIS_OPTIES,
  WOON_OPTIES,
  type Verzekeringsprofiel,
} from '@/lib/validators/verzekeringsprofiel.schema'

interface VragenlijstProps {
  initieel?: Verzekeringsprofiel | null
  /** Tekst van de opslaan-knop. */
  opslaanLabel?: string
  onKlaar: () => void
  /** Als gezet, wordt er een "Overslaan"-knop getoond. */
  onOverslaan?: () => void
}

function Chip({
  actief,
  onClick,
  children,
  type = 'checkbox',
}: {
  actief: boolean
  onClick: () => void
  children: React.ReactNode
  type?: 'checkbox' | 'radio'
}) {
  return (
    <button
      type="button"
      role={type}
      aria-checked={actief}
      onClick={onClick}
      className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
        actief
          ? 'border-stamp-dark bg-stamp-dark text-white'
          : 'border-line bg-paper text-ink hover:border-stamp-dark'
      }`}
    >
      {children}
    </button>
  )
}

function Vraag({ titel, children }: { titel: string; children: React.ReactNode }) {
  return (
    <fieldset className="mt-6 first:mt-0">
      <legend className="font-slab text-[15px] font-bold text-ink">{titel}</legend>
      <div className="mt-2.5 flex flex-wrap gap-2">{children}</div>
    </fieldset>
  )
}

export function Vragenlijst({ initieel, opslaanLabel = 'Opslaan', onKlaar, onOverslaan }: VragenlijstProps) {
  const queryClient = useQueryClient()
  const [profiel, setProfiel] = useState<Verzekeringsprofiel>(initieel ?? LEGE_PROFIEL)
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)

  // Opnieuw op dezelfde keuze klikken zet de vraag terug op "niet beantwoord".
  function kies<K extends keyof Verzekeringsprofiel>(key: K, waarde: Verzekeringsprofiel[K]) {
    setProfiel((p) => ({ ...p, [key]: p[key] === waarde ? null : waarde }))
  }

  function wissel(key: 'huidigePolissen' | 'interesses', waarde: string) {
    setProfiel((p) => {
      const huidig = (p[key] ?? []) as string[]
      let nieuw = huidig.includes(waarde) ? huidig.filter((w) => w !== waarde) : [...huidig, waarde]
      // "Geen" sluit andere polissen uit, en andersom.
      if (key === 'huidigePolissen') {
        if (waarde === 'geen' && nieuw.includes('geen')) nieuw = ['geen']
        else nieuw = nieuw.filter((w) => w !== 'geen')
      }
      return { ...p, [key]: nieuw.length ? nieuw : null } as Verzekeringsprofiel
    })
  }

  async function opslaan() {
    setBezig(true)
    setFout(null)
    try {
      await bewaarMijnProfiel({ data: profiel })
      await queryClient.invalidateQueries({ queryKey: ['suggesties'] })
      onKlaar()
    } catch {
      setFout('Opslaan is niet gelukt. Probeer het opnieuw.')
    } finally {
      setBezig(false)
    }
  }

  const polissen = profiel.huidigePolissen ?? []
  const interesses = profiel.interesses ?? []

  return (
    <div>
      <Vraag titel="Welke verzekeringen heb je nu?">
        {POLIS_OPTIES.map((o) => (
          <Chip key={o.value} actief={polissen.includes(o.value)} onClick={() => wissel('huidigePolissen', o.value)}>
            {o.label}
          </Chip>
        ))}
      </Vraag>

      <Vraag titel="Heb je een voertuig?">
        <Chip type="radio" actief={profiel.heeftVoertuig === true} onClick={() => kies('heeftVoertuig', true)}>
          Ja
        </Chip>
        <Chip type="radio" actief={profiel.heeftVoertuig === false} onClick={() => kies('heeftVoertuig', false)}>
          Nee
        </Chip>
      </Vraag>

      <Vraag titel="Bezit of huur je een huis?">
        {WOON_OPTIES.map((o) => (
          <Chip key={o.value} type="radio" actief={profiel.woonsituatie === o.value} onClick={() => kies('woonsituatie', o.value)}>
            {o.label}
          </Chip>
        ))}
      </Vraag>

      <Vraag titel="Reis je regelmatig naar het buitenland?">
        {REIS_OPTIES.map((o) => (
          <Chip key={o.value} type="radio" actief={profiel.reistBuitenland === o.value} onClick={() => kies('reistBuitenland', o.value)}>
            {o.label}
          </Chip>
        ))}
      </Vraag>

      <Vraag titel="Welke verzekeringen interesseren je?">
        {INTERESSE_OPTIES.map((o) => (
          <Chip key={o.value} actief={interesses.includes(o.value)} onClick={() => wissel('interesses', o.value)}>
            {o.label}
          </Chip>
        ))}
      </Vraag>

      <p className="mt-5 text-xs text-ink-soft">
        Alle vragen zijn optioneel. Wat je niet invult, laten we onbekend.
      </p>

      {fout && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {fout}
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-3">
        <Button
          type="button"
          onClick={opslaan}
          disabled={bezig}
          className="bg-stamp-dark px-6 font-semibold hover:bg-stamp-dark/90"
        >
          {bezig && <Loader2 className="h-4 w-4 animate-spin" />}
          {opslaanLabel}
        </Button>
        {onOverslaan && (
          <Button type="button" variant="outline" onClick={onOverslaan} disabled={bezig}>
            Overslaan
          </Button>
        )}
      </div>
    </div>
  )
}

import { useState, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Loader2, Sparkles, SendHorizontal } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { QuoteCard } from '@/components/vergelijkingen/quote-card'
import { aiZoekFn } from '@/lib/server/ai-search'
import { haalSuggestiesFn } from '@/lib/server/suggesties'
import { authClient } from '@/lib/auth-client'
import type { AiSearchResult } from '@/lib/validators/ai-search.schema'

const ALGEMENE_VOORBEELDEN = [
  'Autoverzekering voor mijn voertuig',
  'Reisverzekering voor mijn vakantie',
  'Woonverzekering voor mijn huis',
]

const DISCLAIMER =
  'Dit is informatie, geen verzekeringsadvies. Controleer altijd de voorwaarden bij de maatschappij.'

export function AiSearch() {
  const [vraag, setVraag] = useState('')
  const [laden, setLaden] = useState(false)
  const [result, setResult] = useState<AiSearchResult | null>(null)

  const { data: session } = authClient.useSession()
  const userId = session?.user?.id ?? 'gast'

  // Eerst direct de vaste zinnen (snel), daarna eventueel door het model herschreven.
  const { data: basis } = useQuery({
    queryKey: ['suggesties', userId, 'basis'],
    queryFn: () => haalSuggestiesFn({ data: { ai: false } }),
  })
  const { data: verfijnd } = useQuery({
    queryKey: ['suggesties', userId, 'ai'],
    queryFn: () => haalSuggestiesFn({ data: { ai: true } }),
    enabled: basis?.persoonlijk === true,
    staleTime: 5 * 60_000,
  })
  const suggestieData = verfijnd?.persoonlijk ? verfijnd : basis
  const voorbeelden = suggestieData?.suggesties ?? ALGEMENE_VOORBEELDEN
  const persoonlijk = suggestieData?.persoonlijk === true

  async function zoek(tekst: string) {
    const schoon = tekst.trim()
    if (schoon.length < 3 || laden) return
    setVraag(schoon)
    setLaden(true)
    try {
      setResult(await aiZoekFn({ data: { vraag: schoon } }))
    } catch {
      setResult({
        kind: 'niet-beschikbaar',
        bericht: 'AI-zoeken is tijdelijk niet beschikbaar. Je kunt wel gewoon vergelijken via de categorieën.',
      })
    } finally {
      setLaden(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void zoek(vraag)
  }

  return (
    <section aria-labelledby="ai-zoek-titel" className="mx-auto mt-12 max-w-3xl">
      <div className="rounded-2xl border border-line bg-paper-raised p-6 sm:p-8">
        <div className="mb-1 flex items-center gap-2 font-mono text-xs uppercase tracking-wide text-stamp-dark">
          <Sparkles className="h-4 w-4" /> Slim zoeken
        </div>
        <h2 id="ai-zoek-titel" className="font-slab text-2xl font-bold">
          Beschrijf wat je zoekt
        </h2>
        <p className="mt-2 text-sm text-ink-soft">
          Stel je vraag in gewone taal. We zoeken in onze eigen gegevens, zonder inloggen.
        </p>

        <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-3 sm:flex-row">
          <label htmlFor="ai-vraag" className="sr-only">
            Jouw vraag
          </label>
          <textarea
            id="ai-vraag"
            value={vraag}
            onChange={(e) => setVraag(e.target.value)}
            maxLength={500}
            rows={2}
            placeholder="Bijv. ik zoek een autoverzekering"
            className="min-h-[3.25rem] flex-1 resize-none rounded-md border border-line bg-paper px-4 py-3 text-sm text-ink outline-none focus-visible:ring-[3px] focus-visible:ring-stamp-dark/30"
          />
          <Button
            type="submit"
            disabled={laden || vraag.trim().length < 3}
            className="bg-stamp-dark px-6 font-semibold hover:bg-stamp-dark/90 sm:self-stretch"
          >
            {laden ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
            Zoek
          </Button>
        </form>

        <div className="mt-3">
          {persoonlijk && (
            <p className="mb-2 text-xs text-ink-soft">Suggesties op basis van je profiel</p>
          )}
          <div className="flex flex-wrap gap-2">
            {voorbeelden.map((v) => (
              <button
                key={v}
                type="button"
                disabled={laden}
                onClick={() => void zoek(v)}
                className="rounded-full border border-line px-3 py-1 text-left text-xs text-ink-soft hover:border-stamp-dark hover:text-stamp-dark disabled:opacity-50"
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        <div aria-live="polite" className="mt-6">
          {laden && (
            <p className="flex items-center gap-2 text-sm text-ink-soft">
              <Loader2 className="h-4 w-4 animate-spin" /> We zoeken en stellen je antwoord samen. Dit kan even duren.
            </p>
          )}
          {!laden && result && <ResultView result={result} onKies={(v) => void zoek(v)} />}
        </div>
      </div>
    </section>
  )
}

function ResultView({ result, onKies }: { result: AiSearchResult; onKies: (vraag: string) => void }) {
  if (result.kind === 'niet-beschikbaar') {
    return (
      <div className="rounded-md border border-line bg-paper p-4 text-sm">
        <p className="text-ink">{result.bericht}</p>
        <Button asChild variant="outline" size="sm" className="mt-3">
          <Link to="/vergelijkingen">Naar de vergelijking</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4 text-left">
      <p className="text-[15px] leading-relaxed text-ink">{result.bericht}</p>

      {result.kind === 'resultaat' && (
        <>
          {result.notities.map((n) => (
            <p key={n} className="rounded-md bg-paper px-3 py-2 text-xs text-ink-soft">
              {n}
            </p>
          ))}
          <div className="space-y-4">
            {result.quotes.map((q) => (
              <div key={q.companySlug}>
                <QuoteCard quote={q} insuranceType={result.category} />
                {q.missingNeeds.length > 0 && (
                  <p className="mt-1 px-2 text-xs text-ink-soft">
                    Niet terug te vinden in de dekking: {q.missingNeeds.join(', ')}
                  </p>
                )}
              </div>
            ))}
          </div>
          {!result.aiUitleg && (
            <p className="text-xs text-ink-soft">De AI-uitleg was niet beschikbaar; dit is een standaardtekst.</p>
          )}
        </>
      )}

      {result.kind === 'geen-resultaat' && result.maatschappijen.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {result.maatschappijen.map((m) => (
            <li key={m.slug}>
              <Link
                to="/maatschappijen/$slug"
                params={{ slug: m.slug }}
                search={{ tab: 'premiums' }}
                className="rounded-full border border-line px-3 py-1 text-xs hover:border-stamp-dark hover:text-stamp-dark"
              >
                {m.name}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {(result.kind === 'vervolgvraag' || result.kind === 'geen-resultaat') && (
        <div className="flex flex-wrap gap-2">
          {result.opties.map((o) => (
            <Button key={o.label} type="button" variant="outline" size="sm" onClick={() => onKies(o.vraag)}>
              {o.label}
            </Button>
          ))}
        </div>
      )}

      <p className="text-xs text-ink-soft">{DISCLAIMER}</p>
    </div>
  )
}

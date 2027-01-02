import { useQuery } from '@tanstack/react-query'

import { AiQuoteCard } from '@/components/home/ai-quote-card'
import { haalMijnAanbevelingen } from '@/lib/server/aanbevelingen'

export function AanbevelingenKaart() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['mijn-aanbevelingen'],
    queryFn: () => haalMijnAanbevelingen(),
  })

  return (
    <section className="mt-4 rounded-[4px] border border-line bg-paper p-5">
      <h2 className="font-slab text-lg font-bold text-ink">Aanbevolen voor jou</h2>

      {isLoading && <p className="mt-2 text-sm text-ink-soft">Aanbevelingen laden...</p>}
      {isError && <p className="mt-2 text-sm text-red-600">Aanbevelingen laden is mislukt.</p>}

      {data?.status === 'profiel-leeg' && (
        <p className="mt-2 text-sm text-ink-soft">
          Vul hierboven je verzekeringsprofiel in (welke verzekeringen je al hebt), dan laten we zien wat bij je past.
        </p>
      )}
      {data?.status === 'compleet' && (
        <p className="mt-2 text-sm text-ink-soft">
          Op basis van je profiel heb je alles al geregeld of aangevraagd. Mooi!
        </p>
      )}
      {data?.status === 'ok' && (
        <div className="mt-3 space-y-6">
          <p className="text-xs text-ink-soft">
            Gebaseerd op je profiel en de echte pakketten in onze database. Per soort tonen we de goedkoopste opties.
          </p>
          {data.aanbevelingen.map((a) => (
            <div key={a.category}>
              <h3 className="font-slab text-base font-bold capitalize text-ink">{a.naam}</h3>
              <p className="mt-1 text-sm text-ink-soft">Waarom: {a.reden}</p>
              <div className="mt-3 space-y-3">
                {a.quotes.map((q) => (
                  <AiQuoteCard key={q.premiumId} quote={q} category={a.category} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

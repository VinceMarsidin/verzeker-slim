import { fetchQuotes } from '@/lib/services/insurance'
import { polissenNaarSoorten, type Soort } from '@/lib/services/polis-mapping'
import { db } from '@/db'
import { verzekeringAanvragen } from '@/db/schema'
import { and, eq, ne } from 'drizzle-orm'
import type { AiQuote } from '@/lib/validators/ai-search.schema'
import type { Verzekeringsprofiel } from '@/lib/validators/verzekeringsprofiel.schema'

export const SOORT_NAAM: Record<Soort, string> = {
  motor: 'autoverzekering',
  reis: 'reisverzekering',
  woon: 'woonverzekering',
  leven: 'levensverzekering',
}

export interface CategorieAdvies {
  category: Soort
  /** Vaste uitleg, alleen gebaseerd op wat de gebruiker zelf invulde. */
  reden: string
}

export interface Aanbeveling extends CategorieAdvies {
  naam: string
  quotes: AiQuote[]
}

export type AanbevelingenResultaat =
  | { status: 'profiel-leeg' }
  | { status: 'compleet' }
  | { status: 'ok'; aanbevelingen: Aanbeveling[] }

const VOLGORDE: Soort[] = ['motor', 'woon', 'reis', 'leven']

/**
 * Bepaalt in code welke soorten we aanraden en waarom. Alleen soorten die de
 * gebruiker nog niet heeft (profiel) en nog niet heeft aangevraagd. Een soort
 * zonder aanleiding uit het profiel krijgt een neutrale reden.
 */
export function kiesCategorieen(
  profiel: Verzekeringsprofiel | null,
  aangevraagd: readonly string[],
): CategorieAdvies[] | 'profiel-leeg' {
  const heeft = polissenNaarSoorten(profiel?.huidigePolissen)
  if (!profiel || heeft === null) return 'profiel-leeg'

  const interesses = new Set(profiel.interesses ?? [])
  const nodig = (c: Soort) => !heeft.includes(c) && !aangevraagd.includes(c)
  const lijst: CategorieAdvies[] = []

  if (nodig('motor') && (profiel.heeftVoertuig === true || interesses.has('auto'))) {
    lijst.push({
      category: 'motor',
      reden:
        profiel.heeftVoertuig === true
          ? 'Je hebt een voertuig maar nog geen autoverzekering.'
          : 'Je toonde interesse in een autoverzekering en hebt er nog geen.',
    })
  }
  if (nodig('woon') && (profiel.woonsituatie === 'eigen' || profiel.woonsituatie === 'huur' || interesses.has('woon'))) {
    lijst.push({
      category: 'woon',
      reden:
        profiel.woonsituatie === 'eigen'
          ? 'Je bezit een huis en hebt nog geen woonverzekering.'
          : profiel.woonsituatie === 'huur'
            ? 'Je huurt een woning en hebt nog geen woonverzekering voor je inboedel.'
            : 'Je toonde interesse in een woonverzekering en hebt er nog geen.',
    })
  }
  if (nodig('reis') && (profiel.reistBuitenland === 'ja' || profiel.reistBuitenland === 'soms' || interesses.has('reis'))) {
    lijst.push({
      category: 'reis',
      reden:
        profiel.reistBuitenland === 'ja'
          ? 'Je reist regelmatig naar het buitenland en hebt nog geen reisverzekering.'
          : profiel.reistBuitenland === 'soms'
            ? 'Je reist af en toe naar het buitenland en hebt nog geen reisverzekering.'
            : 'Je toonde interesse in een reisverzekering en hebt er nog geen.',
    })
  }
  if (nodig('leven') && (interesses.has('leven') || interesses.has('zorg'))) {
    lijst.push({
      category: 'leven',
      reden: 'Je gaf aan interesse te hebben in een levens- of zorgverzekering en hebt er nog geen.',
    })
  }
  return lijst.sort((a, b) => VOLGORDE.indexOf(a.category) - VOLGORDE.indexOf(b.category))
}

/** Goedkoopste echte pakketten uit de database (alleen met premiumId). */
export function kiesGoedkoopste<T extends { premiumId?: number; monthlyPremium: number }>(
  quotes: T[],
  max = 3,
): T[] {
  return quotes
    .filter((q) => q.premiumId !== undefined)
    .sort((a, b) => a.monthlyPremium - b.monthlyPremium)
    .slice(0, max)
}

export async function bouwAanbevelingen(
  userId: string,
  profiel: Verzekeringsprofiel | null,
): Promise<AanbevelingenResultaat> {
  const lopend = await db
    .select({ type: verzekeringAanvragen.insuranceType })
    .from(verzekeringAanvragen)
    .where(and(eq(verzekeringAanvragen.userId, userId), ne(verzekeringAanvragen.status, 'geannuleerd')))

  const keuze = kiesCategorieen(profiel, lopend.map((r) => r.type))
  if (keuze === 'profiel-leeg') return { status: 'profiel-leeg' }
  if (keuze.length === 0) return { status: 'compleet' }

  const aanbevelingen: Aanbeveling[] = []
  for (const k of keuze) {
    const quotes = kiesGoedkoopste(await fetchQuotes('suriname', k.category)).map<AiQuote>((q) => ({
      premiumId: q.premiumId,
      companySlug: q.companySlug,
      insurer: q.insurer,
      logoInitial: q.logoInitial,
      monthlyPremium: q.monthlyPremium,
      currency: q.currency,
      deductible: q.deductible,
      rating: q.rating,
      coverage: q.coverage,
      matchedNeeds: [],
      missingNeeds: [],
    }))
    if (quotes.length > 0) aanbevelingen.push({ ...k, naam: SOORT_NAAM[k.category], quotes })
  }
  return { status: 'ok', aanbevelingen }
}

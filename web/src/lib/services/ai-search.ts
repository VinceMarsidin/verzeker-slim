import { z } from 'zod'
import { fetchQuotes, listCompanies } from '@/lib/services/insurance'
import { ollamaChat, LlmUnavailableError } from '@/lib/server/ai/llm'
import {
  aiExtractionSchema,
  type AiExtraction,
  type AiQuote,
  type AiSearchResult,
} from '@/lib/validators/ai-search.schema'
import type { InsuranceType, Region } from '@/lib/types/insurance'

export const DISCLAIMER =
  'Dit is informatie, geen verzekeringsadvies. Controleer altijd de voorwaarden bij de maatschappij.'

const CATEGORY_NAAM: Record<InsuranceType, string> = {
  motor: 'autoverzekeringen',
  reis: 'reisverzekeringen',
  woon: 'woonverzekeringen',
  leven: 'levensverzekeringen',
}

const CATEGORY_OPTIES: { category: InsuranceType; label: string; vraag: string }[] = [
  { category: 'motor', label: 'Auto/motor', vraag: 'Ik zoek een autoverzekering' },
  { category: 'reis', label: 'Reis', vraag: 'Ik zoek een reisverzekering' },
  { category: 'woon', label: 'Woon', vraag: 'Ik zoek een woonverzekering' },
  { category: 'leven', label: 'Leven', vraag: 'Ik zoek een levensverzekering' },
]

const alsOpties = (lijst: typeof CATEGORY_OPTIES) => lijst.map(({ label, vraag }) => ({ label, vraag }))

// ---------------------------------------------------------------------------
// Stap 1: intentie uit de vraag halen
// ---------------------------------------------------------------------------

const EXTRACTION_SYSTEM = `Je leest de vraag van een bezoeker van een verzekeringsvergelijker (Suriname en Caribisch gebied).
Geef alleen JSON terug met deze velden:
- category: "motor" (auto, brommer, motor), "reis", "woon" (huis, inboedel) of "leven". null als het niet duidelijk is.
- region: een van suriname, aruba, curacao, bonaire, trinidad, jamaica, guyana, french-guiana. null als niet genoemd.
- vehicle: merk/model/bouwjaar zoals de gebruiker het noemt, of null.
- needs: gewenste dekkingen in korte woorden (bijv. "WA", "casco", "diefstal"). Lege lijst als niets genoemd.
- budgetMax: maximale maandpremie als getal, of null.
Verzin niets. Vul alleen in wat in de vraag staat.`

/** Vangnet voor als het model de categorie mist: simpele trefwoorden. */
function categoryFromKeywords(vraag: string): InsuranceType | null {
  const v = vraag.toLowerCase()
  if (/\b(auto|car|motor|brommer|scooter|voertuig|vehicle|toyota|honda|nissan|suzuki)\b/.test(v)) return 'motor'
  if (/\b(reis|travel|vakantie|trip|holiday)\b/.test(v)) return 'reis'
  if (/\b(huis|woning|woon|inboedel|opstal|home|house)\b/.test(v)) return 'woon'
  if (/\b(leven|life|overlijden|uitvaart)\b/.test(v)) return 'leven'
  return null
}

async function extract(vraag: string): Promise<AiExtraction> {
  const raw = await ollamaChat({
    messages: [
      { role: 'system', content: EXTRACTION_SYSTEM },
      { role: 'user', content: vraag },
    ],
    format: z.toJSONSchema(aiExtractionSchema),
    maxTokens: 250,
  })

  let parsed: AiExtraction | null = null
  try {
    const result = aiExtractionSchema.safeParse(JSON.parse(raw))
    if (result.success) parsed = result.data
  } catch {
    // ongeldige JSON: val terug op trefwoorden
  }

  const base: AiExtraction = parsed ?? {
    category: null,
    region: null,
    vehicle: null,
    needs: [],
    budgetMax: null,
  }
  return { ...base, category: base.category ?? categoryFromKeywords(vraag) }
}

// ---------------------------------------------------------------------------
// Stap 2: database (geen LLM)
// ---------------------------------------------------------------------------

function annotate(
  quotes: Awaited<ReturnType<typeof fetchQuotes>>,
  needs: string[],
): AiQuote[] {
  const wanted = needs.map((n) => n.toLowerCase().trim()).filter(Boolean)

  return quotes
    .map((q) => {
      const dekking = q.coverage.map((c) => c.toLowerCase())
      const matchedNeeds = wanted.filter((n) => dekking.some((c) => c.includes(n)))
      const missingNeeds = wanted.filter((n) => !matchedNeeds.includes(n))
      return {
        premiumId: q.premiumId,
        companySlug: q.companySlug,
        insurer: q.insurer,
        logoInitial: q.logoInitial,
        monthlyPremium: q.monthlyPremium,
        currency: q.currency,
        deductible: q.deductible,
        rating: q.rating,
        coverage: q.coverage,
        matchedNeeds,
        missingNeeds,
      }
    })
    .sort(
      (a, b) =>
        b.matchedNeeds.length - a.matchedNeeds.length || a.monthlyPremium - b.monthlyPremium,
    )
}

// ---------------------------------------------------------------------------
// Stap 3: uitleg door het model, alleen over de gevonden rijen
// ---------------------------------------------------------------------------

const EXPLAIN_SYSTEM = `Je bent een behulpzame assistent van VerzekerSlim. Je krijgt de vraag van de bezoeker en een lijst met verzekeringen uit onze database.
Regels:
- Schrijf kort Nederlands (maximaal 120 woorden), zonder opmaak of lijstjes.
- Noem uitsluitend maatschappijen, bedragen en dekkingen die in de lijst staan. Verzin niets.
- Geef geen advies als "kies deze", beschrijf alleen verschillen (prijs, eigen risico, dekking, rating).
- Als er gewenste dekkingen ontbreken ("missingNeeds"), zeg dat eerlijk.`

function fallbackUitleg(quotes: AiQuote[], category: InsuranceType): string {
  const goedkoopste = [...quotes].sort((a, b) => a.monthlyPremium - b.monthlyPremium)[0]
  return `We vonden ${quotes.length} ${quotes.length === 1 ? 'optie' : 'opties'} voor ${CATEGORY_NAAM[category]}. De laagste maandpremie is ${goedkoopste.currency} ${goedkoopste.monthlyPremium} bij ${goedkoopste.insurer}. Bekijk hieronder de dekking en het eigen risico per maatschappij.`
}

async function explain(
  vraag: string,
  quotes: AiQuote[],
  category: InsuranceType,
): Promise<{ tekst: string; ai: boolean }> {
  try {
    const tekst = await ollamaChat({
      messages: [
        { role: 'system', content: EXPLAIN_SYSTEM },
        {
          role: 'user',
          content: `Vraag: ${vraag}\n\nVerzekeringen (JSON):\n${JSON.stringify(
            quotes.map((q) => ({
              maatschappij: q.insurer,
              maandpremie: `${q.currency} ${q.monthlyPremium}`,
              eigenRisico: `${q.currency} ${q.deductible}`,
              rating: q.rating,
              dekking: q.coverage,
              missingNeeds: q.missingNeeds,
            })),
          )}`,
        },
      ],
      maxTokens: 300,
    })
    return { tekst, ai: true }
  } catch (err) {
    if (err instanceof LlmUnavailableError) {
      return { tekst: fallbackUitleg(quotes, category), ai: false }
    }
    throw err
  }
}

// ---------------------------------------------------------------------------
// Pijplijn
// ---------------------------------------------------------------------------

export async function aiZoek(vraag: string): Promise<AiSearchResult> {
  let extraction: AiExtraction
  try {
    extraction = await extract(vraag)
  } catch (err) {
    if (err instanceof LlmUnavailableError) {
      return {
        kind: 'niet-beschikbaar',
        bericht:
          'AI-zoeken is tijdelijk niet beschikbaar. Je kunt wel gewoon vergelijken via de categorieën.',
      }
    }
    throw err
  }

  // Onduidelijk: vraag door in plaats van te gokken.
  if (!extraction.category) {
    return {
      kind: 'vervolgvraag',
      bericht:
        'Voor welk soort verzekering zoek je dekking? Vertel er ook bij wat je wilt verzekeren (bijvoorbeeld een auto, een huis of een reis).',
      opties: alsOpties(CATEGORY_OPTIES),
    }
  }

  const category = extraction.category
  const region: Region = extraction.region ?? 'suriname'
  const notities: string[] = []

  let quotes = annotate(await fetchQuotes(region, category), extraction.needs)

  if (quotes.length === 0) {
    const maatschappijen = (await listCompanies(region)).map((c) => ({ slug: c.slug, name: c.name }))
    return {
      kind: 'geen-resultaat',
      bericht: `We hebben op dit moment geen ${CATEGORY_NAAM[category]} in onze database voor deze regio. Hieronder zie je welke maatschappijen wel bij ons staan, en je kunt een andere categorie proberen.`,
      opties: alsOpties(CATEGORY_OPTIES.filter((o) => o.category !== category)),
      maatschappijen,
    }
  }

  if (extraction.budgetMax !== null) {
    const binnenBudget = quotes.filter((q) => q.monthlyPremium <= extraction.budgetMax!)
    if (binnenBudget.length > 0) {
      quotes = binnenBudget
    } else {
      notities.push(
        `Geen enkele optie zit onder je budget van ${extraction.budgetMax}. Dit zijn de goedkoopste beschikbare opties.`,
      )
    }
  }

  if (extraction.vehicle) {
    notities.push(
      `We kunnen niet filteren op merk of bouwjaar (${extraction.vehicle}). De getoonde premies gelden per categorie en zijn indicatief; vraag de maatschappij naar een offerte voor jouw voertuig.`,
    )
  }

  quotes = quotes.slice(0, 5)
  const { tekst, ai } = await explain(vraag, quotes, category)

  return {
    kind: 'resultaat',
    bericht: tekst,
    aiUitleg: ai,
    category,
    region,
    vehicle: extraction.vehicle,
    quotes,
    notities,
  }
}

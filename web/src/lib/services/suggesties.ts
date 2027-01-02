import { z } from 'zod'
import { fetchQuotes } from '@/lib/services/insurance'
import { ollamaChat, LlmUnavailableError } from '@/lib/server/ai/llm'
import type { InsuranceType } from '@/lib/types/insurance'
import type { Verzekeringsprofiel } from '@/lib/validators/verzekeringsprofiel.schema'

export const ALGEMENE_SUGGESTIES = [
  'Autoverzekering voor mijn voertuig',
  'Reisverzekering voor mijn vakantie',
  'Woonverzekering voor mijn huis',
]

const ALLE_CATEGORIEEN: InsuranceType[] = ['motor', 'reis', 'woon', 'leven']

/** Categorieen waarvoor we echt data hebben, zodat we niets aanbieden dat niet bestaat. */
export async function beschikbareCategorieen(): Promise<InsuranceType[]> {
  const resultaten = await Promise.all(
    ALLE_CATEGORIEEN.map(async (c) => ((await fetchQuotes('suriname', c)).length > 0 ? c : null)),
  )
  return resultaten.filter((c): c is InsuranceType => c !== null)
}

export interface Kandidaat {
  category: InsuranceType
  /** Vaste zin, wordt gebruikt als er geen AI is of de AI-zin niet klopt. */
  sjabloon: string
}

const PROFIEL_TOT_CATEGORIE = {
  auto: 'motor',
  woon: 'woon',
  reis: 'reis',
  leven: 'leven',
  zorg: 'leven', // zorgverzekering valt in onze data onder "leven"
} as const

function heeftAl(profiel: Verzekeringsprofiel, key: keyof typeof PROFIEL_TOT_CATEGORIE): boolean {
  return profiel.huidigePolissen?.includes(key) === true
}

/**
 * Bepaalt in code (zonder AI) welke categorieen relevant zijn.
 * Onbeantwoorde vragen blijven onbekend: we zeggen nooit "je hebt geen X"
 * zonder dat de gebruiker de polisvraag heeft ingevuld.
 */
export function bouwKandidaten(
  profiel: Verzekeringsprofiel,
  beschikbaar: InsuranceType[],
): Kandidaat[] {
  const polissenBekend = profiel.huidigePolissen !== null
  const interesses = new Set(profiel.interesses ?? [])
  const lijst: Kandidaat[] = []
  const voeg = (c: InsuranceType, sjabloon: string) => {
    if (beschikbaar.includes(c) && !lijst.some((k) => k.category === c)) {
      lijst.push({ category: c, sjabloon })
    }
  }

  // Auto
  const autoInteresse = interesses.has('auto')
  if (profiel.heeftVoertuig === true || autoInteresse) {
    if (heeftAl(profiel, 'auto')) {
      if (autoInteresse) voeg('motor', 'Controleer of er een betere autoverzekering is')
    } else if (polissenBekend) {
      voeg('motor', 'Vergelijk beschikbare autoverzekeringen voor mijn voertuig')
    } else {
      voeg('motor', 'Vergelijk autoverzekeringen voor mijn voertuig')
    }
  }

  // Reizen
  const reisInteresse = interesses.has('reis')
  if (profiel.reistBuitenland === 'ja' || profiel.reistBuitenland === 'soms' || reisInteresse) {
    if (heeftAl(profiel, 'reis')) {
      if (reisInteresse) voeg('reis', 'Vergelijk reisverzekeringen voor mijn buitenlandse reizen')
    } else {
      voeg('reis', 'Ontdek reisverzekeringen voor reizen naar het buitenland')
    }
  }

  // Wonen
  const woonInteresse = interesses.has('woon')
  if (profiel.woonsituatie === 'eigen' || profiel.woonsituatie === 'huur' || woonInteresse) {
    if (heeftAl(profiel, 'woon')) {
      if (woonInteresse) voeg('woon', 'Controleer of er een betere woonverzekering is')
    } else if (profiel.woonsituatie === 'huur') {
      voeg('woon', 'Ontdek verzekeringsopties voor een huurwoning')
    } else if (profiel.woonsituatie === 'eigen') {
      voeg('woon', 'Vergelijk woonverzekeringen voor mijn eigen huis')
    } else {
      voeg('woon', 'Vergelijk woonverzekeringen')
    }
  }

  // Leven en zorg (zorg valt onder leven)
  if (interesses.has('leven') || interesses.has('zorg')) {
    const zorg = interesses.has('zorg') && !interesses.has('leven')
    voeg('leven', zorg ? 'Bekijk zorg- en levensverzekeringen' : 'Vergelijk levensverzekeringen voor mij en mijn gezin')
  }

  return lijst.slice(0, 5)
}

// ---------------------------------------------------------------------------
// AI-formulering (optioneel). Het model verzint geen inhoud, het herschrijft
// alleen de sjablonen en wij controleren het resultaat.
// ---------------------------------------------------------------------------

const KEYWORDS: Record<InsuranceType, RegExp> = {
  motor: /auto|voertuig|motor|brommer/i,
  reis: /reis|vakantie|buitenland|trip/i,
  woon: /woon|huis|woning|huur|inboedel/i,
  leven: /leven|zorg|gezin|overlijden/i,
}

const SYSTEEM = `Je helpt een verzekeringsvergelijker. Je krijgt een lijst met zoekvragen (JSON) en schrijft elke vraag opnieuw als een korte, natuurlijke zoekzin in het Nederlands (maximaal 80 tekens), in de ik-vorm of als opdracht.
Regels: houd dezelfde categorie, voeg geen maatschappijen, prijzen of dekkingen toe, stel niets over de gebruiker aan. Geef exact evenveel zinnen terug als je kreeg, in dezelfde volgorde, als JSON {"suggesties": [...]}.`

const antwoordSchema = z.object({ suggesties: z.array(z.string()) })

const cache = new Map<string, string[]>()

export async function formuleerMetAi(
  kandidaten: Kandidaat[],
): Promise<{ suggesties: string[]; ai: boolean }> {
  const sjablonen = kandidaten.map((k) => k.sjabloon)
  const sleutel = JSON.stringify(kandidaten)
  const gecached = cache.get(sleutel)
  if (gecached) return { suggesties: gecached, ai: true }

  try {
    const raw = await ollamaChat({
      messages: [
        { role: 'system', content: SYSTEEM },
        { role: 'user', content: JSON.stringify(sjablonen) },
      ],
      format: z.toJSONSchema(antwoordSchema),
      maxTokens: 250,
      timeoutMs: 30_000,
    })
    const parsed = antwoordSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) return { suggesties: sjablonen, ai: false }

    const zinnen = parsed.data.suggesties
    if (zinnen.length !== kandidaten.length) return { suggesties: sjablonen, ai: false }

    // Per zin controleren: geldige lengte en juiste categorie, anders het sjabloon.
    const resultaat = zinnen.map((zin, i) => {
      const schoon = zin.trim()
      const ok = schoon.length >= 8 && schoon.length <= 90 && KEYWORDS[kandidaten[i].category].test(schoon)
      return ok ? schoon : sjablonen[i]
    })
    if (cache.size > 200) cache.clear()
    cache.set(sleutel, resultaat)
    return { suggesties: resultaat, ai: true }
  } catch (err) {
    if (err instanceof LlmUnavailableError || err instanceof SyntaxError) {
      return { suggesties: sjablonen, ai: false }
    }
    throw err
  }
}

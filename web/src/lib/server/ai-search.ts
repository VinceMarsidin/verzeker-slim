import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { aiSearchInputSchema, type AiSearchResult } from '@/lib/validators/ai-search.schema'
import { aiZoek } from '@/lib/services/ai-search'

// Eenvoudige rate limit per IP, in het geheugen (reset bij herstart server).
const WINDOW_MS = 60_000
const MAX_REQUESTS = 8
const hits = new Map<string, number[]>()

function rateLimited(ip: string): boolean {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
  if (recent.length >= MAX_REQUESTS) {
    hits.set(ip, recent)
    return true
  }
  recent.push(now)
  hits.set(ip, recent)
  if (hits.size > 5000) hits.clear() // geheugen begrenzen
  return false
}

export const aiZoekFn = createServerFn({ method: 'POST' })
  .validator(aiSearchInputSchema)
  .handler(async ({ data }): Promise<AiSearchResult> => {
    const headers = getRequest().headers
    const ip = headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'onbekend'

    if (rateLimited(ip)) {
      return {
        kind: 'niet-beschikbaar',
        bericht: 'Je stelt te snel veel vragen. Wacht een minuut en probeer het opnieuw.',
      }
    }

    try {
      return await aiZoek(data.vraag)
    } catch {
      return {
        kind: 'niet-beschikbaar',
        bericht: 'Er ging iets mis bij het zoeken. Probeer het later opnieuw of vergelijk via de categorieën.',
      }
    }
  })

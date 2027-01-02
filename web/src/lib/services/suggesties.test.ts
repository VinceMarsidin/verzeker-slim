import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/server/ai/llm', () => {
  class LlmUnavailableError extends Error {}
  return { ollamaChat: vi.fn(), LlmUnavailableError }
})
vi.mock('@/lib/services/insurance', () => ({ fetchQuotes: vi.fn() }))

import { ollamaChat, LlmUnavailableError } from '@/lib/server/ai/llm'
import { bouwKandidaten, formuleerMetAi } from './suggesties'
import { LEGE_PROFIEL, verzekeringsprofielSchema, type Verzekeringsprofiel } from '@/lib/validators/verzekeringsprofiel.schema'
import type { InsuranceType } from '@/lib/types/insurance'

const ALLES: InsuranceType[] = ['motor', 'reis', 'woon', 'leven']
const p = (o: Partial<Verzekeringsprofiel>): Verzekeringsprofiel => ({ ...LEGE_PROFIEL, ...o })
const categorieen = (profiel: Verzekeringsprofiel, beschikbaar = ALLES) =>
  bouwKandidaten(profiel, beschikbaar).map((k) => k.category)

beforeEach(() => vi.resetAllMocks())

describe('bouwKandidaten', () => {
  it('voorbeeld uit de opdracht: auto zonder autopolis, huur, reist', () => {
    const k = bouwKandidaten(
      p({ huidigePolissen: ['geen'], heeftVoertuig: true, woonsituatie: 'huur', reistBuitenland: 'ja' }),
      ALLES,
    )
    expect(k.map((x) => x.category)).toEqual(['motor', 'reis', 'woon'])
    expect(k[0].sjabloon).toMatch(/autoverzekeringen/i)
    expect(k[2].sjabloon).toMatch(/huurwoning/i)
  })

  it('beweert niet dat iemand geen polis heeft als de polisvraag onbeantwoord is', () => {
    const k = bouwKandidaten(p({ heeftVoertuig: true }), ALLES)
    expect(k[0].category).toBe('motor')
    expect(k[0].sjabloon).not.toMatch(/beschikbare|geen|mist/i)
  })

  it('stelt geen auto voor als de gebruiker al een autoverzekering heeft en geen interesse toont', () => {
    expect(categorieen(p({ huidigePolissen: ['auto'], heeftVoertuig: true }))).not.toContain('motor')
  })

  it('behandelt zorgverzekering als leven', () => {
    expect(categorieen(p({ interesses: ['zorg'] }))[0]).toBe('leven')
  })

  it('biedt nooit een niet-beschikbare categorie aan', () => {
    const k = categorieen(p({ heeftVoertuig: true, interesses: ['leven'] }), ['reis', 'woon'])
    expect(k).not.toContain('motor')
    expect(k).not.toContain('leven')
  })

  it('toont alleen wat uit het profiel volgt, zonder aanvulling', () => {
    expect(categorieen(p({ heeftVoertuig: true }))).toEqual(['motor'])
    expect(bouwKandidaten(LEGE_PROFIEL, ALLES)).toHaveLength(0)
    expect(bouwKandidaten(p({ interesses: ['auto', 'woon', 'reis', 'leven', 'zorg'] }), ALLES).length).toBeLessThanOrEqual(5)
  })
})

describe('formuleerMetAi', () => {
  const kand = bouwKandidaten(p({ heeftVoertuig: true, reistBuitenland: 'ja' }), ALLES).slice(0, 2)

  it('gebruikt AI-zinnen als ze kloppen', async () => {
    vi.mocked(ollamaChat).mockResolvedValueOnce(
      JSON.stringify({ suggesties: ['Welke autoverzekering past bij mijn voertuig?', 'Reisverzekering voor mijn trips naar het buitenland'] }),
    )
    const r = await formuleerMetAi([{ ...kand[0] }, { ...kand[1] }])
    expect(r.ai).toBe(true)
    expect(r.suggesties[0]).toMatch(/autoverzekering/)
  })

  it('valt per zin terug op het sjabloon als de categorie niet klopt', async () => {
    vi.mocked(ollamaChat).mockResolvedValueOnce(
      JSON.stringify({ suggesties: ['Iets totaal anders over cadeaus', 'Reisverzekering voor mijn trips naar het buitenland!'] }),
    )
    const k = [{ category: 'motor' as const, sjabloon: 'Sjabloon auto A' }, { category: 'reis' as const, sjabloon: 'Sjabloon reis A' }]
    const r = await formuleerMetAi(k)
    expect(r.suggesties[0]).toBe('Sjabloon auto A')
    expect(r.suggesties[1]).toMatch(/Reisverzekering/)
  })

  it('geeft sjablonen terug als het aantal zinnen niet klopt', async () => {
    vi.mocked(ollamaChat).mockResolvedValueOnce(JSON.stringify({ suggesties: ['maar een'] }))
    const k = [{ category: 'woon' as const, sjabloon: 'Sjabloon woon B' }, { category: 'leven' as const, sjabloon: 'Sjabloon leven B' }]
    const r = await formuleerMetAi(k)
    expect(r).toEqual({ suggesties: ['Sjabloon woon B', 'Sjabloon leven B'], ai: false })
  })

  it('geeft sjablonen terug als Ollama niet bereikbaar is of rommel teruggeeft', async () => {
    const k = [{ category: 'motor' as const, sjabloon: 'Sjabloon auto C' }]
    vi.mocked(ollamaChat).mockRejectedValueOnce(new LlmUnavailableError())
    expect((await formuleerMetAi(k)).ai).toBe(false)
    vi.mocked(ollamaChat).mockResolvedValueOnce('geen json')
    expect((await formuleerMetAi([{ category: 'reis', sjabloon: 'Sjabloon reis D' }])).ai).toBe(false)
  })
})

describe('verzekeringsprofielSchema', () => {
  it('accepteert een leeg profiel (alles onbekend)', () => {
    expect(verzekeringsprofielSchema.safeParse(LEGE_PROFIEL).success).toBe(true)
  })
  it('weigert onbekende waarden', () => {
    expect(verzekeringsprofielSchema.safeParse(p({ woonsituatie: 'kasteel' as never })).success).toBe(false)
    expect(verzekeringsprofielSchema.safeParse(p({ interesses: ['crypto' as never] })).success).toBe(false)
  })
})

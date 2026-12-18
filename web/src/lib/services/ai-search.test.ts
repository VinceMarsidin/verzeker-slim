import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/server/ai/llm', () => {
  class LlmUnavailableError extends Error {}
  return { ollamaChat: vi.fn(), LlmUnavailableError }
})
vi.mock('@/lib/services/insurance', () => ({
  fetchQuotes: vi.fn(),
  listCompanies: vi.fn(),
}))

import { ollamaChat, LlmUnavailableError } from '@/lib/server/ai/llm'
import { fetchQuotes, listCompanies } from '@/lib/services/insurance'
import { aiZoek } from './ai-search'

const chat = vi.mocked(ollamaChat)
const quotes = vi.mocked(fetchQuotes)

const quote = (insurer: string, monthlyPremium: number, coverage: string[]) => ({
  companySlug: insurer.toLowerCase(),
  insurer,
  logoInitial: insurer[0],
  monthlyPremium,
  currency: 'SRD',
  deductible: 100,
  rating: 4,
  coverage,
})

const extractie = (o: object) =>
  JSON.stringify({ category: null, region: null, vehicle: null, needs: [], budgetMax: null, ...o })

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(listCompanies).mockResolvedValue([])
})

describe('aiZoek', () => {
  it('stelt een vervolgvraag bij een onduidelijke vraag en raadpleegt de database niet', async () => {
    chat.mockResolvedValueOnce(extractie({}))
    const r = await aiZoek('ik wil een verzekering')
    expect(r.kind).toBe('vervolgvraag')
    expect(quotes).not.toHaveBeenCalled()
  })

  it('geeft alleen echte database-rijen terug en waarschuwt dat merk niet filtert', async () => {
    chat.mockResolvedValueOnce(extractie({ category: 'motor', vehicle: 'Toyota Passo 2018', needs: ['WA'] }))
    chat.mockResolvedValueOnce('Uitleg over Assuria.')
    quotes.mockResolvedValue([quote('Assuria', 200, ['WA', 'Casco']), quote('Other', 150, ['Casco'])])

    const r = await aiZoek('autoverzekering Toyota Passo 2018')
    expect(r.kind).toBe('resultaat')
    if (r.kind !== 'resultaat') return
    expect(r.quotes.map((q) => q.insurer)).toEqual(['Assuria', 'Other'])
    expect(r.quotes[1].missingNeeds).toEqual(['wa'])
    expect(r.notities.join(' ')).toMatch(/merk of bouwjaar/)
    expect(r.aiUitleg).toBe(true)
  })

  it('gebruikt trefwoorden als het model de categorie mist', async () => {
    chat.mockResolvedValueOnce('geen json')
    chat.mockResolvedValueOnce('Uitleg.')
    quotes.mockResolvedValue([quote('Assuria', 200, ['WA'])])
    const r = await aiZoek('ik zoek dekking voor mijn auto')
    expect(r.kind).toBe('resultaat')
  })

  it('valt terug op vaste tekst als de uitleg-stap faalt', async () => {
    chat.mockResolvedValueOnce(extractie({ category: 'reis' }))
    chat.mockRejectedValueOnce(new LlmUnavailableError())
    quotes.mockResolvedValue([quote('Assuria', 50, ['Medisch'])])
    const r = await aiZoek('reisverzekering')
    expect(r.kind).toBe('resultaat')
    if (r.kind === 'resultaat') expect(r.aiUitleg).toBe(false)
  })

  it('meldt niet-beschikbaar als Ollama niet draait', async () => {
    chat.mockRejectedValueOnce(new LlmUnavailableError())
    const r = await aiZoek('autoverzekering')
    expect(r.kind).toBe('niet-beschikbaar')
  })

  it('geeft een bruikbaar antwoord zonder match', async () => {
    chat.mockResolvedValueOnce(extractie({ category: 'leven' }))
    quotes.mockResolvedValue([])
    vi.mocked(listCompanies).mockResolvedValue([{ slug: 'a', name: 'A' } as never])
    const r = await aiZoek('levensverzekering')
    expect(r.kind).toBe('geen-resultaat')
    if (r.kind === 'geen-resultaat') expect(r.maatschappijen).toHaveLength(1)
  })
})

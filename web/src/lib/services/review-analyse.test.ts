import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/server/ai/llm', () => {
  class LlmUnavailableError extends Error {}
  return { ollamaChat: vi.fn(), LlmUnavailableError }
})

import { ollamaChat, LlmUnavailableError } from '@/lib/server/ai/llm'
import { bepaalAnalyse, regelAnalyse } from './review-analyse'
import { modereerInvoerSchema, risicoVanScore } from '@/lib/validators/moderatie.schema'

const chat = vi.mocked(ollamaChat)
const netjes = {
  title: 'Snelle afhandeling van mijn schade',
  body: 'Mijn auto had een deuk en de verzekeraar heeft binnen twee weken alles netjes afgehandeld. Fijne service.',
}

beforeEach(() => vi.resetAllMocks())

describe('regelAnalyse', () => {
  it('laat een gewone review met rust', () => {
    const r = regelAnalyse(netjes, [])
    expect(r.score).toBe(0)
    expect(r.redenen).toEqual([])
  })

  it('laat een kritische review met rust (negatief is geen spam)', () => {
    const r = regelAnalyse(
      { title: 'Teleurgesteld', body: 'Ik moest drie maanden wachten op mijn uitkering en niemand nam de telefoon op. Zeker niet aan te raden.' },
      [],
    )
    expect(r.score).toBeLessThan(50)
  })

  it('herkent links, contactgegevens en spamwoorden', () => {
    const r = regelAnalyse(
      { title: 'Verdien geld', body: 'Bezoek www.snelgeld.com of app +597 8123456 voor casino tips en gratis geld' },
      [],
    )
    expect(r.score).toBeGreaterThanOrEqual(50)
    expect(r.redenen.join(' ')).toMatch(/link/)
    expect(r.redenen.join(' ')).toMatch(/telefoonnummer/)
  })

  it('herkent grof taalgebruik', () => {
    expect(regelAnalyse({ title: 'Slecht', body: 'Wat een kut bedrijf, echt waardeloze service gehad.' }, []).redenen).toContain(
      'Bevat grof taalgebruik',
    )
  })

  it('herkent een identieke en een bijna identieke review', () => {
    const anderen = [{ body: netjes.body }]
    expect(regelAnalyse(netjes, anderen).redenen).toContain('Zelfde tekst als een andere review')
    const bijna = {
      title: 'Goed',
      body: netjes.body.replace('Fijne service.', 'Fijne service!'),
    }
    expect(regelAnalyse(bijna, anderen).score).toBeGreaterThanOrEqual(50)
    const bijnaAnders = { title: 'Goed', body: 'Mijn auto had een deuk en de verzekeraar heeft binnen twee weken alles netjes geregeld. Prima service.' }
    expect(regelAnalyse(bijnaAnders, anderen).redenen.join(' ')).toMatch(/lijkt sterk op/i)
  })

  it('herkent hoofdletters, herhaling en onzin', () => {
    expect(regelAnalyse({ title: 'HELP', body: 'DIT IS DE BESTE VERZEKERING VAN DE HELE WERELD KOOP NU!!!!!' }, []).score).toBeGreaterThan(0)
    expect(regelAnalyse({ title: 'x', body: 'aaaaaaaaaaaaaaaa top' }, []).redenen.join(' ')).toMatch(/tekens/)
    expect(regelAnalyse({ title: 'xx', body: 'bcdfg hjklm npqrs tvwxz bcdfg hjklm' }, []).redenen.join(' ')).toMatch(/onzin/)
  })
})

describe('bepaalAnalyse', () => {
  it('markeert op basis van regels als AI niet beschikbaar is', async () => {
    chat.mockRejectedValue(new LlmUnavailableError())
    const r = await bepaalAnalyse({ title: 'Reclame', body: 'Klik hier www.spam.com voor casino en bitcoin' }, [])
    expect(r.bron).toBe('regels')
    expect(r.status).toBe('gemarkeerd')
  })

  it('laat een nette review met AI "ok" in orde', async () => {
    chat.mockResolvedValue(JSON.stringify({ classificatie: 'ok', score: 90, reden: 'x' }))
    const r = await bepaalAnalyse(netjes, [])
    expect(r.status).toBe('in_orde')
    expect(r.bron).toBe('regels+ai')
    expect(r.score).toBeLessThanOrEqual(30)
  })

  it('markeert als alleen de AI argwaan heeft en toont de reden', async () => {
    chat.mockResolvedValue(JSON.stringify({ classificatie: 'verdacht', score: 80, reden: 'Lijkt een nepreview zonder echte ervaring' }))
    const r = await bepaalAnalyse(netjes, [])
    expect(r.status).toBe('gemarkeerd')
    expect(r.redenen.join(' ')).toMatch(/AI: Lijkt een nepreview/)
  })

  it('negeert ongeldige AI-uitvoer en valt terug op regels', async () => {
    chat.mockResolvedValue('geen json')
    const r = await bepaalAnalyse(netjes, [])
    expect(r.bron).toBe('regels')
    expect(r.status).toBe('in_orde')
  })
})

describe('moderatie-validatie', () => {
  it('accepteert alleen toegestane besluiten', () => {
    expect(modereerInvoerSchema.safeParse({ id: 1, besluit: 'afgewezen' }).success).toBe(true)
    expect(modereerInvoerSchema.safeParse({ id: 1, besluit: 'verwijderd' }).success).toBe(false)
    expect(modereerInvoerSchema.safeParse({ id: -1, besluit: 'goedgekeurd' }).success).toBe(false)
  })
  it('geeft risiconiveaus', () => {
    expect(risicoVanScore(null)).toBeNull()
    expect(risicoVanScore(10)).toBe('laag')
    expect(risicoVanScore(55)).toBe('midden')
    expect(risicoVanScore(90)).toBe('hoog')
  })
})

import { describe, expect, it, vi } from 'vitest'

vi.mock('@/db', () => ({ db: {} }))
vi.mock('@/lib/services/insurance', () => ({ fetchQuotes: vi.fn() }))

import { kiesCategorieen, kiesGoedkoopste } from './aanbevelingen'
import { polissenNaarSoorten, soortenNaarPolissen } from './polis-mapping'
import { LEGE_PROFIEL, type Verzekeringsprofiel } from '@/lib/validators/verzekeringsprofiel.schema'

const p = (o: Partial<Verzekeringsprofiel>): Verzekeringsprofiel => ({ ...LEGE_PROFIEL, ...o })
const cats = (r: ReturnType<typeof kiesCategorieen>) => (r === 'profiel-leeg' ? r : r.map((x) => x.category))

describe('polis-mapping', () => {
  it('vertaalt profiel naar soorten', () => {
    expect(polissenNaarSoorten(['auto', 'zorg', 'anders'])).toEqual(['motor', 'leven'])
    expect(polissenNaarSoorten(['geen'])).toEqual([])
    expect(polissenNaarSoorten(null)).toBeNull()
  })
  it('bewaart zorg en anders bij opslaan', () => {
    expect(soortenNaarPolissen(['zorg', 'anders'], ['motor', 'leven'])).toEqual(['auto', 'zorg', 'anders'])
  })
  it('leeg wordt geen', () => {
    expect(soortenNaarPolissen(['auto', 'zorg'], [])).toEqual(['geen'])
  })
})

describe('kiesCategorieen', () => {
  it('onbekend profiel geeft geen advies', () => {
    expect(cats(kiesCategorieen(null, []))).toBe('profiel-leeg')
    expect(cats(kiesCategorieen(p({ heeftVoertuig: true }), []))).toBe('profiel-leeg')
  })
  it('raadt alleen aan wat ontbreekt en past bij het profiel', () => {
    const r = kiesCategorieen(
      p({ huidigePolissen: ['woon'], heeftVoertuig: true, woonsituatie: 'eigen', reistBuitenland: 'nee' }),
      [],
    )
    expect(cats(r)).toEqual(['motor'])
    expect((r as { reden: string }[])[0].reden).toMatch(/voertuig/)
  })
  it('slaat soorten over die al zijn aangevraagd', () => {
    expect(cats(kiesCategorieen(p({ huidigePolissen: ['geen'], heeftVoertuig: true, reistBuitenland: 'ja' }), ['motor']))).toEqual(['reis'])
  })
  it('zorg telt als leven', () => {
    expect(cats(kiesCategorieen(p({ huidigePolissen: ['zorg'], interesses: ['leven'] }), []))).toEqual([])
  })
})

describe('kiesGoedkoopste', () => {
  it('neemt alleen echte pakketten, goedkoopste eerst', () => {
    const r = kiesGoedkoopste(
      [
        { premiumId: 1, monthlyPremium: 30 },
        { monthlyPremium: 5 },
        { premiumId: 2, monthlyPremium: 10 },
        { premiumId: 3, monthlyPremium: 20 },
        { premiumId: 4, monthlyPremium: 40 },
      ],
      3,
    )
    expect(r.map((x) => x.premiumId)).toEqual([2, 3, 1])
  })
})

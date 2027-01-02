import type { Verzekeringsprofiel } from '@/lib/validators/verzekeringsprofiel.schema'

/** De vier soorten die de vergelijker kent (zelfde als InsuranceType). */
export type Soort = 'motor' | 'reis' | 'woon' | 'leven'
type Polis = NonNullable<Verzekeringsprofiel['huidigePolissen']>[number]

/**
 * Het profiel (gebruiker_profielen.huidigePolissen) is de enige plek waar we
 * opslaan welke verzekeringen iemand heeft. Dit zijn de vertalingen naar de
 * vier soorten van de vergelijker (auto = motor, zorg telt als leven).
 */
export function polissenNaarSoorten(polissen: readonly string[] | null | undefined): Soort[] | null {
  if (!polissen) return null
  const uit = new Set<Soort>()
  for (const p of polissen) {
    if (p === 'auto') uit.add('motor')
    else if (p === 'woon' || p === 'reis' || p === 'leven') uit.add(p)
    else if (p === 'zorg') uit.add('leven')
  }
  return [...uit]
}

/**
 * Zet gekozen soorten terug in polissen. Waarden die de vier soorten niet
 * kennen (zorg, anders) blijven staan zolang ze niet botsen met de keuze.
 */
export function soortenNaarPolissen(
  bestaand: readonly string[] | null | undefined,
  soorten: readonly Soort[],
): Polis[] {
  const gekozen = new Set(soorten)
  const uit: Polis[] = []
  const bewaar = (p: Polis) => {
    if (!uit.includes(p)) uit.push(p)
  }
  const oud = new Set(bestaand ?? [])

  if (gekozen.has('motor')) bewaar('auto')
  if (gekozen.has('woon')) bewaar('woon')
  if (gekozen.has('reis')) bewaar('reis')
  if (gekozen.has('leven')) bewaar(oud.has('zorg') && !oud.has('leven') ? 'zorg' : 'leven')
  if (gekozen.has('leven') && oud.has('leven') && oud.has('zorg')) bewaar('zorg')
  if (oud.has('anders')) bewaar('anders')

  return uit.length > 0 ? uit : ['geen']
}

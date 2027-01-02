import { and, desc, eq, gt } from 'drizzle-orm'

import { db } from '@/db'
import { companies, premiums, verzekeringAanvragen } from '@/db/schema'
import {
  dekkingGeldig,
  maakReferentie,
  type AanvraagInvoer,
  type AanvraagItem,
  type AanvraagStatus,
} from '@/lib/validators/aanvraag.schema'

/** Fout met een melding die de gebruiker mag zien. Alle andere fouten blijven intern. */
export class AanvraagFout extends Error {}

const kolommen = {
  id: verzekeringAanvragen.id,
  referentie: verzekeringAanvragen.referentie,
  companyNaam: verzekeringAanvragen.companyNaam,
  insuranceType: verzekeringAanvragen.insuranceType,
  maandPremie: verzekeringAanvragen.maandPremie,
  valuta: verzekeringAanvragen.valuta,
  eigenRisico: verzekeringAanvragen.eigenRisico,
  gekozenDekking: verzekeringAanvragen.gekozenDekking,
  naam: verzekeringAanvragen.naam,
  email: verzekeringAanvragen.email,
  telefoon: verzekeringAanvragen.telefoon,
  opmerking: verzekeringAanvragen.opmerking,
  status: verzekeringAanvragen.status,
  createdAt: verzekeringAanvragen.createdAt,
}

export async function maakAanvraag(
  gebruiker: { id: string; name: string; email: string },
  invoer: AanvraagInvoer,
): Promise<{ referentie: string }> {
  // Pakket en maatschappij altijd uit de database halen, nooit uit de browser.
  const [pakket] = await db
    .select({
      premiumId: premiums.id,
      companyId: companies.id,
      companyNaam: companies.name,
      insuranceType: premiums.insuranceType,
      maandPremie: premiums.monthlyPremium,
      valuta: premiums.currency,
      eigenRisico: premiums.deductible,
      dekking: premiums.coverage,
    })
    .from(premiums)
    .innerJoin(companies, eq(premiums.companyId, companies.id))
    .where(eq(premiums.id, invoer.premiumId))
    .limit(1)

  if (!pakket) throw new AanvraagFout('Dit pakket bestaat niet meer.')
  if (!dekkingGeldig(pakket.dekking, invoer.gekozenDekking)) {
    throw new AanvraagFout('De gekozen dekking hoort niet bij dit pakket.')
  }

  // Dubbele aanvraag voor hetzelfde pakket in de afgelopen 24 uur voorkomen.
  const gisteren = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const [bestaand] = await db
    .select({ referentie: verzekeringAanvragen.referentie })
    .from(verzekeringAanvragen)
    .where(
      and(
        eq(verzekeringAanvragen.userId, gebruiker.id),
        eq(verzekeringAanvragen.premiumId, pakket.premiumId),
        gt(verzekeringAanvragen.createdAt, gisteren),
      ),
    )
    .limit(1)
  if (bestaand) {
    throw new AanvraagFout(`Je hebt dit pakket al aangevraagd (referentie ${bestaand.referentie}).`)
  }

  // Kleine kans op een dubbele referentie: een paar keer opnieuw proberen.
  for (let poging = 0; poging < 5; poging++) {
    const referentie = maakReferentie()
    try {
      await db.insert(verzekeringAanvragen).values({
        referentie,
        userId: gebruiker.id,
        companyId: pakket.companyId,
        premiumId: pakket.premiumId,
        companyNaam: pakket.companyNaam,
        insuranceType: pakket.insuranceType,
        maandPremie: pakket.maandPremie,
        valuta: pakket.valuta,
        eigenRisico: pakket.eigenRisico,
        gekozenDekking: invoer.gekozenDekking,
        naam: gebruiker.name,
        email: gebruiker.email,
        telefoon: invoer.telefoon || null,
        opmerking: invoer.opmerking || null,
      })
      return { referentie }
    } catch (err) {
      const code = (err as { code?: string; cause?: { code?: string } }).cause?.code ?? (err as { code?: string }).code
      if (code !== '23505') throw err // alleen bij dubbele referentie opnieuw proberen
    }
  }
  throw new AanvraagFout('Aanvraag opslaan is niet gelukt. Probeer het opnieuw.')
}

export async function leesMijnAanvragen(userId: string): Promise<AanvraagItem[]> {
  return db
    .select(kolommen)
    .from(verzekeringAanvragen)
    .where(eq(verzekeringAanvragen.userId, userId))
    .orderBy(desc(verzekeringAanvragen.createdAt)) as Promise<AanvraagItem[]>
}

/** Eigenaar of admin. Voor een vreemde aanvraag komt hetzelfde antwoord als voor een onbestaande. */
export async function leesAanvraag(
  id: number,
  gebruiker: { id: string; isAdmin: boolean },
): Promise<AanvraagItem | null> {
  const [rij] = await db
    .select({ ...kolommen, userId: verzekeringAanvragen.userId })
    .from(verzekeringAanvragen)
    .where(eq(verzekeringAanvragen.id, id))
    .limit(1)
  if (!rij) return null
  if (!gebruiker.isAdmin && rij.userId !== gebruiker.id) return null
  const { userId: _u, ...rest } = rij
  return rest as AanvraagItem
}

export async function leesAlleAanvragen(): Promise<AanvraagItem[]> {
  return db
    .select(kolommen)
    .from(verzekeringAanvragen)
    .orderBy(desc(verzekeringAanvragen.createdAt)) as Promise<AanvraagItem[]>
}

export async function zetAanvraagStatus(id: number, status: AanvraagStatus) {
  await db
    .update(verzekeringAanvragen)
    .set({ status, updatedAt: new Date() })
    .where(eq(verzekeringAanvragen.id, id))
}

import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { and, asc, eq, ne } from 'drizzle-orm'
import { z } from 'zod'

import { db } from '@/db'
import { companies, premiums, verzekeringAanvragen } from '@/db/schema'
import { auth } from '@/lib/auth'
import { AanvraagFout, maakAanvraag } from '@/lib/services/aanvragen'

async function huidigeGebruiker() {
  const session = await auth.api.getSession({ headers: getRequest().headers })
  if (!session?.user) throw new Error('Niet ingelogd.')
  return session.user
}

export const haalPremieKeuzes = createServerFn({ method: 'GET' }).handler(async () =>
  db
    .select({
      id: premiums.id,
      soort: premiums.insuranceType,
      bedrijf: companies.name,
      land: companies.region,
      bedrag: premiums.monthlyPremium,
      valuta: premiums.currency,
    })
    .from(premiums)
    .innerJoin(companies, eq(premiums.companyId, companies.id))
    .orderBy(asc(companies.region), asc(premiums.insuranceType), asc(premiums.monthlyPremium)),
)

/**
 * Snelle aanvraag (bijvoorbeeld bij het registreren of via de chatbot).
 * Schrijft in dezelfde tabel als de aanvraagknop (verzekering_aanvragen),
 * met alle dekking van het pakket. Heeft de gebruiker dit pakket al lopen,
 * dan gebeurt er niets, zodat er nooit dubbele aanvragen ontstaan.
 */
export const vraagPremieAan = createServerFn({ method: 'POST' })
  .validator(z.number().int().positive())
  .handler(async ({ data }) => {
    const user = await huidigeGebruiker()

    const [lopend] = await db
      .select({ id: verzekeringAanvragen.id })
      .from(verzekeringAanvragen)
      .where(
        and(
          eq(verzekeringAanvragen.userId, user.id),
          eq(verzekeringAanvragen.premiumId, data),
          ne(verzekeringAanvragen.status, 'geannuleerd'),
        ),
      )
      .limit(1)
    if (lopend) return { nieuw: false }

    const [pakket] = await db
      .select({ dekking: premiums.coverage })
      .from(premiums)
      .where(eq(premiums.id, data))
      .limit(1)
    if (!pakket) throw new AanvraagFout('Dit pakket bestaat niet meer.')

    await maakAanvraag(
      { id: user.id, name: user.name ?? user.email, email: user.email },
      { premiumId: data, gekozenDekking: pakket.dekking, akkoord: true },
    )
    return { nieuw: true }
  })

import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { asc, desc, eq } from 'drizzle-orm'
import { z } from 'zod'

import { db } from '@/db'
import { companies, premieAanvragen, premiums } from '@/db/schema'
import { auth } from '@/lib/auth'

async function huidigeGebruiker() {
  const session = await auth.api.getSession({ headers: getRequest().headers })
  if (!session?.user) throw new Error('Niet ingelogd.')
  return session.user.id
}

const premieVelden = {
  soort: premiums.insuranceType,
  bedrijf: companies.name,
  land: companies.region,
  bedrag: premiums.monthlyPremium,
  valuta: premiums.currency,
}

export const haalPremieKeuzes = createServerFn({ method: 'GET' }).handler(async () =>
  db
    .select({ id: premiums.id, ...premieVelden })
    .from(premiums)
    .innerJoin(companies, eq(premiums.companyId, companies.id))
    .orderBy(asc(companies.region), asc(premiums.insuranceType), asc(premiums.monthlyPremium)),
)

export const haalMijnAanvragen = createServerFn({ method: 'GET' }).handler(async () => {
  const userId = await huidigeGebruiker()
  return db
    .select({ id: premieAanvragen.id, ...premieVelden })
    .from(premieAanvragen)
    .innerJoin(premiums, eq(premieAanvragen.premiumId, premiums.id))
    .innerJoin(companies, eq(premiums.companyId, companies.id))
    .where(eq(premieAanvragen.userId, userId))
    .orderBy(desc(premieAanvragen.createdAt))
})

export const vraagPremieAan = createServerFn({ method: 'POST' })
  .validator(z.number().int().positive())
  .handler(async ({ data }) => {
    const userId = await huidigeGebruiker()
    // Twee keer dezelfde premie aanvragen doet niets
    await db.insert(premieAanvragen).values({ userId, premiumId: data }).onConflictDoNothing()
  })

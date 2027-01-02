import { eq, and, avg, ne } from 'drizzle-orm'
import { db } from '@/db'
import { companies, premiums, reviews } from '@/db/schema'
import { companies as seedCompanies, getCompanyBySlug, getCompaniesByRegion } from '@/lib/data/companies'
import { getQuotes, getQuotesForCompany, quoteData } from '@/lib/data/quotes'
import type { InsuranceType, Quote, Region } from '@/lib/types/insurance'
import type { ReviewInput } from '@/lib/validators/review.schema'
import { analyseerReview } from '@/lib/services/review-moderatie'

export interface StoredReview {
  id: number
  companySlug: string
  companyName?: string
  userId: string
  userName: string
  rating: number
  title: string
  body: string
  createdAt: Date
}

async function useDatabase(): Promise<boolean> {
  return Boolean(process.env.DATABASE_URL)
}

export async function listCompanies(region?: Region) {
  if (!(await useDatabase())) {
    return region ? getCompaniesByRegion(region) : seedCompanies
  }

  const rows = region
    ? await db.select().from(companies).where(eq(companies.region, region))
    : await db.select().from(companies)

  if (rows.length === 0) {
    return region ? getCompaniesByRegion(region) : seedCompanies
  }

  return rows.map((row) => ({
    slug: row.slug,
    name: row.name,
    logoInitial: row.logoInitial,
    logoUrl: row.logoUrl ?? undefined,
    homepageImage: row.homepageImage ?? undefined,
    region: row.region,
    website: row.website,
    description: row.description,
  }))
}

export async function getCompany(slug: string) {
  if (!(await useDatabase())) {
    return getCompanyBySlug(slug) ?? null
  }

  const [row] = await db.select().from(companies).where(eq(companies.slug, slug)).limit(1)
  if (!row) {
    return getCompanyBySlug(slug) ?? null
  }

  return {
    slug: row.slug,
    name: row.name,
    logoInitial: row.logoInitial,
    logoUrl: row.logoUrl ?? undefined,
    homepageImage: row.homepageImage ?? undefined,
    region: row.region,
    website: row.website,
    description: row.description,
  }
}

async function getGemiddeldeRatings(): Promise<Map<number, number>> {
  const rows = await db
    .select({ companyId: reviews.companyId, avgRating: avg(reviews.rating) })
    .from(reviews)
    .where(ne(reviews.moderatieStatus, 'afgewezen'))
    .groupBy(reviews.companyId)

  return new Map(rows.map((r) => [r.companyId, Number(r.avgRating)]))
}

export async function fetchQuotes(region: Region, type: InsuranceType): Promise<Quote[]> {
  if (!(await useDatabase())) {
    return getQuotes(region, type)
  }

  const rows = await db
    .select({
      premiumId: premiums.id,
      companyId: companies.id,
      slug: companies.slug,
      name: companies.name,
      logoInitial: companies.logoInitial,
      monthlyPremium: premiums.monthlyPremium,
      currency: premiums.currency,
      deductible: premiums.deductible,
      rating: premiums.rating,
      coverage: premiums.coverage,
      badge: premiums.badge,
    })
    .from(premiums)
    .innerJoin(companies, eq(premiums.companyId, companies.id))
    .where(and(eq(companies.region, region), eq(premiums.insuranceType, type)))

  if (rows.length === 0) {
    return getQuotes(region, type)
  }

  const gemiddeldeRatings = await getGemiddeldeRatings()

  return rows.map((row) => ({
    premiumId: row.premiumId,
    companySlug: row.slug,
    insurer: row.name,
    logoInitial: row.logoInitial,
    monthlyPremium: row.monthlyPremium,
    currency: row.currency,
    deductible: row.deductible,
    rating: gemiddeldeRatings.get(row.companyId) ?? row.rating,
    coverage: row.coverage,
    badge: row.badge as Quote['badge'] | undefined,
  }))
}

export async function fetchCompanyPremiums(slug: string): Promise<Quote[]> {
  if (!(await useDatabase())) {
    return getQuotesForCompany(slug)
  }

  const [company] = await db.select().from(companies).where(eq(companies.slug, slug)).limit(1)
  if (!company) {
    return getQuotesForCompany(slug)
  }

  const rows = await db
    .select()
    .from(premiums)
    .where(eq(premiums.companyId, company.id))

  if (rows.length === 0) {
    return getQuotesForCompany(slug)
  }

  return rows.map((row) => ({
    premiumId: row.id,
    companySlug: slug,
    insurer: company.name,
    logoInitial: company.logoInitial,
    monthlyPremium: row.monthlyPremium,
    currency: row.currency,
    deductible: row.deductible,
    rating: row.rating,
    coverage: row.coverage,
    badge: row.badge as Quote['badge'] | undefined,
    insuranceType: row.insuranceType,
  }))
}

export async function listReviews(companySlug: string): Promise<StoredReview[]> {
  if (!(await useDatabase())) {
    return []
  }

  const [company] = await db.select().from(companies).where(eq(companies.slug, companySlug)).limit(1)
  if (!company) return []

  const rows = await db
    .select()
    .from(reviews)
    .where(and(eq(reviews.companyId, company.id), ne(reviews.moderatieStatus, 'afgewezen')))
    .orderBy(reviews.createdAt)

  return rows.map((row) => ({
    id: row.id,
    companySlug,
    userId: row.userId,
    userName: row.userName,
    rating: row.rating,
    title: row.title,
    body: row.body,
    createdAt: row.createdAt ?? new Date(),
  }))
}

export async function listUserReviews(userId: string): Promise<StoredReview[]> {
  if (!(await useDatabase())) {
    return []
  }

  const rows = await db
    .select({
      id: reviews.id,
      companySlug: companies.slug,
      companyName: companies.name,
      userId: reviews.userId,
      userName: reviews.userName,
      rating: reviews.rating,
      title: reviews.title,
      body: reviews.body,
      createdAt: reviews.createdAt,
    })
    .from(reviews)
    .innerJoin(companies, eq(reviews.companyId, companies.id))
    .where(eq(reviews.userId, userId))
    .orderBy(reviews.createdAt)

  return rows.map((row) => ({
    id: row.id,
    companySlug: row.companySlug,
    companyName: row.companyName,
    userId: row.userId,
    userName: row.userName,
    rating: row.rating,
    title: row.title,
    body: row.body,
    createdAt: row.createdAt ?? new Date(),
  }))
}

export async function createReview(
  input: ReviewInput,
  user: { id: string; name: string },
): Promise<{ id: number }> {
  const company = await getCompany(input.companySlug)
  if (!company) {
    throw new Error('Maatschappij niet gevonden')
  }

  if (!(await useDatabase())) {
    throw new Error('Database niet beschikbaar. Start PostgreSQL om reviews op te slaan.')
  }

  let [dbCompany] = await db.select().from(companies).where(eq(companies.slug, input.companySlug)).limit(1)

  if (!dbCompany) {
    ;[dbCompany] = await db
      .insert(companies)
      .values({
        slug: company.slug,
        name: company.name,
        logoInitial: company.logoInitial,
        logoUrl: company.logoUrl ?? null,
        homepageImage: company.homepageImage ?? null,
        region: company.region,
        website: company.website,
        description: company.description,
      })
      .returning()
  }

  const [existingReview] = await db
    .select({ id: reviews.id })
    .from(reviews)
    .where(and(eq(reviews.companyId, dbCompany.id), eq(reviews.userId, user.id)))
    .limit(1)

  if (existingReview) {
    throw new Error('Je hebt al een review geplaatst voor deze maatschappij')
  }

  const [saved] = await db
    .insert(reviews)
    .values({
      companyId: dbCompany.id,
      userId: user.id,
      userName: user.name,
      rating: input.rating,
      title: input.title,
      body: input.body,
    })
    .returning()

  // Spamcontrole op de achtergrond: de gebruiker wacht er niet op en een fout
  // hierin mag het plaatsen van de review nooit laten mislukken.
  void analyseerReview(saved.id).catch((err) => console.error('[review-analyse]', err))

  return { id: saved.id }
}

// ---------------------------------------------------------------------------
// Seeding
// ---------------------------------------------------------------------------

/**
 * Seedt uitsluitend de maatschappij-data (companies-tabel), inclusief
 * logoUrl/homepageImage. Bewust los van premies gehouden, zodat dit los kan
 * draaien van wie de premie-data seedt (voorkomt dat jullie elkaars werk
 * overschrijven).
 */
export async function seedCompaniesTable() {
  let created = 0
  let updated = 0

  for (const company of seedCompanies) {
    const [existing] = await db.select().from(companies).where(eq(companies.slug, company.slug)).limit(1)

    const values = {
      name: company.name,
      logoInitial: company.logoInitial,
      logoUrl: company.logoUrl ?? null,
      homepageImage: company.homepageImage ?? null,
      region: company.region,
      website: company.website,
      description: company.description,
    }

    if (existing) {
      await db.update(companies).set(values).where(eq(companies.id, existing.id))
      updated++
      continue
    }

    await db.insert(companies).values({ slug: company.slug, ...values })
    created++
  }

  return { created, updated, total: seedCompanies.length }
}

/**
 * Seedt zowel companies als premies in één keer, gebaseerd op de hardcoded
 * data. Blijft bestaan voor wie het complete pakket in één keer wil vullen,
 * maar overlapt met seedCompaniesTable() hierboven — gebruik niet allebei tegen
 * dezelfde lege database zonder overleg met wie de premies seedt.
 */
export async function seedDatabase() {
  for (const company of seedCompanies) {
    const [existing] = await db.select().from(companies).where(eq(companies.slug, company.slug)).limit(1)
    if (existing) continue

    const [inserted] = await db
      .insert(companies)
      .values({
        slug: company.slug,
        name: company.name,
        logoInitial: company.logoInitial,
        logoUrl: company.logoUrl ?? null,
        homepageImage: company.homepageImage ?? null,
        region: company.region,
        website: company.website,
        description: company.description,
      })
      .returning()

    for (const [region, types] of Object.entries(quoteData)) {
      if (region !== company.region) continue
      for (const [type, quotes] of Object.entries(types)) {
        for (const quote of quotes) {
          if (quote.companySlug !== company.slug) continue
          await db.insert(premiums).values({
            companyId: inserted.id,
            insuranceType: type as InsuranceType,
            monthlyPremium: quote.monthlyPremium,
            currency: quote.currency,
            deductible: quote.deductible,
            rating: quote.rating,
            coverage: quote.coverage,
            badge: quote.badge ?? null,
          })
        }
      }
    }
  }
}

/**
 * Seedt de premiums-tabel op basis van quoteData, gekoppeld aan companies
 * die al in de database staan (via companySlug -> companyId). Bewust los
 * van seedCompaniesTable() gehouden — raakt de companies-tabel niet aan,
 * dus dit kan veilig los draaien nadat de maatschappijen al geseed zijn.
 */
export async function seedPremiumsTable() {
  let created = 0
  let updated = 0
  let skippedNoCompany = 0

  for (const [region, types] of Object.entries(quoteData)) {
    for (const [type, quotes] of Object.entries(types)) {
      for (const quote of quotes) {
        const [company] = await db
          .select({ id: companies.id })
          .from(companies)
          .where(eq(companies.slug, quote.companySlug))
          .limit(1)

        if (!company) {
          console.warn(`Geen maatschappij gevonden voor slug "${quote.companySlug}" (${region}/${type}) — overgeslagen.`)
          skippedNoCompany++
          continue
        }

        const [existing] = await db
          .select({ id: premiums.id })
          .from(premiums)
          .where(
            and(
              eq(premiums.companyId, company.id),
              eq(premiums.insuranceType, type as InsuranceType),
            ),
          )
          .limit(1)

        const values = {
          monthlyPremium: quote.monthlyPremium,
          currency: quote.currency,
          deductible: quote.deductible,
          rating: quote.rating,
          coverage: quote.coverage,
          badge: quote.badge ?? null,
        }

        if (existing) {
          await db.update(premiums).set(values).where(eq(premiums.id, existing.id))
          updated++
        } else {
          await db.insert(premiums).values({
            companyId: company.id,
            insuranceType: type as InsuranceType,
            ...values,
          })
          created++
        }
      }
    }
  }

  return { created, updated, skippedNoCompany }
}
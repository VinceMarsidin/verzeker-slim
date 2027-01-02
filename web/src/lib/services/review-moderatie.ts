import { desc, eq, ne, sql } from 'drizzle-orm'

import { db } from '@/db'
import { reviews, reviewModeratieLog } from '@/db/schema'
import { bepaalAnalyse } from '@/lib/services/review-analyse'
import type { ModeratieStatus } from '@/lib/validators/moderatie.schema'

const ADMIN_BESLUIT: ModeratieStatus[] = ['goedgekeurd', 'afgewezen']

/**
 * Analyseert één review en slaat score, redenen en (eventueel) de status op.
 * Een besluit van een beheerder (goedgekeurd/afgewezen) wordt nooit door de
 * analyse overschreven. Verwijdert nooit iets.
 */
export async function analyseerReview(id: number) {
  const [review] = await db.select().from(reviews).where(eq(reviews.id, id)).limit(1)
  if (!review) return null
  if (ADMIN_BESLUIT.includes(review.moderatieStatus as ModeratieStatus)) return null

  const anderen = await db
    .select({ body: reviews.body })
    .from(reviews)
    .where(ne(reviews.id, id))
    .limit(1000)

  const resultaat = await bepaalAnalyse({ title: review.title, body: review.body }, anderen)

  await db
    .update(reviews)
    .set({
      spamScore: resultaat.score,
      spamRedenen: resultaat.redenen,
      analyseBron: resultaat.bron,
      geanalyseerdOp: new Date(),
      moderatieStatus: resultaat.status,
    })
    .where(eq(reviews.id, id))

  if (resultaat.status === 'gemarkeerd' && review.moderatieStatus !== 'gemarkeerd') {
    await db.insert(reviewModeratieLog).values({
      reviewId: review.id,
      reviewTitel: review.title,
      gebruikerNaam: review.userName,
      adminId: null,
      adminNaam: null,
      actie: 'ai_markering',
      vorigeStatus: review.moderatieStatus,
      nieuweStatus: 'gemarkeerd',
      opmerking: `Score ${resultaat.score}: ${resultaat.redenen.join('; ')}`.slice(0, 500),
    })
  }
  return resultaat
}

/** Analyseert maximaal `max` reviews die nog niet gecontroleerd zijn. */
export async function analyseerOngecontroleerd(max = 20) {
  const rijen = await db
    .select({ id: reviews.id })
    .from(reviews)
    .where(eq(reviews.moderatieStatus, 'niet_gecontroleerd'))
    .orderBy(desc(reviews.createdAt))
    .limit(max)

  let verwerkt = 0
  for (const { id } of rijen) {
    await analyseerReview(id).catch((e) => console.error('[review-analyse]', e))
    verwerkt++
  }

  const [{ over }] = await db
    .select({ over: sql<number>`count(*)::int` })
    .from(reviews)
    .where(eq(reviews.moderatieStatus, 'niet_gecontroleerd'))
  return { verwerkt, over }
}

/** Legt een besluit van een beheerder vast en past de status aan. */
export async function pasBesluitToe(
  id: number,
  besluit: 'goedgekeurd' | 'afgewezen' | 'gemarkeerd',
  admin: { id: string; naam: string },
  opmerking?: string,
) {
  const [review] = await db.select().from(reviews).where(eq(reviews.id, id)).limit(1)
  if (!review) throw new Error('Review niet gevonden.')

  await db.update(reviews).set({ moderatieStatus: besluit }).where(eq(reviews.id, id))
  await db.insert(reviewModeratieLog).values({
    reviewId: review.id,
    reviewTitel: review.title,
    gebruikerNaam: review.userName,
    adminId: admin.id,
    adminNaam: admin.naam,
    actie: 'besluit',
    vorigeStatus: review.moderatieStatus,
    nieuweStatus: besluit,
    opmerking: opmerking || null,
  })
}

export async function leesLog(reviewId: number) {
  return db
    .select({
      id: reviewModeratieLog.id,
      actie: reviewModeratieLog.actie,
      vorigeStatus: reviewModeratieLog.vorigeStatus,
      nieuweStatus: reviewModeratieLog.nieuweStatus,
      opmerking: reviewModeratieLog.opmerking,
      adminNaam: reviewModeratieLog.adminNaam,
      createdAt: reviewModeratieLog.createdAt,
    })
    .from(reviewModeratieLog)
    .where(eq(reviewModeratieLog.reviewId, reviewId))
    .orderBy(desc(reviewModeratieLog.createdAt))
}


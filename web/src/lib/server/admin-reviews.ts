import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { desc, eq } from 'drizzle-orm'

import { db } from '@/db'
import { companies, reviews } from '@/db/schema'
import { auth } from '@/lib/auth'
import {
    analyseerOngecontroleerd,
    analyseerReview,
    leesLog,
    pasBesluitToe,
} from '@/lib/services/review-moderatie'
import { modereerInvoerSchema, reviewIdSchema } from '@/lib/validators/moderatie.schema'

async function vereisAdmin() {
    const request = getRequest()
    const session = await auth.api.getSession({ headers: request.headers })

    if (!session?.user) {
        throw new Error('Niet ingelogd.')
    }

    const role = (session.user as { role?: string }).role
    if (role !== 'admin') {
        throw new Error('Geen toegang: adminrechten vereist.')
    }

    return session
}

export const haalAlleReviews = createServerFn({ method: 'GET' }).handler(
    async () => {
        await vereisAdmin()

        const rows = await db
            .select({
                id: reviews.id,
                companyName: companies.name,
                companySlug: companies.slug,
                userName: reviews.userName,
                rating: reviews.rating,
                title: reviews.title,
                body: reviews.body,
                createdAt: reviews.createdAt,
                moderatieStatus: reviews.moderatieStatus,
                spamScore: reviews.spamScore,
                spamRedenen: reviews.spamRedenen,
                analyseBron: reviews.analyseBron,
            })
            .from(reviews)
            .innerJoin(companies, eq(reviews.companyId, companies.id))
            .orderBy(desc(reviews.createdAt))

        return rows
    },
)

export const verwijderReview = createServerFn({ method: 'POST' })
    .validator((id: number) => id)
    .handler(async ({ data: id }) => {
        await vereisAdmin()
        await db.delete(reviews).where(eq(reviews.id, id))
        return { success: true }
    })

export const modereerReview = createServerFn({ method: 'POST' })
    .validator(modereerInvoerSchema)
    .handler(async ({ data }) => {
        const session = await vereisAdmin()
        await pasBesluitToe(
            data.id,
            data.besluit,
            { id: session.user.id, naam: session.user.name ?? session.user.email },
            data.opmerking,
        )
        return { success: true }
    })

export const analyseerReviewFn = createServerFn({ method: 'POST' })
    .validator(reviewIdSchema)
    .handler(async ({ data }) => {
        await vereisAdmin()
        const resultaat = await analyseerReview(data.id)
        return { geanalyseerd: resultaat !== null }
    })

export const analyseerOngecontroleerdFn = createServerFn({ method: 'POST' }).handler(
    async () => {
        await vereisAdmin()
        return analyseerOngecontroleerd(20)
    },
)

export const haalModeratieLog = createServerFn({ method: 'GET' })
    .validator(reviewIdSchema)
    .handler(async ({ data }) => {
        await vereisAdmin()
        return leesLog(data.id)
    })

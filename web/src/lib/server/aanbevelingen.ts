import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'

import { auth } from '@/lib/auth'
import { bouwAanbevelingen, type AanbevelingenResultaat } from '@/lib/services/aanbevelingen'
import { leesProfiel } from '@/lib/services/profiel'

/** Alleen voor ingelogde gebruikers, op basis van het eigen profiel en echte pakketten. */
export const haalMijnAanbevelingen = createServerFn({ method: 'GET' }).handler(
  async (): Promise<AanbevelingenResultaat> => {
    const session = await auth.api.getSession({ headers: getRequest().headers })
    if (!session?.user) throw new Error('Niet ingelogd.')
    return bouwAanbevelingen(session.user.id, await leesProfiel(session.user.id))
  },
)

import { createFileRoute, Navigate, useNavigate } from '@tanstack/react-router'

import { Vragenlijst } from '@/components/profiel/vragenlijst'
import { authClient } from '@/lib/auth-client'
import { getPostLoginPath } from '@/lib/post-login-redirect'

export const Route = createFileRoute('/account/onboarding')({
  component: OnboardingPage,
})

function OnboardingPage() {
  const navigate = useNavigate()
  const { data: session, isPending } = authClient.useSession()

  if (isPending) {
    return <div className="flex min-h-[60vh] items-center justify-center text-sm text-ink-soft">Laden...</div>
  }
  if (!session?.user) return <Navigate to="/account/login" />

  async function klaar() {
    await navigate({ to: await getPostLoginPath() })
  }

  return (
    <div className="bg-paper px-6 py-14">
      <div className="mx-auto max-w-xl rounded-[4px] border border-line bg-paper-raised p-6 sm:p-8">
        <div className="font-mono text-xs uppercase tracking-wide text-stamp-dark">Welkom</div>
        <h1 className="mt-1 font-slab text-3xl font-bold text-ink">Vertel ons wat over jezelf</h1>
        <p className="mb-6 mt-2 text-sm text-ink-soft">
          Met een paar korte vragen laten we suggesties zien die bij jou passen. Je kunt dit overslaan en later
          aanpassen in je profiel.
        </p>
        <Vragenlijst opslaanLabel="Opslaan en verder" onKlaar={klaar} onOverslaan={klaar} />
      </div>
    </div>
  )
}

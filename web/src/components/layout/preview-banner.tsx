import { authClient } from '@/lib/auth-client'
import { setPreviewMode, usePreviewMode } from '@/lib/preview-mode'

export function PreviewBanner() {
  const { data: session } = authClient.useSession()
  const preview = usePreviewMode()
  const role = (session?.user as { role?: string } | undefined)?.role

  if (!preview || role !== 'admin') return null

  return (
    <div className="flex items-center justify-center gap-4 bg-stamp-dark px-4 py-2 text-sm font-medium text-white">
      <span>Gebruikersweergave: je ziet de site als een gewone gebruiker.</span>
      <button type="button" onClick={() => setPreviewMode(false)} className="underline">
        Terug naar beheerder
      </button>
    </div>
  )
}

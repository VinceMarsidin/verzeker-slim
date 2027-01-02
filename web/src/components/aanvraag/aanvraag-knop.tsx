import { useState, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { CheckCircle2, FileText, Loader2, X } from 'lucide-react'
import { Dialog } from 'radix-ui'

import { Button } from '@/components/ui/button'
import { authClient } from '@/lib/auth-client'
import { dienAanvraagIn } from '@/lib/server/aanvragen'
import { insuranceTypes, type InsuranceType } from '@/lib/types/insurance'

export interface AanvraagPakket {
  premiumId?: number
  insurer: string
  monthlyPremium: number
  currency: string
  deductible: number
  coverage: string[]
}

interface AanvraagKnopProps {
  pakket: AanvraagPakket
  insuranceType?: InsuranceType
  size?: 'sm' | 'lg' | 'default'
  className?: string
}

/** Knop + dialoog om direct een aanvraag voor dit pakket in te dienen. */
export function AanvraagKnop({ pakket, insuranceType, size = 'sm', className }: AanvraagKnopProps) {
  const [open, setOpen] = useState(false)
  const typeLabel = insuranceTypes.find((t) => t.value === insuranceType)?.label ?? 'Verzekering'
  const beschikbaar = pakket.premiumId !== undefined

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button
          size={size}
          disabled={!beschikbaar}
          title={beschikbaar ? undefined : 'Aanvragen is alleen mogelijk met de database actief'}
          className={className ?? 'bg-stamp-dark hover:bg-stamp-dark/90'}
        >
          <FileText className="h-4 w-4" /> Aanvragen
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-white p-6 shadow-xl">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="font-slab text-xl font-bold text-ink">
                Aanvraag bij {pakket.insurer}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-ink-soft">
                {typeLabel}, {pakket.currency} {pakket.monthlyPremium} per maand, eigen risico {pakket.currency}{' '}
                {pakket.deductible}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Sluiten"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-paper hover:text-ink"
            >
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>
          <AanvraagInhoud pakket={pakket} onSluiten={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function AanvraagInhoud({ pakket, onSluiten }: { pakket: AanvraagPakket; onSluiten: () => void }) {
  const { data: session, isPending } = authClient.useSession()
  const [gekozen, setGekozen] = useState<string[]>(pakket.coverage)
  const [telefoon, setTelefoon] = useState('')
  const [opmerking, setOpmerking] = useState('')
  const [akkoord, setAkkoord] = useState(false)
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)
  const [referentie, setReferentie] = useState<string | null>(null)

  if (isPending) {
    return <p className="py-6 text-center text-sm text-ink-soft">Laden...</p>
  }

  // Aanvragen kan alleen met een account.
  if (!session?.user) {
    return (
      <div className="space-y-4 text-sm">
        <p className="text-ink">
          Om een aanvraag in te dienen heb je een account nodig. Zo kun je je aanvragen later terugvinden.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild className="bg-stamp-dark hover:bg-stamp-dark/90">
            <Link to="/account/register">Account maken</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/account/login">Ik heb al een account</Link>
          </Button>
        </div>
      </div>
    )
  }

  if (referentie) {
    return (
      <div className="space-y-4 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-green-600" />
        <div>
          <p className="font-slab text-lg font-bold text-ink">Aanvraag verstuurd</p>
          <p className="mt-1 text-sm text-ink-soft">
            Je referentienummer is <span className="font-mono font-semibold text-ink">{referentie}</span>. Bewaar dit
            nummer.
          </p>
        </div>
        <p className="text-xs text-ink-soft">
          We hebben je aanvraag vastgelegd. De maatschappij neemt zo nodig contact met je op via {session.user.email}.
        </p>
        <Button onClick={onSluiten} className="bg-stamp-dark hover:bg-stamp-dark/90">
          Sluiten
        </Button>
      </div>
    )
  }

  function wissel(dekking: string) {
    setGekozen((g) => (g.includes(dekking) ? g.filter((d) => d !== dekking) : [...g, dekking]))
  }

  async function verstuur(e: FormEvent) {
    e.preventDefault()
    if (pakket.premiumId === undefined) return
    setFout(null)
    if (gekozen.length === 0) return setFout('Kies minstens een dekking.')
    if (!akkoord) return setFout('Ga akkoord om de aanvraag te versturen.')
    setBezig(true)
    try {
      const r = await dienAanvraagIn({
        data: {
          premiumId: pakket.premiumId,
          gekozenDekking: gekozen,
          telefoon: telefoon.trim() || undefined,
          opmerking: opmerking.trim() || undefined,
          akkoord: true,
        },
      })
      setReferentie(r.referentie)
    } catch (err) {
      setFout(err instanceof Error && err.message ? err.message : 'Versturen is niet gelukt. Probeer het opnieuw.')
    } finally {
      setBezig(false)
    }
  }

  return (
    <form onSubmit={verstuur} className="space-y-5 text-sm">
      <fieldset>
        <legend className="mb-2 font-semibold text-ink">Gewenste dekking</legend>
        <div className="space-y-1.5">
          {pakket.coverage.map((d) => (
            <label key={d} className="flex cursor-pointer items-center gap-2 text-ink">
              <input
                type="checkbox"
                checked={gekozen.includes(d)}
                onChange={() => wissel(d)}
                className="h-4 w-4 accent-[#c2410c]"
              />
              {d}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="rounded-md bg-paper p-3 text-ink-soft">
        <p>
          <span className="font-medium text-ink">{session.user.name}</span>
        </p>
        <p>{session.user.email}</p>
      </div>

      <div>
        <label htmlFor="aanvraag-tel" className="mb-1 block text-ink">
          Telefoonnummer <span className="text-ink-soft">(optioneel)</span>
        </label>
        <input
          id="aanvraag-tel"
          type="tel"
          value={telefoon}
          onChange={(e) => setTelefoon(e.target.value)}
          maxLength={30}
          className="w-full rounded-md border border-line px-3 py-2 outline-none focus:border-stamp-dark"
        />
      </div>

      <div>
        <label htmlFor="aanvraag-opm" className="mb-1 block text-ink">
          Opmerking <span className="text-ink-soft">(optioneel)</span>
        </label>
        <textarea
          id="aanvraag-opm"
          value={opmerking}
          onChange={(e) => setOpmerking(e.target.value)}
          maxLength={1000}
          rows={3}
          className="w-full resize-none rounded-md border border-line px-3 py-2 outline-none focus:border-stamp-dark"
        />
      </div>

      <label className="flex cursor-pointer items-start gap-2 text-ink-soft">
        <input
          type="checkbox"
          checked={akkoord}
          onChange={(e) => setAkkoord(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-[#c2410c]"
        />
        <span>
          Ik ga ermee akkoord dat VerzekerSlim mijn gegevens opslaat voor deze aanvraag. De premie is indicatief en
          geen aanbod.
        </span>
      </label>

      {fout && (
        <p role="alert" className="text-red-600">
          {fout}
        </p>
      )}

      <Button type="submit" disabled={bezig} className="w-full bg-stamp-dark hover:bg-stamp-dark/90">
        {bezig && <Loader2 className="h-4 w-4 animate-spin" />}
        Aanvraag versturen
      </Button>
    </form>
  )
}

import { useQuery } from '@tanstack/react-query'
import { haalAanbevelingen } from '@/lib/server/admin-aanbevelingen'

export function AanbevelingenSectie() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['admin-aanbevelingen'],
    queryFn: () => haalAanbevelingen(),
  })

  if (isPending) return <p className="text-ink-soft">Laden...</p>
  if (isError) return <p className="text-red-600">Aanbevelingen laden is mislukt.</p>

  return (
    <section>
      <h2 className="font-slab text-2xl font-bold text-ink">Aanbevelingen</h2>
      <p className="mt-1 text-ink-soft">Welke verzekering kunnen we elke klant aanraden?</p>
      {data.length === 0 ? (
        <p className="mt-6 text-ink-soft">Er zijn nog geen klanten geregistreerd.</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-lg border border-line bg-white">
          <table className="w-full text-left text-sm text-ink">
            <thead>
              <tr className="border-b border-line">
                <th className="p-3">Klant</th>
                <th className="p-3">Heeft</th>
                <th className="p-3">Ontbreekt</th>
                <th className="p-3">Advies</th>
              </tr>
            </thead>
            <tbody>
              {data.map((k) => (
                <tr key={k.id} className="border-b border-line last:border-0">
                  <td className="p-3">
                    {k.naam}
                    <div className="text-ink-soft">{k.email}</div>
                  </td>
                  <td className="p-3">{k.heeft ? k.heeft.join(', ') || 'niets' : 'niet opgegeven'}</td>
                  <td className="p-3">{k.ontbreekt.join(', ') || '-'}</td>
                  <td className="p-3 font-semibold">{k.advies ? `${k.advies}verzekering` : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

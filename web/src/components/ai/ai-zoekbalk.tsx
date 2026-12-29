import { useState } from 'react'
import { Button } from '@/components/ui/button'

const BOT_URL = 'http://localhost:8000/chat'

export function AiZoekbalk() {
  const [vraag, setVraag] = useState('')
  const [antwoord, setAntwoord] = useState('')
  const [bezig, setBezig] = useState(false)

  async function zoek(e: React.FormEvent) {
    e.preventDefault()
    if (!vraag.trim()) return
    setBezig(true)
    try {
      const res = await fetch(BOT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bericht: vraag }),
      })
      if (!res.ok) throw new Error()
      const data = (await res.json()) as { antwoord: string }
      setAntwoord(data.antwoord)
    } catch {
      setAntwoord('De AI-bot is niet bereikbaar. Draait het Python-programma?')
    } finally {
      setBezig(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-8 pt-6">
      <form onSubmit={zoek} className="flex gap-2">
        <input
          value={vraag}
          onChange={(e) => setVraag(e.target.value)}
          placeholder="Vraag de bot, bijv. goedkoopste autoverzekering in Suriname"
          className="flex-1 rounded-[4px] border border-line bg-white px-4 py-2 text-sm text-ink"
        />
        <Button type="submit" disabled={bezig} className="bg-stamp-dark hover:bg-stamp-dark/90">
          {bezig ? 'Zoeken...' : 'Vraag'}
        </Button>
      </form>
      {antwoord && (
        <p className="mt-3 whitespace-pre-line rounded-[4px] border border-line bg-white p-4 text-sm text-ink">
          {antwoord}
        </p>
      )}
    </div>
  )
}

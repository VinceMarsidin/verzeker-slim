/**
 * Dunne client voor Ollama. Alleen server-side gebruiken: nooit importeren
 * vanuit een component, de configuratie komt uit process.env.
 *
 *   OLLAMA_BASE_URL=http://localhost:11434
 *   OLLAMA_MODEL=llama3.1:8b
 */

export class LlmUnavailableError extends Error {
  constructor(message = 'AI-model is niet beschikbaar') {
    super(message)
    this.name = 'LlmUnavailableError'
  }
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

interface ChatOptions {
  messages: ChatMessage[]
  /** JSON-schema: dwingt gestructureerde output af (Ollama `format`). */
  format?: object
  maxTokens?: number
  timeoutMs?: number
}

export async function ollamaChat({
  messages,
  format,
  maxTokens = 400,
  timeoutMs = 45_000,
}: ChatOptions): Promise<string> {
  const baseUrl = process.env.OLLAMA_BASE_URL
  const model = process.env.OLLAMA_MODEL
  if (!baseUrl || !model) {
    throw new LlmUnavailableError('OLLAMA_BASE_URL of OLLAMA_MODEL ontbreekt')
  }

  let res: Response
  try {
    res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        ...(format ? { format } : {}),
        options: { temperature: 0.1, num_predict: maxTokens },
      }),
    })
  } catch {
    // Verbinding geweigerd (Ollama draait niet) of time-out.
    throw new LlmUnavailableError()
  }

  if (!res.ok) throw new LlmUnavailableError(`Ollama gaf status ${res.status}`)

  const json = (await res.json()) as { message?: { content?: string } }
  const content = json.message?.content?.trim()
  if (!content) throw new LlmUnavailableError('Leeg antwoord van het model')
  return content
}

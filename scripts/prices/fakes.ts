/** Test helpers: a scriptable fetch that never touches the network. */

export interface FakeReply {
  status?: number
  body?: string
  headers?: Record<string, string>
  /** Final URL after redirects, when different from the request. */
  url?: string
  error?: Error
}

export function fakeFetch(handler: (url: string, call: number) => FakeReply): {
  fetchImpl: typeof fetch
  calls: string[]
} {
  const calls: string[] = []
  const fetchImpl = (async (input: string | URL | Request) => {
    const url = String(input)
    calls.push(url)
    const reply = handler(url, calls.length)
    if (reply.error) throw reply.error
    const response = new Response(reply.body ?? '', {
      status: reply.status ?? 200,
      headers: reply.headers,
    })
    Object.defineProperty(response, 'url', { value: reply.url ?? url })
    return response
  }) as typeof fetch
  return { fetchImpl, calls }
}

export function fakeClock(start = Date.parse('2026-12-08T00:00:00.000Z')) {
  let current = start
  const sleeps: number[] = []
  return {
    now: () => current,
    sleep: async (ms: number) => {
      sleeps.push(ms)
      current += ms
    },
    sleeps,
    advance: (ms: number) => {
      current += ms
    },
  }
}

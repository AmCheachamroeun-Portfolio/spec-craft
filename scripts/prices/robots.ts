/**
 * A small robots.txt reader (RFC 9309 semantics): the group for our product token wins over `*`,
 * the longest matching rule wins, and Allow beats Disallow on a tie. `*` and `$` are supported.
 */

export interface RobotsRules {
  allow: string[]
  disallow: string[]
  crawlDelaySeconds: number | null
  /** True when robots.txt could not be read safely and nothing may be fetched. */
  blockAll: boolean
}

export const ALLOW_ALL: RobotsRules = {
  allow: [],
  disallow: [],
  crawlDelaySeconds: null,
  blockAll: false,
}
export const BLOCK_ALL: RobotsRules = {
  allow: [],
  disallow: [],
  crawlDelaySeconds: null,
  blockAll: true,
}

export function parseRobots(text: string, productToken: string): RobotsRules {
  const token = productToken.toLowerCase()
  interface Group {
    agents: string[]
    allow: string[]
    disallow: string[]
    delay: number | null
  }
  const groups: Group[] = []
  let current: Group | null = null
  let lastWasAgent = false
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim()
    if (!line) continue
    const separator = line.indexOf(':')
    if (separator < 0) continue
    const field = line.slice(0, separator).trim().toLowerCase()
    const value = line.slice(separator + 1).trim()
    if (field === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], allow: [], disallow: [], delay: null }
        groups.push(current)
      }
      current.agents.push(value.toLowerCase())
      lastWasAgent = true
      continue
    }
    lastWasAgent = false
    if (!current) continue
    if (field === 'allow' && value) current.allow.push(value)
    else if (field === 'disallow' && value) current.disallow.push(value)
    else if (field === 'crawl-delay') {
      const seconds = Number(value)
      if (Number.isFinite(seconds) && seconds >= 0) current.delay = seconds
    }
  }
  const specific = groups.filter((g) =>
    g.agents.some((agent) => agent !== '*' && token.includes(agent)),
  )
  const chosen = specific.length > 0 ? specific : groups.filter((g) => g.agents.includes('*'))
  return {
    allow: chosen.flatMap((g) => g.allow),
    disallow: chosen.flatMap((g) => g.disallow),
    crawlDelaySeconds: chosen.reduce<number | null>(
      (max, g) => (g.delay === null ? max : Math.max(max ?? 0, g.delay)),
      null,
    ),
    blockAll: false,
  }
}

function patternToRegExp(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
  return new RegExp(`^${escaped.endsWith('\\$') ? `${escaped.slice(0, -2)}$` : escaped}`)
}

function longestMatch(patterns: string[], path: string): number {
  let best = -1
  for (const pattern of patterns) {
    if (patternToRegExp(pattern).test(path)) best = Math.max(best, pattern.length)
  }
  return best
}

export function isAllowed(rules: RobotsRules, pathAndQuery: string): boolean {
  if (rules.blockAll) return false
  const allowLength = longestMatch(rules.allow, pathAndQuery)
  const disallowLength = longestMatch(rules.disallow, pathAndQuery)
  if (disallowLength < 0) return true
  return allowLength >= disallowLength
}

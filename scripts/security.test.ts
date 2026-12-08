// @vitest-environment node
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')

describe('deployment security headers', () => {
  const config = JSON.parse(read('vercel.json')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[]
  }
  const headers = new Map(
    config.headers.flatMap((h) => h.headers.map((x) => [x.key, x.value] as const)),
  )

  it('sends the basic hardening headers on every route', () => {
    expect(config.headers[0]!.source).toBe('/(.*)')
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(headers.get('Referrer-Policy')).toBeTruthy()
    expect(headers.get('Permissions-Policy')).toContain('camera=()')
    expect(headers.get('X-Frame-Options')).toBe('DENY')
  })

  it('has a content security policy that allows no remote script, frame or object', () => {
    const csp =
      headers.get('Content-Security-Policy-Report-Only') ?? headers.get('Content-Security-Policy')
    expect(csp).toBeTruthy()
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).not.toMatch(/script-src[^;]*(\*|https?:|unsafe-eval|unsafe-inline)/)
  })

  it("lists the hash of index.html's inline script, so editing it without updating the policy fails here", () => {
    const html = read('index.html')
    const inline = /<script>([\s\S]*?)<\/script>/.exec(html)
    expect(inline).not.toBeNull()
    const hash = `sha256-${createHash('sha256').update(inline![1]!).digest('base64')}`
    const csp =
      headers.get('Content-Security-Policy-Report-Only') ?? headers.get('Content-Security-Policy')!
    expect(csp).toContain(`'${hash}'`)
  })
})

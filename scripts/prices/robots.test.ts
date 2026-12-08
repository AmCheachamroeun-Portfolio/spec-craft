// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ALLOW_ALL, BLOCK_ALL, isAllowed, parseRobots } from './robots.ts'

const fixture = readFileSync(new URL('./fixtures/robots.txt', import.meta.url), 'utf8')

describe('robots.txt', () => {
  it('uses the group for our own token before the wildcard group', () => {
    const rules = parseRobots(fixture, 'SpecCraftPriceBot')
    expect(isAllowed(rules, '/cart')).toBe(true)
    expect(isAllowed(rules, '/private/x')).toBe(false)
    expect(isAllowed(rules, '/private/public/page')).toBe(true)
  })
  it('applies the wildcard group to other agents, longest match wins, and reads Crawl-delay', () => {
    const rules = parseRobots(fixture, 'OtherBot')
    expect(isAllowed(rules, '/cart')).toBe(false)
    expect(isAllowed(rules, '/search?q=blocked')).toBe(false)
    expect(isAllowed(rules, '/search?q=allowed')).toBe(true)
    expect(isAllowed(rules, '/products/1')).toBe(true)
    expect(rules.crawlDelaySeconds).toBe(5)
  })
  it('supports wildcards and end anchors', () => {
    const rules = parseRobots('User-agent: *\nDisallow: /*.json$\nDisallow: /tmp*/x', 'bot')
    expect(isAllowed(rules, '/a/b.json')).toBe(false)
    expect(isAllowed(rules, '/a/b.json?x=1')).toBe(true)
    expect(isAllowed(rules, '/tmp123/x')).toBe(false)
  })
  it('an empty Disallow allows everything; blockAll blocks everything', () => {
    expect(isAllowed(parseRobots('User-agent: *\nDisallow:', 'bot'), '/anything')).toBe(true)
    expect(isAllowed(ALLOW_ALL, '/anything')).toBe(true)
    expect(isAllowed(BLOCK_ALL, '/')).toBe(false)
  })
  it('groups consecutive user-agent lines together', () => {
    const rules = parseRobots(
      'User-agent: a\nUser-agent: speccraftpricebot\nDisallow: /x',
      'SpecCraftPriceBot/1.0',
    )
    expect(isAllowed(rules, '/x')).toBe(false)
  })
})

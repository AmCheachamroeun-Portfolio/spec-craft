// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = resolve(fileURLToPath(import.meta.url), '../../..')
const workflow = readFileSync(resolve(root, '.github/workflows/update-prices.yml'), 'utf8')

/** Text-level checks of the scheduled workflow; there is no YAML parser in the project on purpose. */
describe('update-prices workflow', () => {
  it('runs daily at 02:00 Cambodia time (19:00 UTC) and can be started by hand', () => {
    expect(workflow).toMatch(/cron: '0 19 \* \* \*'/)
    expect(workflow).toMatch(/workflow_dispatch:/)
    expect(workflow.match(/cron:/g)).toHaveLength(1)
  })

  it('prevents overlapping runs without cancelling a running one', () => {
    expect(workflow).toMatch(
      /concurrency:\s*\n\s+group: update-prices\s*\n\s+cancel-in-progress: false/,
    )
  })

  it('has a timeout and a standard GitHub-hosted Linux runner', () => {
    expect(workflow).toMatch(/runs-on: ubuntu-latest/)
    const timeout = Number(/timeout-minutes: (\d+)/.exec(workflow)?.[1])
    expect(timeout).toBeGreaterThan(0)
    expect(timeout).toBeLessThanOrEqual(30)
  })

  it('grants no permissions at the top level and only contents: write to the job', () => {
    expect(workflow).toMatch(/^permissions: \{\}$/m)
    const grants = [
      ...workflow.matchAll(
        /^\s+(contents|packages|issues|pull-requests|deployments|actions|id-token|checks|statuses): (read|write)(?:\s+#.*)?$/gm,
      ),
    ]
    expect(grants.map((m) => `${m[1]}: ${m[2]}`)).toEqual(['contents: write'])
  })

  it('uses only well-known actions pinned to a major version, and never runs on untrusted pull requests', () => {
    const uses = [...workflow.matchAll(/uses: ([^\s]+)/g)].map((m) => m[1])
    expect(uses.length).toBeGreaterThan(0)
    for (const action of uses)
      expect(action).toMatch(/^(actions\/[a-z-]+|pnpm\/action-setup)@v\d+$/)
    expect(workflow).not.toMatch(/pull_request/)
  })

  it('validates before and after updating, supports dry runs, and commits only the price file', () => {
    const order = [
      'pnpm prices:check',
      'pnpm prices:update',
      'vitest run scripts src/features/pricing src/features/catalog',
      'git commit',
    ]
    const positions = order.map((needle) => workflow.indexOf(needle))
    expect(positions.every((p) => p > 0)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
    expect(workflow).toMatch(/--dry-run/)
    expect(workflow).toMatch(/inputs\.dry_run != true/)
    expect(workflow).toMatch(/git add src\/features\/pricing\/data\/prices\.json/)
    expect(workflow).toMatch(/Unexpected changes outside the price file/)
  })

  it('does not embed secrets or tokens', () => {
    expect(workflow).not.toMatch(/ghp_|github_pat_|Bearer [A-Za-z0-9]/)
    // Secrets may only appear as commented examples.
    for (const line of workflow.split('\n').filter((l) => l.includes('secrets.')))
      expect(line.trim().startsWith('#')).toBe(true)
  })
})

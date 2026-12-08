import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { priceFileSchema, type PriceFile } from '../../src/features/pricing/priceSchema.ts'

/** Reads and validates the price file. Throws on anything invalid so a broken file is never silently replaced. */
export function readPriceFile(path: string): PriceFile {
  const parsed = priceFileSchema.safeParse(JSON.parse(readFileSync(path, 'utf8')))
  if (!parsed.success) {
    throw new Error(
      `existing price file is invalid: ${parsed.error.issues[0]?.path.join('.')} ${parsed.error.issues[0]?.message}`,
    )
  }
  return parsed.data
}

/** Serialises with a stable key order and a trailing newline so diffs only show real changes. */
export function serializePriceFile(file: PriceFile): string {
  return `${JSON.stringify(file, null, 2)}\n`
}

/**
 * Validates the whole file again, writes it next to the target and renames it into place. A crash
 * leaves either the old file or the new one, never half of one.
 */
export function writePriceFileAtomically(
  path: string,
  file: PriceFile,
  knownCatalogIds: ReadonlySet<string>,
): void {
  const checked = priceFileSchema.parse(file)
  for (const id of Object.keys(checked.entries)) {
    if (!knownCatalogIds.has(id)) throw new Error(`price entry for unknown catalog id "${id}"`)
  }
  const directory = dirname(path)
  if (!existsSync(directory)) mkdirSync(directory, { recursive: true })
  const temp = join(directory, `.prices.${process.pid}.tmp`)
  try {
    writeFileSync(temp, serializePriceFile(checked), { encoding: 'utf8', mode: 0o644 })
    // Read it back through the schema before it replaces anything.
    priceFileSchema.parse(JSON.parse(readFileSync(temp, 'utf8')))
    renameSync(temp, path)
  } finally {
    if (existsSync(temp)) rmSync(temp, { force: true })
  }
}

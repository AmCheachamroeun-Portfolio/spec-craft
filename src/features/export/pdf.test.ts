import { deflateSync, inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { buildPdf } from './pdf'
import type { ExportReport } from './report'

/** Regression: the PDF stretched a near-square capture into a 16:9 box and stored it uncompressed (about 7 MB). */

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (bytes: Buffer) => {
  let c = 0xffffffff
  for (const byte of bytes) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type: string, data: Buffer) => {
  const head = Buffer.alloc(4)
  head.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const tail = Buffer.alloc(4)
  tail.writeUInt32BE(crc32(body))
  return Buffer.concat([head, body, tail])
}
/** A solid-colour RGB PNG, as a data URL. */
function png(width: number, height: number): string {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x55)])
  const data = deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))
  const bytes = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', data),
    chunk('IEND', Buffer.alloc(0)),
  ])
  return `data:image/png;base64,${bytes.toString('base64')}`
}

const report: ExportReport = {
  name: 'Test build',
  generatedAt: '2026-12-08T00:00:00.000Z',
  status: 'compatible',
  lines: [],
  totalUsd: 0,
  unknownCount: 0,
  budgetUsd: null,
  powerW: 100,
  recommendedPsuW: 450,
  psuW: null,
  issues: [],
} as unknown as ExportReport

/** Every content stream of the PDF, inflated, so the drawing operators can be read. */
function contentOf(pdf: Buffer): string {
  const text = pdf.toString('latin1')
  return [...text.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)]
    .map((m) => {
      try {
        return inflateSync(Buffer.from(m[1]!, 'latin1')).toString('latin1')
      } catch {
        return ''
      }
    })
    .join('\n')
}

describe('PDF report screenshot', () => {
  it('keeps the capture proportions instead of forcing 16:9', async () => {
    const blob = await buildPdf(report, png(400, 400))
    const operators = [
      ...contentOf(Buffer.from(await blob.arrayBuffer())).matchAll(
        /([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm/g,
      ),
    ]
    const image = operators.find((m) => Number(m[1]) > 50)
    expect(image, 'no image placement found in the PDF content').toBeDefined()
    expect(Number(image![1]) / Number(image![2])).toBeCloseTo(1, 1)
  })

  it('caps the capture height so it cannot push the parts list off page one', async () => {
    const blob = await buildPdf(report, png(300, 1200))
    const operators = [
      ...contentOf(Buffer.from(await blob.arrayBuffer())).matchAll(
        /([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm/g,
      ),
    ]
    const image = operators.find((m) => Number(m[2]) > 50)
    expect(Number(image![2])).toBeLessThanOrEqual(300.5)
    expect(Number(image![1]) / Number(image![2])).toBeCloseTo(300 / 1200, 2)
  })

  it('compresses the embedded image', async () => {
    const blob = await buildPdf(report, png(1200, 1200))
    // 1200 x 1200 x 3 bytes is 4.3 MB uncompressed; a solid colour compresses to a few kilobytes.
    expect(blob.size).toBeLessThan(200_000)
  })

  it('still produces a PDF without a screenshot', async () => {
    const blob = await buildPdf(report, null)
    expect(blob.size).toBeGreaterThan(500)
  })
})

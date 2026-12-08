import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

/** Stable unique id for builds. Uses the platform UUID generator, with a fallback for old browsers. */
export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * Removes control characters and trims. Used for every user-controlled string we persist or export.
 * Bidirectional overrides and isolates (U+202A-202E, U+2066-2069) and line separators (U+2028-2029) go too,
 * because an imported name could use them to display reversed or misleading text. Zero-width characters stay:
 * Khmer uses them to mark word boundaries.
 */
export function sanitizeText(input: string, maxLength = 80): string {
  // eslint-disable-next-line no-control-regex
  return input.replace(/[\u0000-\u001F\u007F\u2028\u2029\u202A-\u202E\u2066-\u2069]/g, '').trim().slice(0, maxLength)
}

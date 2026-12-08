import type { Build } from './types'

/** Undo/redo for the active build. Pure functions; the build store owns the state. */

export const HISTORY_LIMIT = 100
/** Edits with the same key inside this window collapse into one undo step (typing, slider drags). */
export const COALESCE_MS = 800

export interface History {
  /** Older builds, oldest first. The last entry is what undo restores. */
  past: readonly Build[]
  /** Builds undone and available for redo; the last entry is what redo restores. */
  future: readonly Build[]
  /** Key of the most recent recorded edit, used for coalescing. */
  key: string | null
  at: number
}

export const EMPTY_HISTORY: History = { past: [], future: [], key: null, at: 0 }

/** Records `before` as an undo point. A new edit always clears the redo stack. */
export function record(history: History, before: Build, key: string | null, now: number): History {
  const coalesce =
    key !== null && history.key === key && history.past.length > 0 && now - history.at < COALESCE_MS
  if (coalesce) return { ...history, future: [], at: now }
  return {
    past: [...history.past, before].slice(-HISTORY_LIMIT),
    future: [],
    key,
    at: now,
  }
}

export interface Step {
  build: Build
  history: History
}

export function undo(history: History, current: Build): Step | null {
  const previous = history.past[history.past.length - 1]
  if (!previous) return null
  return {
    build: previous,
    history: {
      past: history.past.slice(0, -1),
      future: [...history.future, current],
      key: null,
      at: 0,
    },
  }
}

export function redo(history: History, current: Build): Step | null {
  const next = history.future[history.future.length - 1]
  if (!next) return null
  return {
    build: next,
    history: {
      past: [...history.past, current].slice(-HISTORY_LIMIT),
      future: history.future.slice(0, -1),
      key: null,
      at: 0,
    },
  }
}

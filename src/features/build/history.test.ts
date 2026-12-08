import { describe, expect, it } from 'vitest'
import { COALESCE_MS, EMPTY_HISTORY, HISTORY_LIMIT, record, redo, undo } from './history'
import { createEmptyBuild, installItem, setPriceOverride } from './model'
import { need } from '@/test-helpers'

const base = createEmptyBuild('History')
const withCpu = installItem(base, need('cpu', 'amd-ryzen-5-7600'))
const withBoard = installItem(withCpu, need('motherboard', 'asus-rog-strix-b550-f-gaming-wifi-ii'))

describe('build history', () => {
  it('undoes and redoes a sequence of edits in order', () => {
    let history = record(EMPTY_HISTORY, base, null, 1000)
    history = record(history, withCpu, null, 2000)
    const first = undo(history, withBoard)
    expect(first?.build).toBe(withCpu)
    const second = undo(first!.history, first!.build)
    expect(second?.build).toBe(base)
    expect(undo(second!.history, second!.build)).toBeNull()

    const back = redo(second!.history, second!.build)
    expect(back?.build).toBe(withCpu)
    const forward = redo(back!.history, back!.build)
    expect(forward?.build).toBe(withBoard)
    expect(redo(forward!.history, forward!.build)).toBeNull()
  })

  it('clears the redo stack when a new edit is made after undoing', () => {
    const history = record(EMPTY_HISTORY, base, null, 1000)
    const stepped = undo(history, withCpu)!
    expect(stepped.history.future).toHaveLength(1)
    const edited = record(stepped.history, stepped.build, null, 5000)
    expect(edited.future).toHaveLength(0)
  })

  it('collapses rapid edits with the same key into one undo step', () => {
    const cpuId = 'amd-ryzen-5-7600'
    let current = base
    let history = EMPTY_HISTORY
    for (let i = 1; i <= 5; i += 1) {
      history = record(history, current, `price:${cpuId}`, 1000 + i * 100)
      current = setPriceOverride(current, cpuId, 100 + i)
    }
    expect(history.past).toHaveLength(1)
    expect(undo(history, current)?.build).toBe(base)
  })

  it('starts a new step when the window has passed or the key changes', () => {
    let history = record(EMPTY_HISTORY, base, 'rename', 1000)
    history = record(history, withCpu, 'rename', 1000 + COALESCE_MS + 1)
    expect(history.past).toHaveLength(2)
    history = record(history, withBoard, 'budget', 1000 + COALESCE_MS + 2)
    expect(history.past).toHaveLength(3)
  })

  it('never collapses edits without a key', () => {
    let history = record(EMPTY_HISTORY, base, null, 1000)
    history = record(history, withCpu, null, 1001)
    expect(history.past).toHaveLength(2)
  })

  it('caps the stack length', () => {
    let history = EMPTY_HISTORY
    for (let i = 0; i < HISTORY_LIMIT + 25; i += 1) history = record(history, base, null, i)
    expect(history.past).toHaveLength(HISTORY_LIMIT)
  })
})

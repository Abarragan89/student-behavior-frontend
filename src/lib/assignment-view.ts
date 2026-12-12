import { useSyncExternalStore } from 'react'
import { isDateString } from './day'

// What the student page's Assignments card shows: one category or all, and a
// date range ("" is Beginning or End). Kept while the teacher moves from
// student to student, so a trimester's range is set once for the whole
// class; it's forgotten when the app or tab closes (sessionStorage). No
// student data is in it.

export type AssignmentView = {
  /** A category's id, or 'all'. */
  category: string
  /** The first day counted ("2026-09-01"), or "" for the beginning. */
  from: string
  /** The last day counted, or "" for the end. */
  to: string
}

const KEY = 'tff:assignment-view'
const EVERYTHING: AssignmentView = { category: 'all', from: '', to: '' }

function read(): AssignmentView {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return EVERYTHING
    const v = JSON.parse(raw) as Partial<Record<keyof AssignmentView, unknown>>
    return {
      // A category the student doesn't have shows as All (shownCategory).
      category:
        typeof v.category === 'string' && v.category.length <= 64
          ? v.category
          : 'all',
      from: isDateString(v.from) ? v.from : '',
      to: isDateString(v.to) ? v.to : '',
    }
  } catch {
    // Storage blocked (some private modes) or a damaged value.
    return EVERYTHING
  }
}

let current: AssignmentView | null = null
const listeners = new Set<() => void>()

function snapshot() {
  current ??= read()
  return current
}

function subscribe(onChange: () => void) {
  listeners.add(onChange)
  return () => listeners.delete(onChange)
}

/** Changes what's shown; the rest stays. */
export function setAssignmentView(change: Partial<AssignmentView>) {
  current = { ...snapshot(), ...change }
  try {
    sessionStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // Kept in memory only.
  }
  for (const l of listeners) l()
}

export function useAssignmentView() {
  return useSyncExternalStore(subscribe, snapshot, () => EVERYTHING)
}

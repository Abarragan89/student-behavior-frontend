// How each class's roster was last left on this device: the tab open
// (Students, Seats or Groups) and whether the seating chart is flipped
// (front of the room at the bottom). Class ids only, no student data, so
// it's fine in localStorage. A substitute's device keeps nothing: on the
// sub link it's remembered while the page is open (see `persist`).

/** What the roster shows: each student, the seating chart, or the groups. */
export type RosterView = 'students' | 'seats' | 'groups'

export type RosterPrefs = { view?: RosterView; flipped?: boolean }

const KEY = 'tff:roster'
/** Enough for every class a teacher has; the oldest drop off. */
const MAX_CLASSES = 60

const VIEWS = new Set<string>(['students', 'seats', 'groups'])

// This visit's prefs, and the sub link's only copy.
const inMemory = new Map<string, RosterPrefs>()

function readSaved(): Map<string, RosterPrefs> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(saved)) return new Map()
    const out = new Map<string, RosterPrefs>()
    for (const entry of saved) {
      if (!Array.isArray(entry) || typeof entry[0] !== 'string') continue
      const raw = (entry[1] ?? {}) as Record<string, unknown>
      out.set(entry[0], {
        view:
          typeof raw.view === 'string' && VIEWS.has(raw.view)
            ? (raw.view as RosterView)
            : undefined,
        flipped: raw.flipped === true || undefined,
      })
    }
    return out
  } catch {
    return new Map()
  }
}

/** The class's prefs; `persist` is false on the sub link. */
export function readRosterPrefs(
  classroomId: string,
  persist: boolean,
): RosterPrefs {
  const here = inMemory.get(classroomId)
  if (here || !persist) return here ?? {}
  return readSaved().get(classroomId) ?? {}
}

/** Remembers a change to the class's prefs. */
export function rememberRosterPrefs(
  classroomId: string,
  change: RosterPrefs,
  persist: boolean,
) {
  const next = { ...readRosterPrefs(classroomId, persist), ...change }
  inMemory.set(classroomId, next)
  if (!persist) return
  try {
    const saved = readSaved()
    // Last changed goes last, so the oldest are at the front to drop.
    saved.delete(classroomId)
    saved.set(classroomId, next)
    const entries = [...saved].slice(-MAX_CLASSES)
    localStorage.setItem(KEY, JSON.stringify(entries))
  } catch {
    // Private browsing: remembered for this visit only.
  }
}

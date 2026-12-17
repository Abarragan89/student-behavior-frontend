import type { CSSProperties } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Student } from '#/lib/auth'
import type { Cell } from '#/lib/seating-layout'
import { MarkCounts, markSummary, ringShares } from '#/components/student-card'
import type { Today } from '#/components/student-card'
import { area } from './chart-grid'

/**
 * How a seat names its student: the first name, and the last initial on a
 * line of its own when another student in the class has the same first
 * name (on one line, the "…" of a long name could cut it off).
 */
export type SeatName = { first: string; initial: string | null }

export function seatNames(students: ReadonlyArray<Student>) {
  const key = (s: Student) => s.first_name.trim().toLowerCase()
  const count = new Map<string, number>()
  for (const s of students) count.set(key(s), (count.get(key(s)) ?? 0) + 1)
  return new Map(
    students.map((s): [string, SeatName] => {
      const initial = s.last_name.trim().charAt(0).toUpperCase()
      return [
        s.id,
        {
          first: s.first_name,
          initial:
            (count.get(key(s)) ?? 0) > 1 && initial ? `${initial}.` : null,
        },
      ]
    }),
  )
}

/**
 * The card look, shrunk to a seat: border, card color, hover and press. No
 * side padding on phones, where a seat can be under 40px wide (8 columns
 * on a 360px screen): every pixel goes to the name.
 */
export const seatCardClass =
  'relative flex size-full min-w-0 flex-col items-center justify-center rounded-md border-2 text-center sm:px-0.5 shadow-sm transition-[background-color,border-color,scale] motion-reduce:transition-none'

/**
 * A seat's first name. On phones, 11px with letters a little closer
 * together: about a quarter more names fit whole before the "…" than at
 * 12px, and it stays at Apple's smallest recommended size (the counts below
 * it are 10px). 14px from `sm`.
 */
export const seatNameClass =
  'w-full truncate text-[0.6875rem] leading-tight font-bold tracking-[-0.025em] sm:text-sm sm:tracking-normal'

/**
 * A student in their seat, in the tap view: first name, today's counts, and
 * (while picking) a tick. Once there are marks today, the border is the
 * card's ring: green for the share that were positive, red for the rest
 * (`.seat-ring` in styles.css). A picked seat shows the pick instead. The
 * whole cell is the button; it opens the marks to give, like a card.
 */
export function SeatTile({
  student,
  cell,
  name,
  today,
  selecting,
  selected,
  onPress,
}: {
  student: Student
  cell: Cell
  name: SeatName
  today: Today
  selecting: boolean
  selected: boolean
  onPress: () => void
}) {
  const fullName = `${student.first_name} ${student.last_name}`.trim()
  const summary = markSummary(fullName, today)
  const total = today ? today.positive + today.negative : 0
  const shares =
    !selected && today && total > 0
      ? ringShares(today.positive, today.negative)
      : null

  return (
    <button
      type="button"
      style={area(cell)}
      onClick={onPress}
      title={fullName}
      aria-pressed={selecting ? selected : undefined}
      aria-label={selecting ? summary : `${summary}. Give a mark`}
      className="group z-10 min-w-0 p-0.5 outline-none"
    >
      <span
        aria-hidden
        className={cn(
          seatCardClass,
          'transition-[background-color,border-color,scale,--seat-fill,--seat-good,--seat-gap] group-focus-visible:ring-4 group-focus-visible:ring-ring group-active:scale-95',
          selected
            ? 'border-primary bg-primary/10 group-hover:bg-primary/15'
            : shares
              ? 'seat-ring [--seat-fill:var(--card)] group-hover:[--seat-fill:var(--muted)]'
              : 'border-border bg-card group-hover:bg-muted',
        )}
        style={
          shares
            ? ({
                '--seat-good': shares.positive,
                '--seat-gap': shares.gap,
              } as CSSProperties)
            : undefined
        }
      >
        {selecting && (
          <span
            className={cn(
              'absolute top-0.5 right-0.5 flex size-3.5 items-center justify-center rounded-full border-2 sm:size-4',
              selected
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card',
            )}
          >
            {selected && <Check className="size-2.5" strokeWidth={4} />}
          </span>
        )}
        <span className={seatNameClass}>{name.first}</span>
        {name.initial && (
          <span className="text-[0.625rem] leading-none font-bold text-muted-foreground sm:text-xs">
            {name.initial}
          </span>
        )}
        {/* Nothing until there's a mark: the + and − carry the meaning. */}
        {today && total > 0 && (
          <span className="mt-0.5 flex h-3.5 items-center justify-center gap-1 text-[0.625rem] font-bold tabular-nums sm:gap-1.5 sm:text-xs">
            <MarkCounts positive={today.positive} negative={today.negative} />
          </span>
        )}
      </span>
    </button>
  )
}

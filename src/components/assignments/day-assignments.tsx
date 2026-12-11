import { Check, Minus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { STATUS_LABELS, STATUS_TINT } from '#/lib/assignments'
import type { AssignmentStatus, DayAssignment } from '#/lib/assignments'

/**
 * One student's assignments for a day, on their page: each with its status
 * in words, and tinted like its row on the assignment's own page. Only to
 * look at: students are marked on the Assignments page.
 */
export function DayAssignmentList({
  assignments,
  classroomName,
  faded = false,
}: {
  assignments: Array<DayAssignment>
  /** The class each is from, only when the student is in more than one. */
  classroomName?: (classroomId: string) => string | undefined
  /** Another day's, shown until this one's arrive. */
  faded?: boolean
}) {
  return (
    <ul
      className={cn(
        'flex flex-col gap-2 transition-opacity motion-reduce:transition-none',
        faded && 'opacity-50',
      )}
    >
      {assignments.map((a) => {
        const notes = [
          classroomName?.(a.classroom_id),
          // Why it's on this day: it was given then.
          a.due_on ? undefined : 'Given this day, no due date',
        ].filter(Boolean)
        return (
          <li
            key={a.id}
            className={cn(
              'flex min-h-14 items-center gap-3 rounded-xl border-2 border-border px-3 py-2 shadow-sm',
              a.status ? STATUS_TINT[a.status] : 'bg-card',
            )}
          >
            <StatusMark status={a.status} />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="font-bold break-words">{a.title}</span>
              {notes.length > 0 && (
                <span className="text-xs text-muted-foreground">
                  {notes.join(' · ')}
                </span>
              )}
            </div>
            <span className="shrink-0 text-sm font-bold">
              {a.status ? STATUS_LABELS[a.status] : 'Not marked'}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

/** The mark on the status's button, lit: ✓, ½ or ✗, and a dash for none. */
function StatusMark({ status }: { status: AssignmentStatus | null }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-border',
        status === 'complete' && 'bg-chart-5 text-black',
        status === 'half_credit' && 'bg-chart-3 text-black',
        status === 'incomplete' && 'bg-destructive text-destructive-foreground',
        status === null && 'bg-muted text-muted-foreground',
      )}
    >
      {status === 'complete' && <Check className="size-4" strokeWidth={3} />}
      {status === 'half_credit' && (
        <span className="text-base leading-none font-black">½</span>
      )}
      {status === 'incomplete' && <X className="size-4" strokeWidth={3} />}
      {status === null && <Minus className="size-4" />}
    </span>
  )
}

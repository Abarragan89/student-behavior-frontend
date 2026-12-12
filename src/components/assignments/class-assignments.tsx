import { useId, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  Check,
  ChevronRight,
  CircleAlert,
  Plus,
  RefreshCw,
  WifiOff,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { AssignmentDialog } from '#/components/assignments/assignment-dialog'
import { CompletionBar } from '#/components/assignments/completion-bar'
import { OfflineNote } from '#/components/offline-note'
import {
  PREVIEW_COUNT,
  assignmentsQueryOptions,
  tally,
  whenLabel,
} from '#/lib/assignments'
import type { Assignment } from '#/lib/assignments'
import type { OpenClassroom, Student } from '#/lib/auth'
import { useToday } from '#/lib/day'
import { useOnline } from '#/lib/online'

// A row, the "See all" row and the loading rows: one tap target each.
const ROW =
  'flex min-h-16 items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-4 focus-visible:ring-ring focus-visible:ring-inset motion-reduce:transition-none'

const CARD =
  'overflow-hidden rounded-xl border-2 border-border bg-card shadow-md'

/**
 * The Classes page's assignments, under the students: the newest few, each
 * with how many students are left to mark and a bar of how the class did.
 * Tapping one opens it for marking. New adds one, which shows here at once
 * (or, with Create & grade, opens it). Every one is on the Assignments page,
 * behind "See all".
 *
 * Read-only (a co-teacher with View, a school administrator): the list, no
 * New. Like the rest of assignments, nothing here is saved on the device.
 */
export function ClassAssignments({
  classroom,
  editable,
  className,
}: {
  classroom: Pick<OpenClassroom, 'id' | 'students'>
  editable: boolean
  className?: string
}) {
  const headingId = useId()
  const online = useOnline()
  const today = useToday()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  // The one just made with Create: it slides in, so the eye finds it.
  const [justAddedId, setJustAddedId] = useState<string | null>(null)

  const list = useQuery(assignmentsQueryOptions(classroom.id))
  const all = list.data
  const hasAny = !!all && all.length > 0

  return (
    <section
      aria-labelledby={headingId}
      className={cn('flex flex-col gap-3', className)}
    >
      <div className="flex min-h-10 items-center justify-between gap-3">
        <h2 id={headingId} className="text-lg font-bold">
          Assignments
        </h2>
        {/* With none yet, the empty card has the (bigger) button instead. */}
        {editable && hasAny && (
          <Button
            variant="outline"
            onClick={() => setCreating(true)}
            disabled={!online}
            aria-label="New assignment"
            className="h-10 rounded-lg border-2 border-border bg-card px-3 font-bold"
          >
            <Plus className="size-5" />
            New
          </Button>
        )}
      </div>

      {all ? (
        all.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-border px-4 py-6 text-center">
            <p className="font-medium text-muted-foreground">
              {editable
                ? 'No assignments yet. Create one, then mark who finished it.'
                : 'No assignments yet.'}
            </p>
            {editable && (
              <>
                <OfflineNote action="add assignments" />
                <Button
                  onClick={() => setCreating(true)}
                  disabled={!online}
                  className="h-12 w-full max-w-xs rounded-lg border-2 border-border text-base font-bold shadow-sm"
                >
                  <Plus className="size-5" />
                  New assignment
                </Button>
              </>
            )}
          </div>
        ) : (
          <div className={CARD}>
            <ul className="divide-y-2 divide-border">
              {all.slice(0, PREVIEW_COUNT).map((a) => (
                <AssignmentRow
                  key={a.id}
                  assignment={a}
                  roster={classroom.students}
                  today={today}
                  isNew={a.id === justAddedId}
                />
              ))}
            </ul>
            {all.length > PREVIEW_COUNT && (
              <Link
                to="/assignments"
                className={cn(
                  ROW,
                  'min-h-12 justify-between border-t-2 border-border font-bold',
                )}
              >
                See all {all.length} assignments
                <ChevronRight aria-hidden className="size-5 shrink-0" />
              </Link>
            )}
          </div>
        )
      ) : !online ? (
        // Waiting for a connection: the list loads by itself once there is
        // one, so no button.
        <p className="flex items-center gap-2 rounded-xl border-2 border-border bg-card p-4 font-medium">
          <WifiOff className="size-5 shrink-0 text-muted-foreground" />
          You’re offline. Connect to the internet to see assignments.
        </p>
      ) : list.isError ? (
        // Tried again only when asked, never by itself.
        <div className="flex flex-col items-start gap-3 rounded-xl border-2 border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 font-medium">
            <CircleAlert className="size-5 shrink-0 text-destructive" />
            Couldn’t load the assignments.
          </p>
          <Button
            variant="outline"
            onClick={() => void list.refetch()}
            disabled={list.isFetching}
            className="h-10 rounded-lg border-2 border-border font-bold"
          >
            <RefreshCw className={cn(list.isFetching && 'animate-spin')} />
            Try again
          </Button>
        </div>
      ) : (
        <LoadingRows />
      )}

      {editable && (
        <AssignmentDialog
          open={creating}
          onOpenChange={setCreating}
          classroomId={classroom.id}
          onSaved={(saved, next) => {
            if (next === 'grade') {
              void navigate({
                to: '/assignments/$assignmentId',
                params: { assignmentId: saved.id },
                search: { from: 'classes' },
              })
              return
            }
            setJustAddedId(saved.id)
          }}
        />
      )}
    </section>
  )
}

/**
 * One assignment: its name and how many students are left to mark (or
 * Done), then when it's due (or was added) and a bar of how the class did.
 */
function AssignmentRow({
  assignment: a,
  roster,
  today,
  isNew,
}: {
  assignment: Assignment
  roster: Array<Student>
  today: string
  isNew: boolean
}) {
  const t = tally(a, roster)
  const done = t.total > 0 && t.notMarked === 0
  return (
    <li
      className={cn(
        isNew &&
          'duration-300 animate-in fade-in slide-in-from-top-1 motion-reduce:animate-none',
      )}
    >
      <Link
        to="/assignments/$assignmentId"
        params={{ assignmentId: a.id }}
        search={{ from: 'classes' }}
        className={ROW}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex items-center gap-3">
            <span className="min-w-0 flex-1 truncate font-bold" title={a.title}>
              {a.title}
            </span>
            {done ? (
              <span className="flex shrink-0 items-center gap-1.5 text-sm font-bold">
                <span
                  aria-hidden
                  className="flex size-5 items-center justify-center rounded-full border border-border bg-chart-5 text-black"
                >
                  <Check className="size-3.5" strokeWidth={3} />
                </span>
                Done
              </span>
            ) : (
              <span className="shrink-0 text-sm font-bold tabular-nums">
                {t.notMarked} left
                <span className="sr-only"> to mark</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="shrink-0 text-sm text-muted-foreground">
              {a.category} · {whenLabel(a, today)}
            </span>
            {/* Right-aligned under the count: the same place on every row. */}
            <CompletionBar tally={t} className="ml-auto h-2 max-w-40 flex-1" />
          </div>
        </div>
        <ChevronRight
          aria-hidden
          className="size-5 shrink-0 text-muted-foreground"
        />
      </Link>
    </li>
  )
}

/** Three gray rows in the card's shape, so nothing jumps when it loads. */
function LoadingRows() {
  return (
    <div className={CARD}>
      <span role="status" className="sr-only">
        Loading assignments…
      </span>
      <ul aria-hidden className="divide-y-2 divide-border">
        {[0, 1, 2].map((i) => (
          <li
            key={i}
            className="flex min-h-16 flex-col justify-center gap-2.5 px-4 py-3"
          >
            <div className="h-4 w-1/2 animate-pulse rounded bg-muted motion-reduce:animate-none" />
            <div className="h-3 w-1/3 animate-pulse rounded bg-muted motion-reduce:animate-none" />
          </li>
        ))}
      </ul>
    </div>
  )
}

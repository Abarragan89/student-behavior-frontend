import { useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import {
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Check,
  CheckCheck,
  ChevronLeft,
  CircleAlert,
  ClipboardX,
  Pencil,
  RefreshCw,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'
import { AssignmentDialog } from '#/components/assignments/assignment-dialog'
import { CompletionBar } from '#/components/assignments/completion-bar'
import { DeleteAssignmentDialog } from '#/components/assignments/delete-assignment-dialog'
import { OfflineNote } from '#/components/offline-note'
import { ApiError } from '#/lib/api'
import {
  STATUSES,
  STATUS_FILL,
  STATUS_LABELS,
  STATUS_MUTATION_KEY,
  STATUS_TINT,
  assignmentsQueryOptions,
  formatDue,
  forgetDayAssignments,
  setStatuses,
  statusOf,
  tally,
  tallyText,
  withStatuses,
} from '#/lib/assignments'
import type {
  Assignment,
  AssignmentStatus,
  SkippedChange,
  StatusChange,
} from '#/lib/assignments'
import { useAssignmentStream } from '#/lib/assignment-stream'
import { meQueryOptions } from '#/lib/auth'
import type { Me, OpenClassroom, Student } from '#/lib/auth'
import { LIVE_REFRESH_MS } from '#/lib/freshness'
import { useOnline } from '#/lib/online'
import type { StreamStatus } from '#/lib/sse'
import { canEdit, currentSpace, mayLoad } from '#/lib/workspace'

// /assignments/<id>: one assignment of the open class. The teacher marks
// each student complete, half credit or incomplete; tapping the lit button
// again takes the mark away. Every tap is saved at once.
//
// Live: two teachers (a co-teacher, or one teacher on two devices) can mark
// the same assignment together. Each sees the other's taps as they're made
// (assignment-stream.ts), and a tap made from an out-of-date screen is
// skipped by the server instead of saved over the other's. See
// docs/live-grading.md.
export const Route = createFileRoute('/_authed/assignments/$assignmentId')({
  // ?from=classes: opened from the Classes page, so Back (and deleting)
  // goes there instead of to the Assignments page.
  validateSearch: (search: Record<string, unknown>): { from?: 'classes' } => ({
    from: search.from === 'classes' ? 'classes' : undefined,
  }),
  // Assignments are part of Classes: a co-teacher needs at least View on
  // Classes (_authed.tsx checks).
  staticData: { feature: { key: 'classes', level: 'view' } },
  loader: ({ context: { queryClient } }) => {
    if (!mayLoad(queryClient, 'classes')) return
    const classroomId = queryClient.getQueryData(meQueryOptions.queryKey)
      ?.classroom?.id
    if (!classroomId) return
    void queryClient
      .query(assignmentsQueryOptions(classroomId))
      .catch(() => null)
  },
  component: AssignmentPage,
})

function AssignmentPage() {
  const { assignmentId } = Route.useParams()
  const { data: me } = useSuspenseQuery(meQueryOptions)
  // Logged out: the layout is already sending the teacher to /login.
  if (!me) return null
  if (!me.classroom) return <NotHere />
  return (
    <AssignmentLoader
      // A new start when another assignment or class opens.
      key={`${me.classroom.id}-${assignmentId}`}
      me={me}
      classroom={me.classroom}
      assignmentId={assignmentId}
    />
  )
}

function AssignmentLoader({
  me,
  classroom,
  assignmentId,
}: {
  me: Me
  classroom: OpenClassroom
  assignmentId: string
}) {
  const online = useOnline()
  const list = useQuery(assignmentsQueryOptions(classroom.id))
  const assignment = list.data?.find((a) => a.id === assignmentId)

  if (assignment) {
    return (
      <AssignmentMarking
        me={me}
        classroom={classroom}
        assignment={assignment}
      />
    )
  }
  if (list.data) return <NotHere />
  return (
    <main className="mx-auto flex w-full max-w-3xl min-w-0 flex-1 flex-col gap-5 px-4 py-6 sm:py-8">
      <BackLink />
      {list.isError ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <p className="flex items-center gap-2 font-medium">
            <CircleAlert className="size-5 shrink-0 text-destructive" />
            {online
              ? 'Couldn’t load this assignment.'
              : 'You’re offline. Connect to the internet to see this assignment.'}
          </p>
          <Button
            variant="outline"
            onClick={() => void list.refetch()}
            disabled={list.isFetching}
            className="h-11 rounded-lg border-2 border-border font-bold"
          >
            <RefreshCw className={cn(list.isFetching && 'animate-spin')} />
            Try again
          </Button>
        </div>
      ) : (
        <p
          role="status"
          className="flex items-center justify-center gap-2 py-16 font-medium text-muted-foreground"
        >
          <Spinner aria-hidden className="size-5" />
          Loading…
        </p>
      )}
    </main>
  )
}

/** Deleted, or an assignment of a class that isn't the open one. */
function NotHere() {
  return (
    <main className="mx-auto flex w-full max-w-3xl min-w-0 flex-1 flex-col gap-5 px-4 py-6 sm:py-8">
      <BackLink />
      <Empty className="rounded-xl border-2 border-dashed border-border px-4 py-10">
        <EmptyHeader>
          <EmptyMedia
            variant="icon"
            className="size-14 rounded-lg border-2 border-border bg-muted text-foreground"
          >
            <ClipboardX className="size-7" />
          </EmptyMedia>
          <EmptyTitle className="text-xl font-bold">
            This assignment isn’t here
          </EmptyTitle>
          <EmptyDescription className="text-base">
            It may have been deleted, or it belongs to another class. Switch
            classes on the Assignments page to see that class’s assignments.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link
            to="/assignments"
            className={cn(
              buttonVariants({ variant: 'outline' }),
              'h-11 rounded-lg border-2 border-border px-5 font-bold',
            )}
          >
            All assignments
          </Link>
        </EmptyContent>
      </Empty>
    </main>
  )
}

/** Which students the list shows. */
type Filter = 'all' | AssignmentStatus | 'not_marked'

function AssignmentMarking({
  me,
  classroom,
  assignment,
}: {
  me: Me
  classroom: OpenClassroom
  assignment: Assignment
}) {
  const online = useOnline()
  // A co-teacher with View only, or a school administrator: the statuses,
  // no buttons.
  const editable = canEdit(me, 'classes')
  const canSave = editable && online
  const navigate = Route.useNavigate()
  const { from } = Route.useSearch()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')

  const roster = classroom.students
  const t = tally(assignment, roster)
  const mark = useSetStatuses(classroom.id, roster)
  const live = useAssignmentStream(classroom.id, assignment.id)
  // Asks on its own only while live updates can't get through.
  useQuery({
    ...assignmentsQueryOptions(classroom.id),
    refetchInterval:
      live === 'polling' || live === 'reconnecting' ? LIVE_REFRESH_MS : false,
  })

  const shown = roster.filter((s) => {
    if (filter === 'all') return true
    const status = statusOf(assignment, s.id)
    return filter === 'not_marked' ? status === null : status === filter
  })

  function toggle(student: Student, status: AssignmentStatus) {
    const current = statusOf(assignment, student.id)
    mark.mutate({
      assignmentId: assignment.id,
      changes: [
        {
          student_id: student.id,
          // Tapping the lit button again takes the mark away.
          status: current === status ? 'unmarked' : status,
          // What this screen showed: if someone else has changed it since,
          // the server keeps theirs.
          expected: current ?? 'unmarked',
        },
      ],
      space: currentSpace(),
    })
  }

  // "Mark the rest complete": everyone not marked yet, in one save, with
  // an Undo that puts them back to not marked. Anyone another teacher has
  // just marked keeps that mark, both ways.
  function markRest() {
    const rest = roster.filter((s) => statusOf(assignment, s.id) === null)
    if (rest.length === 0) return
    const space = currentSpace()
    const ids = rest.map((s) => s.id)
    mark.mutate({
      assignmentId: assignment.id,
      changes: ids.map((id) => ({
        student_id: id,
        status: 'complete',
        expected: 'unmarked',
      })),
      space,
    })
    toast.success(
      `Marked ${rest.length} ${rest.length === 1 ? 'student' : 'students'} complete`,
      {
        action: {
          label: 'Undo',
          onClick: () =>
            mark.mutate({
              assignmentId: assignment.id,
              changes: ids.map((id) => ({
                student_id: id,
                status: 'unmarked',
                expected: 'complete',
              })),
              space,
              // Skipped here: marked by someone else since, which is what
              // the Undo should leave alone. Nothing to say about it.
              quiet: true,
            }),
        },
      },
    )
  }

  const filters: Array<{ value: Filter; label: string; count: number }> = [
    { value: 'all', label: 'All', count: t.total },
    ...STATUSES.map((status) => ({
      value: status,
      label: STATUS_LABELS[status],
      count: t[status],
    })),
    { value: 'not_marked', label: 'Not marked', count: t.notMarked },
  ]

  return (
    <main className="mx-auto flex w-full max-w-3xl min-w-0 flex-1 flex-col gap-5 px-4 py-6 sm:py-8">
      <BackLink />

      {/* Phones: Edit and Delete go under the title, which shares its row
          with the avatar (see _authed.tsx). */}
      <header className="flex flex-col items-start gap-3 max-md:pr-12 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl font-bold wrap-break-word">
            {assignment.title}
          </h1>
          <p className="font-medium wrap-break-word text-muted-foreground">
            {classroom.name}
            {assignment.due_on && ` · ${formatDue(assignment.due_on)}`}
          </p>
          <LiveStatus status={online ? live : 'offline'} />
        </div>
        {editable && (
          <div className="flex shrink-0 gap-2">
            <Button
              variant="outline"
              onClick={() => setEditing(true)}
              disabled={!online}
              className="h-11 rounded-lg border-2 border-border bg-card px-4 font-bold"
            >
              <Pencil />
              Edit
            </Button>
            <Button
              variant="outline"
              onClick={() => setDeleting(true)}
              disabled={!online}
              className="h-11 rounded-lg border-2 border-border bg-card px-4 font-bold hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 />
              Delete
            </Button>
          </div>
        )}
      </header>

      {roster.length === 0 ? (
        <Empty className="rounded-xl border-2 border-dashed border-border px-4 py-10">
          <EmptyHeader>
            <EmptyMedia
              variant="icon"
              className="size-14 rounded-lg border-2 border-border bg-secondary text-foreground"
            >
              <Users className="size-7" />
            </EmptyMedia>
            <EmptyTitle className="text-xl font-bold">
              No students yet
            </EmptyTitle>
            <EmptyDescription className="text-base">
              Add students to {classroom.name} on the Classes page, then mark
              them here.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <section
            aria-label="Summary"
            className="flex flex-col gap-3 rounded-xl border-2 border-border bg-card p-4 shadow-md"
          >
            <p className="font-bold">{tallyText(t)}</p>
            <CompletionBar tally={t} />
            {/* The counts are also the filter: tap one to see only those
                students. */}
            <div
              role="group"
              aria-label="Show students"
              className="flex flex-wrap gap-2"
            >
              {filters.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={filter === f.value}
                  onClick={() => setFilter(f.value)}
                  className={cn(
                    'flex h-9 items-center gap-2 rounded-full border-2 border-border px-3 text-sm font-bold transition-colors outline-none focus-visible:ring-4 focus-visible:ring-ring motion-reduce:transition-none',
                    filter === f.value
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-background hover:bg-muted',
                  )}
                >
                  {f.value !== 'all' && <StatusDot status={f.value} />}
                  {f.label}
                  <span className="tabular-nums">{f.count}</span>
                </button>
              ))}
            </div>
          </section>

          {editable && (
            <div className="flex flex-col gap-2">
              <OfflineNote action="mark students" />
              {t.notMarked > 0 && (
                <Button
                  variant="outline"
                  onClick={markRest}
                  disabled={!canSave}
                  className="h-11 self-start rounded-lg border-2 border-border bg-card px-4 font-bold"
                >
                  <CheckCheck className="size-5" />
                  Mark the rest complete ({t.notMarked})
                </Button>
              )}
            </div>
          )}

          {shown.length === 0 ? (
            <p className="py-8 text-center font-medium text-muted-foreground">
              No students here.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {shown.map((s) => (
                <StudentRow
                  key={s.id}
                  student={s}
                  status={statusOf(assignment, s.id)}
                  editable={editable}
                  disabled={!canSave}
                  onToggle={(status) => toggle(s, status)}
                />
              ))}
            </ul>
          )}
        </>
      )}

      {editable && (
        <>
          <AssignmentDialog
            open={editing}
            onOpenChange={setEditing}
            classroomId={classroom.id}
            assignment={assignment}
          />
          <DeleteAssignmentDialog
            open={deleting}
            onOpenChange={setDeleting}
            classroomId={classroom.id}
            assignment={assignment}
            onDeleted={() =>
              void navigate({
                to: from === 'classes' ? '/classes' : '/assignments',
                replace: true,
              })
            }
          />
        </>
      )}
    </main>
  )
}

/** A row's tint: a lighter wash of its status's fill. */
function StudentRow({
  student,
  status,
  editable,
  disabled,
  onToggle,
}: {
  student: Student
  status: AssignmentStatus | null
  /** Left out for someone who may only look: a status, no buttons. */
  editable: boolean
  /** Offline: the buttons show the status but can't change it. */
  disabled: boolean
  onToggle: (status: AssignmentStatus) => void
}) {
  const fullName = `${student.first_name} ${student.last_name}`.trim()
  return (
    <li
      className={cn(
        'flex min-h-14 items-center gap-3 rounded-xl border-2 border-border px-3 py-2 shadow-sm transition-colors motion-reduce:transition-none',
        status ? STATUS_TINT[status] : 'bg-card',
      )}
    >
      <span className="min-w-0 flex-1 truncate font-bold" title={fullName}>
        {fullName}
      </span>
      {editable ? (
        <div
          role="group"
          aria-label={`${fullName}: ${status ? STATUS_LABELS[status] : 'Not marked'}`}
          className="flex shrink-0 gap-2"
        >
          {STATUSES.map((s) => (
            <StatusButton
              key={s}
              status={s}
              pressed={status === s}
              disabled={disabled}
              onClick={() => onToggle(s)}
            />
          ))}
        </div>
      ) : (
        <span className="flex shrink-0 items-center gap-2 text-sm font-bold">
          {status ? <StatusDot status={status} /> : null}
          {status ? STATUS_LABELS[status] : 'Not marked'}
        </span>
      )}
    </li>
  )
}

/**
 * Lit: the status's own fill. The outline variant's dark-mode background
 * is overridden too, or the lit button would look unlit there.
 */
const LIT: Record<AssignmentStatus, string> = {
  complete:
    'bg-chart-5 text-black hover:bg-chart-5/80 hover:text-black dark:bg-chart-5 dark:hover:bg-chart-5/80',
  half_credit:
    'bg-chart-3 text-black hover:bg-chart-3/80 hover:text-black dark:bg-chart-3 dark:hover:bg-chart-3/80',
  incomplete:
    'bg-destructive text-destructive-foreground hover:bg-destructive/80 hover:text-destructive-foreground dark:bg-destructive dark:hover:bg-destructive/80',
}

/**
 * Complete (a check), Half credit (½) or Incomplete (an X). On phones only
 * the mark shows; the name is still read out.
 */
function StatusButton({
  status,
  pressed,
  disabled,
  onClick,
}: {
  status: AssignmentStatus
  pressed: boolean
  disabled: boolean
  onClick: () => void
}) {
  return (
    <Button
      type="button"
      variant="outline"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'h-11 min-w-11 rounded-lg border-2 border-border bg-card px-3 font-bold [&_svg:not([class*=size-])]:size-5',
        pressed && LIT[status],
      )}
    >
      {status === 'complete' ? (
        <Check strokeWidth={3} aria-hidden />
      ) : status === 'incomplete' ? (
        <X strokeWidth={3} aria-hidden />
      ) : (
        <span
          aria-hidden
          className="flex size-5 items-center justify-center text-lg leading-none font-black"
        >
          ½
        </span>
      )}
      <span className="max-sm:sr-only">{STATUS_LABELS[status]}</span>
    </Button>
  )
}

/**
 * Whether other teachers' marks show as they're made. Nothing while the tab
 * is in the background, or once the assignment is gone (the page says so).
 */
function LiveStatus({ status }: { status: StreamStatus | 'offline' }) {
  if (status === 'paused' || status === 'gone' || status === 'ended') {
    return null
  }
  const live = status === 'live'
  const text =
    status === 'offline'
      ? 'Offline'
      : live
        ? 'Live'
        : status === 'connecting'
          ? 'Connecting…'
          : 'Reconnecting…'
  return (
    <p
      role="status"
      className="flex items-center gap-2 text-sm font-medium text-muted-foreground"
    >
      <span
        aria-hidden
        className={cn(
          'size-2.5 shrink-0 rounded-full',
          live ? 'bg-chart-2 motion-safe:animate-pulse' : 'bg-muted-foreground',
        )}
      />
      {text}
    </p>
  )
}

function StatusDot({ status }: { status: AssignmentStatus | 'not_marked' }) {
  return (
    <span
      aria-hidden
      className={cn(
        'size-2.5 shrink-0 rounded-full border border-border',
        status === 'not_marked' ? 'bg-muted' : STATUS_FILL[status],
      )}
    />
  )
}

type StatusVariables = {
  assignmentId: string
  changes: Array<StatusChange>
  /** The space the tap was made in. */
  space: string | null
  /** Don't mention students the server skipped (an Undo). */
  quiet?: boolean
}

/**
 * Saving taps. Each shows at once (the cache is changed before the server
 * answers), and they're sent one at a time in the order made, so two quick
 * taps on the same student land in that order. Once the last one is in,
 * the list is read again, which also undoes any that failed.
 *
 * A change the server skipped (someone else marked that student since this
 * screen last heard) shows the other mark at once, and the teacher is told.
 */
function useSetStatuses(classroomId: string, roster: Array<Student>) {
  const queryClient = useQueryClient()
  const { queryKey } = assignmentsQueryOptions(classroomId)
  return useMutation({
    mutationKey: STATUS_MUTATION_KEY,
    scope: { id: 'assignment-statuses' },
    mutationFn: ({ assignmentId, changes, space }: StatusVariables) =>
      setStatuses(classroomId, assignmentId, changes, space),
    onMutate: async ({ assignmentId, changes }) => {
      // A refetch already on its way was asked before this tap; its answer
      // could undo it.
      await queryClient.cancelQueries({ queryKey, exact: true })
      queryClient.setQueryData<Array<Assignment>>(queryKey, (list) =>
        list?.map((a) =>
          a.id === assignmentId ? withStatuses(a, changes) : a,
        ),
      )
    },
    onSuccess: ({ skipped }, { assignmentId, quiet }) => {
      if (skipped.length === 0) return
      queryClient.setQueryData<Array<Assignment>>(queryKey, (list) =>
        list?.map((a) =>
          a.id === assignmentId
            ? withStatuses(
                a,
                skipped.map((s) => ({
                  student_id: s.student_id,
                  status: s.status ?? 'unmarked',
                })),
              )
            : a,
        ),
      )
      if (!quiet) {
        toast.info(skippedMessage(skipped, roster), {
          id: 'assignment-skipped',
        })
      }
    },
    onError: (error) => {
      console.error('Saving assignment statuses failed:', error)
      toast.error(statusErrorMessage(error), { id: 'assignment-status' })
    },
    onSettled: () => {
      forgetDayAssignments(queryClient)
      if (queryClient.isMutating({ mutationKey: STATUS_MUTATION_KEY }) === 1) {
        void queryClient.invalidateQueries({ queryKey, exact: true })
      }
    },
  })
}

/** "Ava Chen was just marked Incomplete on another device…" */
function skippedMessage(skipped: Array<SkippedChange>, roster: Array<Student>) {
  if (skipped.length > 1) {
    return `${skipped.length} students were just marked on another device, so they kept those marks.`
  }
  const [s] = skipped
  const student = roster.find((r) => r.id === s.student_id)
  const name = student
    ? `${student.first_name} ${student.last_name}`.trim()
    : 'This student'
  return s.status
    ? `${name} was just marked ${STATUS_LABELS[s.status]} on another device, so your change wasn’t saved.`
    : `${name}’s mark was just taken away on another device, so your change wasn’t saved.`
}

function statusErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return 'Your session has ended. Sign in again to mark students.'
    }
    if (error.status === 404) {
      return 'This assignment was deleted, or its class archived.'
    }
    if (error.status === 429) {
      return 'That’s a lot of taps at once. Wait a moment, then try again.'
    }
    return 'Couldn’t save that. Please try again.'
  }
  return 'Couldn’t save that. Check your connection and try again.'
}

/** Back to the page it was opened from: Classes, or Assignments. */
function BackLink() {
  const { from } = Route.useSearch()
  return (
    <Link
      to={from === 'classes' ? '/classes' : '/assignments'}
      className={cn(
        buttonVariants({ variant: 'link' }),
        'h-auto self-start px-0 text-base font-bold',
      )}
    >
      <ChevronLeft className="size-5" />
      {from === 'classes' ? 'Classes' : 'Assignments'}
    </Link>
  )
}

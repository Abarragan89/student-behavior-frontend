import { useState } from 'react'
import type { ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CalendarDays, CircleAlert, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { CompletionBar } from '#/components/assignments/completion-bar'
import {
  CategoryFilter,
  matchesCategory,
  shownCategory,
} from '#/components/assignments/category-filter'
import {
  StatusButtons,
  StatusMark,
} from '#/components/assignments/status-buttons'
import { OfflineNote } from '#/components/offline-note'
import {
  STATUS_LABELS,
  STATUS_MUTATION_KEY,
  STATUS_TINT,
  assignmentDay,
  assignmentsQueryOptions,
  dayTally,
  gradePercent,
  setStatuses,
  statusErrorMessage,
  studentAssignmentsQueryOptions,
  whenLabel,
} from '#/lib/assignments'
import type {
  AssignmentStatus,
  DayAssignment,
  StatusChange,
  Tally,
} from '#/lib/assignments'
import { categoryOptions } from '#/lib/assignment-categories'
import { setAssignmentView, useAssignmentView } from '#/lib/assignment-view'
import { parseDate, useToday } from '#/lib/day'
import { useOnline } from '#/lib/online'
import { currentSpace } from '#/lib/space-state'

/** Rows shown at first, and how many more each "Show more" adds. */
const FIRST_ROWS = 10
const MORE_ROWS = 20

/**
 * The student page's Assignments card: the student's grade (a percent) for
 * the category and dates picked, the assignments it counts, and buttons to
 * mark each one. The category and dates stay picked from student to
 * student; a category this student has nothing in shows as All.
 */
export function StudentAssignments({
  studentId,
  studentName,
  assignments,
  editable,
  classroomName,
  className,
}: {
  studentId: string
  /** Their full name, for what's read out and the skipped-change note. */
  studentName: string
  /** Every one of their assignments, as the server sent them. */
  assignments: Array<DayAssignment>
  /** May mark them (owner, or a co-teacher with Edit on Assignments). */
  editable: boolean
  /** The class each is from, only when the student is in more than one. */
  classroomName?: (classroomId: string) => string | undefined
  className?: string
}) {
  const view = useAssignmentView()
  const online = useOnline()
  const today = useToday()
  const grade = useGradeStudent(studentId, studentName)

  // Newest first: the day each counts on, then when it was added.
  const inRange = assignments
    .filter((a) => {
      const day = assignmentDay(a)
      return (!view.from || day >= view.from) && (!view.to || day <= view.to)
    })
    .sort(
      (a, b) =>
        compare(assignmentDay(b), assignmentDay(a)) ||
        compare(b.created_at, a.created_at) ||
        compare(b.id, a.id),
    )
  // Only the categories this student has something in, by name.
  const options = categoryOptions(undefined, inRange)
  const category = shownCategory(view.category, options)
  const shown = inRange.filter((a) => matchesCategory(a.category_id, category))
  const t = dayTally(shown)
  const percent = gradePercent(t)
  const graded = t.complete + t.half_credit + t.incomplete
  const flipped = !!view.from && !!view.to && view.from > view.to

  function toggle(a: DayAssignment, status: AssignmentStatus) {
    grade.mutate({
      assignment: a,
      change: {
        student_id: studentId,
        // Tapping the lit button again takes the mark away.
        status: a.status === status ? 'unmarked' : status,
        // What this screen showed: if someone else has changed it since,
        // the server keeps theirs.
        expected: a.status ?? 'unmarked',
      },
      space: currentSpace(),
    })
  }

  return (
    <Card className={className}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-lg font-bold">Assignments</h2>
          <p className="text-sm text-muted-foreground">
            Half credit counts half. Not marked doesn’t count.
          </p>
        </div>
        <Grade percent={percent} graded={graded} />
      </div>
      <CompletionBar tally={t} />

      <div className="flex flex-col gap-3">
        <CategoryFilter
          value={category}
          onChange={(c) => setAssignmentView({ category: c })}
          options={options}
        />
        <DateRange from={view.from} to={view.to} />
      </div>

      {shown.length > 0 && <p className="text-sm">{summary(t)}</p>}
      {editable && shown.length > 0 && (
        <OfflineNote action="grade assignments" />
      )}

      {shown.length === 0 ? (
        <p className="py-6 text-center font-medium text-muted-foreground">
          {flipped
            ? 'The From date is after the To date.'
            : 'No assignments here. Try another category or dates.'}
        </p>
      ) : (
        <Rows
          // A new filter starts the list from the top again.
          key={`${category}|${view.from}|${view.to}`}
          rows={shown}
          render={(a) => (
            <Row
              key={a.id}
              assignment={a}
              today={today}
              studentName={studentName}
              classroomName={classroomName}
              editable={editable && !a.archived}
              disabled={!online}
              onToggle={(status) => toggle(a, status)}
            />
          )}
        />
      )}
    </Card>
  )
}

/** The card when the student's assignments couldn't be loaded. */
export function StudentAssignmentsError({
  onRetry,
  retrying,
  className,
}: {
  onRetry: () => void
  retrying: boolean
  className?: string
}) {
  return (
    <Card className={className}>
      <div className="flex flex-col items-center gap-3 py-4 text-center">
        <p className="flex items-center gap-2 text-sm font-medium">
          <CircleAlert className="size-5 shrink-0 text-destructive" />
          Couldn’t load this student’s assignments.
        </p>
        <Button
          variant="outline"
          onClick={onRetry}
          disabled={retrying}
          className="rounded-lg border-2 border-border font-bold"
        >
          <RefreshCw className={cn(retrying && 'animate-spin')} />
          Try again
        </Button>
      </div>
    </Card>
  )
}

function compare(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0
}

/** "8 complete · 2 half credit · 1 incomplete · 3 not marked". */
function summary(t: Tally) {
  return [
    `${t.complete} complete`,
    t.half_credit > 0 && `${t.half_credit} half credit`,
    t.incomplete > 0 && `${t.incomplete} incomplete`,
    t.notMarked > 0 && `${t.notMarked} not marked`,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** The big percent, and what it's out of. Read out when it changes. */
function Grade({
  percent,
  graded,
}: {
  percent: number | null
  graded: number
}) {
  return (
    <div className="flex shrink-0 flex-col items-end text-right">
      <p
        aria-hidden
        className="text-4xl leading-none font-black tracking-tight tabular-nums"
      >
        {percent === null ? '—' : `${percent}%`}
      </p>
      <p aria-hidden className="mt-1 text-sm text-muted-foreground">
        {graded === 0 ? 'Nothing graded yet' : `of ${graded} graded`}
      </p>
      <span role="status" className="sr-only">
        {percent === null
          ? 'No grade yet: nothing here is graded.'
          : `Grade ${percent} percent, from ${graded} graded ${graded === 1 ? 'assignment' : 'assignments'}.`}
      </span>
    </div>
  )
}

/**
 * From and To, each a box that opens the device's date picker, and
 * "Beginning to end" to clear both. An empty box is the beginning (From)
 * or the end (To), so a trimester needs only one date: its last day for
 * the first, its first day for the others while they're on.
 */
function DateRange({ from, to }: { from: string; to: string }) {
  const everything = !from && !to
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <div className="grid flex-1 grid-cols-2 gap-2">
        <DateBox
          label="From"
          empty="Beginning"
          value={from}
          max={to || undefined}
          onChange={(value) => setAssignmentView({ from: value })}
        />
        <DateBox
          label="To"
          empty="End"
          value={to}
          min={from || undefined}
          onChange={(value) => setAssignmentView({ to: value })}
        />
      </div>
      <Button
        type="button"
        variant="outline"
        aria-pressed={everything}
        onClick={() => setAssignmentView({ from: '', to: '' })}
        className={cn(
          // Its own width on phones too: a full-width fill would shout
          // louder than the grade.
          'h-11 self-start rounded-lg border-2 border-border px-4 font-bold sm:self-auto',
          everything
            ? 'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground dark:bg-primary dark:hover:bg-primary/90'
            : 'bg-card',
        )}
      >
        Beginning to end
      </Button>
    </div>
  )
}

/**
 * A date that reads "Beginning" or "End" when empty. The native date input
 * lies over it, invisible, so a tap opens the phone's own picker.
 */
function DateBox({
  label,
  empty,
  value,
  min,
  max,
  onChange,
}: {
  label: string
  empty: string
  value: string
  min?: string
  max?: string
  onChange: (value: string) => void
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-sm font-bold">{label}</span>
      <span className="relative flex h-11 items-center gap-2 rounded-lg border-2 border-border bg-card px-3 font-bold has-focus-visible:ring-4 has-focus-visible:ring-ring">
        <CalendarDays aria-hidden className="size-4 shrink-0" />
        <span
          aria-hidden
          className={cn('truncate', !value && 'text-muted-foreground')}
        >
          {value ? shortDate(value) : empty}
        </span>
        <input
          type="date"
          value={value}
          min={min}
          max={max}
          aria-label={value ? label : `${label}: ${empty}`}
          onChange={(e) => onChange(e.target.value)}
          onClick={(e) => {
            // Desktop browsers open the picker only from their icon, which
            // is hidden here.
            try {
              e.currentTarget.showPicker()
            } catch {
              // Not allowed here; typing still works.
            }
          }}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </span>
    </label>
  )
}

/** "Nov 20", with the year only when it isn't this year. */
function shortDate(date: string) {
  const d = parseDate(date)
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  })
}

/** The first rows, and "Show more" for the rest. */
function Rows({
  rows,
  render,
}: {
  rows: Array<DayAssignment>
  render: (row: DayAssignment) => ReactNode
}) {
  const [count, setCount] = useState(FIRST_ROWS)
  const left = rows.length - count
  return (
    <>
      <ul className="flex flex-col gap-2">
        {rows.slice(0, count).map(render)}
      </ul>
      {left > 0 && (
        <Button
          variant="outline"
          onClick={() => setCount((c) => c + MORE_ROWS)}
          className="h-11 self-center rounded-lg border-2 border-border bg-card px-4 font-bold"
        >
          Show more ({left})
        </Button>
      )}
    </>
  )
}

function Row({
  assignment: a,
  today,
  studentName,
  classroomName,
  editable,
  disabled,
  onToggle,
}: {
  assignment: DayAssignment
  today: string
  studentName: string
  classroomName?: (classroomId: string) => string | undefined
  /** Buttons; otherwise the status in words. */
  editable: boolean
  /** Offline: the buttons show the status but can't change it. */
  disabled: boolean
  onToggle: (status: AssignmentStatus) => void
}) {
  const meta = [
    a.category,
    whenLabel(a, today),
    classroomName?.(a.classroom_id),
    a.archived ? 'Archived class' : undefined,
  ].filter(Boolean)
  return (
    <li
      className={cn(
        'flex min-h-14 items-center gap-3 rounded-xl border-2 border-border px-3 py-2 shadow-sm transition-colors motion-reduce:transition-none',
        a.status ? STATUS_TINT[a.status] : 'bg-card',
      )}
    >
      {!editable && <StatusMark status={a.status} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="font-bold wrap-break-word">{a.title}</span>
        <span className="text-xs text-muted-foreground">
          {meta.join(' · ')}
        </span>
      </div>
      {editable ? (
        <StatusButtons
          label={`${a.title}, ${studentName}`}
          status={a.status}
          disabled={disabled}
          onToggle={onToggle}
        />
      ) : (
        <span className="shrink-0 text-sm font-bold">
          {a.status ? STATUS_LABELS[a.status] : 'Not marked'}
        </span>
      )}
    </li>
  )
}

type GradeVariables = {
  assignment: DayAssignment
  change: StatusChange
  /** The space the tap was made in. */
  space: string | null
}

/**
 * Saving taps on the student page, like the grading page's: each shows at
 * once, they're sent one at a time in the order made (the same queue as the
 * grading page's), and the list is read again once the last is in. A tap
 * the server skipped (someone else marked the student since) shows their
 * mark instead, and says so.
 */
function useGradeStudent(studentId: string, studentName: string) {
  const queryClient = useQueryClient()
  const { queryKey } = studentAssignmentsQueryOptions(studentId)
  const setStatus = (assignmentId: string, status: AssignmentStatus | null) =>
    queryClient.setQueryData<Array<DayAssignment>>(queryKey, (list) =>
      list?.map((a) => (a.id === assignmentId ? { ...a, status } : a)),
    )
  return useMutation({
    mutationKey: STATUS_MUTATION_KEY,
    scope: { id: 'assignment-statuses' },
    mutationFn: ({ assignment, change, space }: GradeVariables) =>
      setStatuses(assignment.classroom_id, assignment.id, [change], space),
    onMutate: async ({ assignment, change }) => {
      // A refetch already on its way was asked before this tap; its answer
      // could undo it.
      await queryClient.cancelQueries({ queryKey, exact: true })
      setStatus(
        assignment.id,
        change.status === 'unmarked' ? null : change.status,
      )
    },
    onSuccess: ({ skipped }, { assignment }) => {
      if (skipped.length === 0) return
      const [s] = skipped
      setStatus(assignment.id, s.status)
      toast.info(
        s.status
          ? `${studentName} was just marked ${STATUS_LABELS[s.status]} on “${assignment.title}” on another device, so your change wasn’t saved.`
          : `${studentName}’s mark on “${assignment.title}” was just taken away on another device, so your change wasn’t saved.`,
        { id: 'assignment-skipped' },
      )
    },
    onError: (error) => {
      console.error('Saving an assignment status failed:', error)
      toast.error(statusErrorMessage(error), { id: 'assignment-status' })
    },
    onSettled: (_data, _error, { assignment }) => {
      // The class's list (Classes page, grading page) reads it afresh.
      void queryClient.invalidateQueries({
        queryKey: assignmentsQueryOptions(assignment.classroom_id).queryKey,
        exact: true,
      })
      if (queryClient.isMutating({ mutationKey: STATUS_MUTATION_KEY }) === 1) {
        void queryClient.invalidateQueries({ queryKey, exact: true })
      }
    },
  })
}

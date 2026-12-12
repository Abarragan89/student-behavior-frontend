import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  ChevronLeft,
  CircleAlert,
  History,
  MessageSquarePlus,
  MessageSquareText,
  RefreshCw,
  Trash2,
  UserX,
} from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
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
import { ApiError } from '#/lib/api'
import { useMe } from '#/lib/auth'
import { canEdit, canView, mayLoad, viewingAsAdmin } from '#/lib/workspace'
import {
  formatHourSpan,
  formatLongDate,
  formatTime,
  isDateString,
  minutesIntoDay,
  timeZoneLabel,
  useToday,
} from '#/lib/day'
import { localDate, markTime, timeZone } from '#/lib/marks'
import type { Mark } from '#/lib/marks'
import { openMarkNote } from '#/lib/mark-note'
import { currentSpace } from '#/lib/space-state'
import {
  busiestHour,
  schoolDaysEnding,
  schoolDaysToShow,
} from '#/lib/mark-stats'
import {
  REPORT_DAYS,
  studentDailyQueryOptions,
  studentFromMe,
  studentMarksQueryOptions,
  studentQueryOptions,
} from '#/lib/students'
import type { StudentDetail } from '#/lib/students'
import { DayPicker } from '#/components/day-picker'
import { DayTimeline } from '#/components/day-timeline'
import { RecentDaysChart, recentDaysSummary } from '#/components/recent-days'
import { DeleteMarkDialog } from '#/components/delete-mark-dialog'
import type { DeleteMarkTarget } from '#/components/delete-mark-dialog'
import { DeleteStudentDialog } from '#/components/delete-student-dialog'
import type { DeleteStudentTarget } from '#/components/delete-student-dialog'
import { StudentNameForm } from '#/components/forms/student-name-form'
import { StudentReport } from '#/components/student-report'
import { PeriodReport } from '#/components/period-report'
import { PrintReportMenu } from '#/components/print-report-menu'
import type { PrintChoice } from '#/components/print-report-menu'
import { AccessRecordDialog } from '#/components/access-record-dialog'
import { DownloadButton } from '#/components/download-button'
import {
  StudentAssignments,
  StudentAssignmentsError,
} from '#/components/assignments/student-assignments'
import {
  inRange,
  onDay,
  studentAssignmentsQueryOptions,
} from '#/lib/assignments'
import { periodFileTitle, periodHint, periodRange } from '#/lib/report-period'
import type { ReportPeriod } from '#/lib/report-period'
import { useStudentPeriodReports } from '#/hooks/useStudentPeriodReports'
import { downloadStudent } from '#/lib/export'
import { MarkRing, initials } from '#/components/student-card'
import { usePrintTitle } from '#/hooks/usePrintTitle'

export const Route = createFileRoute('/_authed/students/$studentId')({
  // A co-teacher needs at least View on Classes (_authed.tsx checks).
  staticData: { feature: { key: 'classes', level: 'view' } },
  // ?date=YYYY-MM-DD picks the day; left out, it's today.
  validateSearch: (search: Record<string, unknown>): { date?: string } => ({
    date: isDateString(search.date) ? search.date : undefined,
  }),
  loaderDeps: ({ search }) => ({ date: search.date }),
  // Started early, not waited for: the page shows what it has meanwhile.
  loader: ({ context, params, deps }) => {
    const { queryClient } = context
    if (!mayLoad(queryClient, 'classes')) return
    void queryClient
      .query(studentQueryOptions(params.studentId))
      .catch(() => null)
    void queryClient
      .query(
        studentMarksQueryOptions(params.studentId, deps.date ?? localDate()),
      )
      .catch(() => null)
    // Every one of their assignments, whatever the day: the card filters
    // them on the device.
    if (mayLoad(queryClient, 'assignments')) {
      void queryClient
        .query(studentAssignmentsQueryOptions(params.studentId))
        .catch(() => null)
    }
  },
  component: StudentPage,
})

const cardClass =
  'gap-5 rounded-xl border-2 border-border p-4 shadow-md ring-0 sm:p-6'

function StudentPage() {
  const { studentId } = Route.useParams()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const { data: me } = useMe()

  const today = useToday()
  const date = search.date ?? today

  const student = useQuery({
    ...studentQueryOptions(studentId),
    // Their name shows at once if they're in the open class; the rest (like
    // all their classes) arrives with the fetch.
    initialData: () => studentFromMe(me, studentId),
    initialDataUpdatedAt: 0,
  })

  // The day is in the address bar, so a link or reload opens the same day.
  // Replaced, not pushed: Back still goes back to the class.
  function showDay(next: string) {
    void navigate({
      search: { date: next === today ? undefined : next },
      replace: true,
    })
  }

  if (!student.data) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-10">
        {student.isPending ? (
          <p
            role="status"
            className="flex items-center gap-2 font-medium text-muted-foreground"
          >
            <Spinner aria-hidden className="size-5" />
            Loading student…
          </p>
        ) : (
          <StudentMissing
            // 404: not this teacher's student. 400: the link's ID is broken.
            notFound={
              student.error instanceof ApiError &&
              (student.error.status === 404 || student.error.status === 400)
            }
            onRetry={() => void student.refetch()}
            retrying={student.isFetching}
          />
        )}
      </main>
    )
  }

  return (
    <StudentDay
      student={student.data}
      date={date}
      today={today}
      onShowDay={showDay}
      // On the printed report: whose class it is, which for a co-teacher is
      // the teacher who shared it.
      teacherName={me?.acting_for?.name ?? me?.teacher.name ?? ''}
      openClassId={me?.classroom?.id}
      readOnly={!canEdit(me, 'classes')}
      // Assignments are their own co-teacher permission.
      showAssignments={canView(me, 'assignments')}
      gradeAssignments={canEdit(me, 'assignments')}
      // The teacher, or their school's administrator viewing; not a
      // co-teacher.
      showAccessRecord={!me?.acting_for || viewingAsAdmin(me)}
      onDeleted={() => navigate({ to: '/classes' })}
      classroomNames={
        new Map([
          ...(me?.classrooms ?? []).map((c) => [c.id, c.name] as const),
          ...student.data.classrooms.map((c) => [c.id, c.name] as const),
        ])
      }
    />
  )
}

function StudentDay({
  student,
  date,
  today,
  onShowDay,
  teacherName,
  openClassId,
  readOnly,
  showAssignments,
  gradeAssignments,
  showAccessRecord,
  onDeleted,
  classroomNames,
}: {
  student: StudentDetail
  date: string
  today: string
  onShowDay: (date: string) => void
  teacherName: string
  /** A co-teacher with View only: no renaming or deleting. */
  readOnly: boolean
  /** May see the student's assignments (and they print on the report). */
  showAssignments: boolean
  /** May mark them. */
  gradeAssignments: boolean
  /** Who opened their records: for the teacher and the school. */
  showAccessRecord: boolean
  /** The class open on the Classes page. */
  openClassId?: string
  /** The student was deleted: leave their page. */
  onDeleted: () => Promise<void>
  classroomNames: Map<string, string>
}) {
  // "Delete student" at the bottom. A snapshot of the student when it was
  // opened, and a fresh dialog each time (so the typing and class start over).
  const [deleteTarget, setDeleteTarget] = useState<DeleteStudentTarget | null>(
    null,
  )
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteKey, setDeleteKey] = useState(0)
  const [accessOpen, setAccessOpen] = useState(false)

  // The trash can on a mark in "All marks". Kept after the mark is deleted,
  // so the dialog doesn't blank out while it closes.
  const [markTarget, setMarkTarget] = useState<DeleteMarkTarget | null>(null)
  const [markOpen, setMarkOpen] = useState(false)
  // The trash can that opened the dialog goes with its mark, so focus lands
  // on the day's heading instead.
  const markDeleted = useRef(false)
  const dayHeadingRef = useRef<HTMLHeadingElement>(null)

  // The teacher's own time zone: the day is fetched in it, and every time on
  // the page is shown on its clock.
  const zone = timeZone()
  const marks = useQuery(studentMarksQueryOptions(student.id, date))
  const now = useMinutesNow(date === today, zone)
  // On screen: the last school days up to today, so opening a day from the
  // chart doesn't move it. A day picked from before them ends it instead.
  const recentEnd =
    date < schoolDaysEnding(today, REPORT_DAYS)[0] ? date : today
  const recent = useQuery({
    ...studentDailyQueryOptions(
      student.id,
      schoolDaysEnding(recentEnd, REPORT_DAYS)[0],
      recentEnd,
    ),
    // Moving to other days keeps these on screen (faded) until they arrive.
    // Same student only.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === student.id ? previous : undefined,
  })
  const recentDays = recent.data && schoolDaysToShow(recent.data.days, date)
  // Every one of their assignments: the card below filters them, and the
  // printed report lists the day's (due that day, or given that day with no
  // due date).
  const homework = useQuery({
    ...studentAssignmentsQueryOptions(student.id),
    enabled: showAssignments,
  })
  const homeworkForDay = homework.data && onDay(homework.data, date)
  // The day's own marks are needed; assignments print if they can, but
  // aren't waited for when offline or failing.
  const reportReady =
    marks.data !== undefined &&
    !marks.isPlaceholderData &&
    !(homework.isPending && homework.fetchStatus === 'fetching')

  const list = marks.data ?? []
  const positive = list.filter((m) => m.is_positive).length
  const negative = list.length - positive
  // Only label marks with their class when the student is in more than one.
  const classroomName =
    student.classrooms.length > 1
      ? (id: string) => classroomNames.get(id)
      : undefined
  // Print report: a daily, weekly or monthly report. The week and month
  // load once the menu is first opened; the one picked is put on the page
  // just for the print, and the daily one (what the browser's own Print
  // menu prints) comes back after.
  const [printMenuOpen, setPrintMenuOpen] = useState(false)
  const [periodsWanted, setPeriodsWanted] = useState(false)
  const [printing, setPrinting] = useState<ReportPeriod>('day')
  const periods = useStudentPeriodReports(
    student.id,
    date,
    today,
    zone,
    periodsWanted,
  )
  useEffect(() => {
    const backToDay = () => setPrinting('day')
    window.addEventListener('afterprint', backToDay)
    return () => window.removeEventListener('afterprint', backToDay)
  }, [])
  const dayRange = periodRange('day', date, today)
  const homeworkLoading =
    homework.isPending && homework.fetchStatus === 'fetching'
  const periodStatus =
    homeworkLoading && periods.status === 'ready' ? 'loading' : periods.status
  const printChoices: Array<PrintChoice> = [
    {
      period: 'day',
      hint: periodHint(dayRange),
      status: reportReady
        ? 'ready'
        : marks.isError && !marks.isFetching
          ? 'failed'
          : marks.fetchStatus === 'paused' && marks.data === undefined
            ? 'offline'
            : 'loading',
    },
    { period: 'week', hint: periodHint(periods.week), status: periodStatus },
    { period: 'month', hint: periodHint(periods.month), status: periodStatus },
  ]
  const periodMarks =
    printing === 'week'
      ? periods.weekMarks
      : printing === 'month'
        ? periods.monthMarks
        : undefined
  function printReport(period: ReportPeriod) {
    // On the page before the print starts, and the menu off it.
    flushSync(() => {
      setPrintMenuOpen(false)
      setPrinting(period)
    })
    window.print()
  }

  // The saved PDF is named after the page title.
  const fullName = `${student.first_name} ${student.last_name}`.trim()
  usePrintTitle(periodFileTitle(periodMarks?.range ?? dayRange, fullName))

  return (
    <>
      <main className="mx-auto flex w-full max-w-3xl min-w-0 flex-1 flex-col gap-6 px-4 py-6 sm:py-8 print:hidden">
        <Link
          to="/classes"
          className={cn(
            buttonVariants({ variant: 'link' }),
            'h-auto self-start px-0 text-base font-bold',
          )}
        >
          <ChevronLeft className="size-5" />
          Classes
        </Link>

        <header className="flex items-start gap-4">
          {/* The same ring as the class grid, for the day shown. */}
          <MarkRing
            today={marks.data ? { positive, negative } : null}
            className="size-16 sm:size-20"
          >
            <Avatar aria-hidden className="size-full after:hidden">
              <AvatarFallback className="bg-muted text-lg font-bold text-foreground sm:text-xl">
                {initials(student.first_name, student.last_name)}
              </AvatarFallback>
            </Avatar>
          </MarkRing>
          <div className="flex min-w-0 flex-1 flex-col gap-1 sm:pt-2">
            {/* A new form for each student, so an open edit doesn't carry over. */}
            <StudentNameForm
              key={student.id}
              student={student}
              readOnly={readOnly}
            />
            {student.classrooms.length > 0 && (
              <p className="text-sm text-muted-foreground">
                {student.classrooms.map((c) => c.name).join(' · ')}
              </p>
            )}
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-2">
          <DayPicker date={date} today={today} onChange={onShowDay} />
          <div className="ml-auto flex flex-wrap gap-2">
            {showAccessRecord && (
              <Button
                variant="outline"
                onClick={() => setAccessOpen(true)}
                className="h-10 rounded-lg border-2 border-border bg-card px-3 text-base font-bold"
              >
                <History className="size-5" />
                Record of access
              </Button>
            )}
            {showAccessRecord && (
              <DownloadButton
                label="Download"
                done="The record is ready"
                doneDescription="Before you share it, check the notes for other students’ names."
                download={() =>
                  downloadStudent(
                    student.id,
                    `${student.first_name} ${student.last_name}`,
                  )
                }
                className="h-10 rounded-lg border-2 border-border bg-card px-3 text-base font-bold"
              />
            )}
            <PrintReportMenu
              open={printMenuOpen}
              onOpenChange={(open) => {
                setPrintMenuOpen(open)
                if (!open) return
                // Each time it opens: the latest marks for the paper.
                if (periodsWanted) periods.refetch()
                else setPeriodsWanted(true)
              }}
              choices={printChoices}
              onPrint={printReport}
              onRetry={(period) =>
                period === 'day' ? void marks.refetch() : periods.refetch()
              }
            />
          </div>
        </div>
        {showAccessRecord && (
          <AccessRecordDialog
            studentId={student.id}
            firstName={student.first_name}
            open={accessOpen}
            onOpenChange={setAccessOpen}
          />
        )}

        <Card className={cardClass}>
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-bold">
              {recentEnd === today
                ? `Last ${recentDays?.length ?? REPORT_DAYS} school days`
                : `${recentDays?.length ?? REPORT_DAYS} school days to ${formatLongDate(recentEnd)}`}
            </h2>
            <p className="text-sm text-muted-foreground">
              Pick a day to see it below.
            </p>
          </div>

          {recentDays ? (
            <>
              <RecentDaysChart
                days={recentDays}
                selected={date}
                onSelect={onShowDay}
                faded={recent.isPlaceholderData}
              />
              <p className="text-sm">{recentDaysSummary(recentDays)}</p>
            </>
          ) : recent.isError ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <p className="flex items-center gap-2 text-sm font-medium">
                <CircleAlert className="size-5 shrink-0 text-destructive" />
                Couldn’t load recent days.
              </p>
              <Button
                variant="outline"
                onClick={() => void recent.refetch()}
                disabled={recent.isFetching}
                className="rounded-lg border-2 border-border font-bold"
              >
                <RefreshCw
                  className={cn(recent.isFetching && 'animate-spin')}
                />
                Try again
              </Button>
            </div>
          ) : (
            <p
              role="status"
              className="flex items-center justify-center gap-2 py-16 text-sm font-medium text-muted-foreground"
            >
              <Spinner aria-hidden className="size-4" />
              Loading recent days…
            </p>
          )}
        </Card>

        <Card className={cardClass}>
          <div className="flex flex-col gap-1">
            <h2
              ref={dayHeadingRef}
              tabIndex={-1}
              className="text-lg font-bold outline-none"
            >
              {date === today
                ? `Today, ${formatLongDate(date)}`
                : formatLongDate(date)}
            </h2>
            <p className="text-sm text-muted-foreground">
              Each dot is one mark, placed at the time it was given. Times are
              in {timeZoneLabel(date, zone)}.
            </p>
          </div>

          {marks.data ? (
            <>
              <DaySummary
                positive={positive}
                negative={negative}
                busiest={busiestHour(list, zone)}
              />
              <DayTimeline
                marks={list}
                timeZone={zone}
                now={now}
                classroomName={classroomName}
                emptyText={
                  date === today ? 'No marks yet today' : 'No marks this day'
                }
                faded={marks.isPlaceholderData}
              />
            </>
          ) : marks.isError ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <p className="flex items-center gap-2 text-sm font-medium">
                <CircleAlert className="size-5 shrink-0 text-destructive" />
                Couldn’t load this day’s marks.
              </p>
              <Button
                variant="outline"
                onClick={() => void marks.refetch()}
                disabled={marks.isFetching}
                className="rounded-lg border-2 border-border font-bold"
              >
                <RefreshCw className={cn(marks.isFetching && 'animate-spin')} />
                Try again
              </Button>
            </div>
          ) : (
            <p
              role="status"
              className="flex items-center justify-center gap-2 py-16 text-sm font-medium text-muted-foreground"
            >
              <Spinner aria-hidden className="size-4" />
              Loading marks…
            </p>
          )}
        </Card>

        {/* Only for students with assignments, so pages of teachers who
            don't give any stay as they were. */}
        {homework.data && homework.data.length > 0 ? (
          <StudentAssignments
            studentId={student.id}
            studentName={fullName}
            assignments={homework.data}
            editable={gradeAssignments}
            classroomName={classroomName}
            className={cardClass}
          />
        ) : homework.isError ? (
          <StudentAssignmentsError
            onRetry={() => void homework.refetch()}
            retrying={homework.isFetching}
            className={cardClass}
          />
        ) : null}

        {list.length > 0 && (
          <Card className={cn(cardClass, 'gap-2')}>
            <h2 className="text-lg font-bold">All marks</h2>
            <MarkList
              marks={list}
              timeZone={zone}
              classroomName={classroomName}
              // Not while another day's marks stand in for the one loading.
              readOnly={readOnly}
              onEditNote={
                marks.isPlaceholderData || readOnly
                  ? undefined
                  : (mark) =>
                      openMarkNote({
                        kind: 'teacher',
                        markId: mark.id,
                        studentId: student.id,
                        studentName: student.first_name || student.last_name,
                        markName: mark.name,
                        note: mark.note ?? '',
                        space: currentSpace(),
                      })
              }
              onDelete={
                marks.isPlaceholderData || readOnly
                  ? undefined
                  : (mark) => {
                      setMarkTarget({
                        mark,
                        date,
                        time: formatTime(markTime(mark), zone),
                        studentName: student.first_name || student.last_name,
                      })
                      setMarkOpen(true)
                    }
              }
            />
          </Card>
        )}

        {/* Not for a student in no current class: there's nothing to delete
            them from here. */}
        {student.classrooms.length > 0 && !readOnly && (
          <div className="border-t-2 border-border pt-6">
            <Button
              variant="outline"
              onClick={() => {
                setDeleteTarget({
                  id: student.id,
                  first_name: student.first_name,
                  last_name: student.last_name,
                  classrooms: student.classrooms,
                })
                setDeleteKey((k) => k + 1)
                setDeleteOpen(true)
              }}
              className="h-11 rounded-lg border-2 px-4 font-bold"
            >
              <Trash2 />
              Delete student
            </Button>
          </div>
        )}
      </main>

      {deleteTarget && (
        <DeleteStudentDialog
          key={deleteKey}
          target={deleteTarget}
          openClassId={openClassId}
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          onDeleted={onDeleted}
        />
      )}

      {markTarget && (
        <DeleteMarkDialog
          target={markTarget}
          open={markOpen}
          onOpenChange={setMarkOpen}
          onDeleted={() => {
            markDeleted.current = true
          }}
          finalFocus={() => {
            if (!markDeleted.current) return true
            markDeleted.current = false
            return dayHeadingRef.current
          }}
        />
      )}

      {/* Only on paper. A week's or month's report while one is printing;
        otherwise the day's, rendered once the day is in (not while a
        different day's marks stand in), so Print never shows the wrong
        day. */}
      {periodMarks && printing !== 'day' ? (
        <PeriodReport
          range={{ ...periodMarks.range, period: printing }}
          student={student}
          marks={periodMarks.marks}
          days={periodMarks.days}
          assignments={
            showAssignments && homework.data
              ? inRange(
                  homework.data,
                  periodMarks.range.from,
                  periodMarks.range.to,
                )
              : undefined
          }
          teacherName={teacherName}
          timeZone={zone}
          classroomName={classroomName}
        />
      ) : (
        reportReady && (
          <StudentReport
            student={student}
            date={date}
            marks={list}
            assignments={homeworkForDay}
            teacherName={teacherName}
            timeZone={zone}
            classroomName={classroomName}
          />
        )
      )}
    </>
  )
}

/** The day in three numbers: positive, negative, and the busiest hour. */
function DaySummary({
  positive,
  negative,
  busiest,
}: {
  positive: number
  negative: number
  busiest: { hour: number; count: number } | null
}) {
  return (
    // Two across on phones, with the busiest hour on its own row below.
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <Stat label="Positive" keyClass="bg-chart-5" value={String(positive)} />
      <Stat
        label="Negative"
        keyClass="bg-destructive"
        value={String(negative)}
      />
      <Stat
        className="col-span-2 sm:col-span-1"
        label="Busiest hour"
        value={busiest ? formatHourSpan(busiest.hour) : '—'}
        note={busiest ? `${busiest.count} marks` : undefined}
      />
    </dl>
  )
}

function Stat({
  label,
  value,
  keyClass,
  note,
  className,
}: {
  className?: string
  label: string
  value: string
  /** A small dot in the series color, beside the label. */
  keyClass?: string
  note?: string
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-0.5 rounded-lg bg-muted px-3 py-2',
        className,
      )}
    >
      <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {keyClass && (
          <span
            aria-hidden
            className={cn('size-2 shrink-0 rounded-full', keyClass)}
          />
        )}
        <span className="truncate">{label}</span>
      </dt>
      <dd className="text-xl font-bold">
        {value}
        {note && (
          <span className="block text-xs font-medium text-muted-foreground">
            {note}
          </span>
        )}
      </dd>
    </div>
  )
}

/**
 * Every mark in words, earliest first: the chart's table view. Each has a
 * trash can to delete it (it asks first). A mark's note shows on a second
 * line, under its name, and its note button adds or edits it.
 */
function MarkList({
  marks,
  timeZone: zone,
  classroomName,
  onEditNote,
  onDelete,
  readOnly = false,
}: {
  marks: Array<Mark>
  timeZone: string
  classroomName?: (id: string) => string | undefined
  /** A note (or its button) was pressed. Left out, they're off. */
  onEditNote?: (mark: Mark) => void
  /** The trash can was pressed. Left out, the trash cans are off. */
  onDelete?: (mark: Mark) => void
  /** No note buttons or trash cans at all (a co-teacher with View only). */
  readOnly?: boolean
}) {
  const sorted = [...marks].sort((a, b) =>
    markTime(a).localeCompare(markTime(b)),
  )

  return (
    <ol className="flex flex-col divide-y divide-foreground/10">
      {sorted.map((mark) => {
        const time = formatTime(markTime(mark), zone)
        return (
          <li key={mark.id} className="flex flex-col py-2.5">
            <div className="flex items-center gap-3">
              <span className="w-18 shrink-0 text-sm text-muted-foreground tabular-nums">
                {time}
              </span>
              <span
                aria-hidden
                className={cn(
                  'size-2.5 shrink-0 rounded-full',
                  mark.is_positive ? 'bg-chart-5' : 'bg-destructive',
                )}
              />
              <span className="min-w-0 flex-1 truncate text-sm font-bold">
                {mark.name}
              </span>
              {/* Given through a link the teacher shared with a substitute. */}
              {mark.from_sub && (
                <span className="shrink-0 rounded-full border-2 border-border bg-muted px-2 text-xs font-bold">
                  Sub
                  <span className="sr-only"> (given by a substitute)</span>
                </span>
              )}
              <span className="shrink-0 text-right text-xs text-muted-foreground">
                {mark.is_positive ? 'Positive' : 'Negative'}
                {classroomName && (
                  <span className="block">
                    {classroomName(mark.classroom_id)}
                  </span>
                )}
              </span>
              {!readOnly && (
                <Button
                  variant="ghost"
                  size="icon-lg"
                  aria-label={`${mark.note ? 'Edit the note on' : 'Add a note to'} “${mark.name}” at ${time}`}
                  disabled={!onEditNote}
                  onClick={() => onEditNote?.(mark)}
                  className="-my-1.5 -mr-2 rounded-lg text-muted-foreground"
                >
                  {mark.note ? (
                    <MessageSquareText className="size-4" />
                  ) : (
                    <MessageSquarePlus className="size-4" />
                  )}
                </Button>
              )}
              {/* Small and quiet, but a 36px target. The negative margins keep
              the row as tall as before. */}
              {!readOnly && (
                <Button
                  variant="ghost"
                  size="icon-lg"
                  aria-label={`Delete “${mark.name}” at ${time}`}
                  disabled={!onDelete}
                  onClick={() => onDelete?.(mark)}
                  className="-my-1.5 -mr-2 rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive dark:hover:bg-destructive/20"
                >
                  <Trash2 className="size-4" />
                </Button>
              )}
            </div>
            {/* Lined up with the name: past the time, the dot and their gaps. */}
            {mark.note && (
              <div className="mt-0.5 pl-26.5">
                {readOnly || !onEditNote ? (
                  <p className="text-sm break-words text-muted-foreground">
                    {mark.note}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => onEditNote(mark)}
                    className="-mx-1 rounded-md px-1 text-left text-sm break-words text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none"
                  >
                    <span className="sr-only">Edit the note: </span>
                    {mark.note}
                  </button>
                )}
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

function StudentMissing({
  notFound,
  onRetry,
  retrying,
}: {
  notFound: boolean
  onRetry: () => void
  retrying: boolean
}) {
  return (
    <Empty className="max-w-md">
      <EmptyHeader>
        <EmptyMedia
          variant="icon"
          className="size-14 rounded-lg border-2 border-border bg-muted text-foreground"
        >
          {notFound ? (
            <UserX className="size-7" />
          ) : (
            <CircleAlert className="size-7" />
          )}
        </EmptyMedia>
        <EmptyTitle className="text-2xl font-bold">
          {notFound ? 'Student not found' : 'Couldn’t load this student'}
        </EmptyTitle>
        <EmptyDescription className="text-base">
          {notFound
            ? 'They may have been removed from your classes.'
            : 'Check your connection and try again.'}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {notFound ? (
          <Link to="/classes" className={buttonVariants({ size: 'lg' })}>
            Back to classes
          </Link>
        ) : (
          <Button onClick={onRetry} disabled={retrying} size="lg">
            <RefreshCw className={cn(retrying && 'animate-spin')} />
            Try again
          </Button>
        )}
      </EmptyContent>
    </Empty>
  )
}

/** Minutes into the day now, ticking every 30 seconds; null when off. */
function useMinutesNow(on: boolean, zone: string) {
  const [now, setNow] = useState(() => minutesIntoDay(new Date(), zone))
  useEffect(() => {
    if (!on) return
    const timer = setInterval(
      () => setNow(minutesIntoDay(new Date(), zone)),
      30_000,
    )
    return () => clearInterval(timer)
  }, [on, zone])
  return on ? now : null
}

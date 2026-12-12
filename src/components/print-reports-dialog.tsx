import { useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CircleAlert, Printer, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import type { Student } from '#/lib/auth'
import { isDateString, useToday } from '#/lib/day'
import { classReportsQueryOptions } from '#/lib/students'
import type { ClassReports } from '#/lib/students'
import { classReportAssignmentsQueryOptions } from '#/lib/assignments'
import type { DayAssignment } from '#/lib/assignments'
import {
  PERIODS,
  formatPeriod,
  formatThrough,
  isPartial,
  periodRange,
} from '#/lib/report-period'
import type { PeriodRange, ReportPeriod } from '#/lib/report-period'
import { usePermission } from '#/lib/workspace'
import { OfflineNote } from '#/components/offline-note'
import { ResponsiveDialog } from '#/components/responsive-dialogue'

/** What goes on paper: the students to print, in order, and their data. */
export type ReportsToPrint = {
  classroomId: string
  /** The day, week or month the reports are for. */
  range: PeriodRange
  students: Array<Student>
  data: ClassReports
  /**
   * The period's assignments of everyone in the class. None for a
   * co-teacher who wasn't given Assignments: their reports show marks only.
   */
  assignments: Array<DayAssignment>
}

/** The choices, as the dialog's buttons say them. */
const PERIOD_CHOICES: Record<ReportPeriod, string> = {
  day: 'Daily',
  week: 'Weekly',
  month: 'Monthly',
}

/**
 * Print the picked students' reports, one page each: daily (StudentReport),
 * weekly or monthly (PeriodReport). The class's reports load in one request
 * when it opens, and its assignments in another; the Print button then
 * starts the print straight from its tap, since browsers can refuse a print
 * that starts later.
 *
 * Starts on today's daily report, with a day field for another day (or the
 * week or month it's in). Students with no marks then are left out unless
 * the teacher unticks "Skip".
 */
export function PrintReportsDialog({
  open,
  onOpenChange,
  classroomId,
  students,
  onPrint,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  classroomId: string
  /** The picked students, in roster order. */
  students: Array<Student>
  onPrint: (reports: ReportsToPrint) => void
}) {
  return (
    <ResponsiveDialog
      isOpen={open}
      setIsOpen={onOpenChange}
      title="Print reports"
      description="One page per student for their family: their marks and assignments for a day, a week or a month, with lines to sign."
      showDescription
    >
      {open && (
        <PrintReportsSteps
          classroomId={classroomId}
          students={students}
          onPrint={onPrint}
        />
      )}
    </ResponsiveDialog>
  )
}

function PrintReportsSteps({
  classroomId,
  students,
  onPrint,
}: {
  classroomId: string
  students: Array<Student>
  onPrint: (reports: ReportsToPrint) => void
}) {
  const today = useToday()
  const [period, setPeriod] = useState<ReportPeriod>('day')
  const [date, setDate] = useState(today)
  const [skipEmpty, setSkipEmpty] = useState(true)
  const dayId = useId()
  const periodId = useId()
  const range = periodRange(period, date, today)
  const span = period === 'day' ? 'that day' : `that ${period}`

  const reports = useQuery(classReportsQueryOptions(classroomId, range))
  const withAssignments = usePermission('assignments') !== 'none'
  const assignments = useQuery({
    ...classReportAssignmentsQueryOptions(classroomId, range),
    enabled: withAssignments,
  })
  const dayAssignments = withAssignments ? assignments.data : []
  // Not while refetching: what's cached may be missing a mark just given.
  const ready =
    reports.data !== undefined &&
    !reports.isFetching &&
    dayAssignments !== undefined &&
    !assignments.isFetching
  const failed =
    (reports.isError && !reports.isFetching) ||
    (assignments.isError && !assignments.isFetching)

  // Students who've left the class since they were picked aren't in the
  // reports, and are left out.
  const byId = new Map(reports.data?.students.map((s) => [s.student_id, s]))
  const found = students.filter((s) => byId.has(s.id))
  const withMarks = found.filter((s) => (byId.get(s.id)?.marks.length ?? 0) > 0)
  const emptyCount = found.length - withMarks.length
  // Skipping is offered only when some, not all, have no marks.
  const canSkip = emptyCount > 0 && withMarks.length > 0
  const toPrint = canSkip && skipEmpty ? withMarks : found

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-bold">Report</legend>
        <div className="grid grid-cols-3 gap-2">
          {PERIODS.map((p) => (
            <label
              key={p}
              className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-border bg-card px-2 py-2 text-sm font-bold transition-colors has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:ring-4 has-focus-visible:ring-ring motion-reduce:transition-none"
            >
              <input
                type="radio"
                name={periodId}
                value={p}
                checked={period === p}
                onChange={() => setPeriod(p)}
                className="size-4 shrink-0 accent-primary"
              />
              {PERIOD_CHOICES[p]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={dayId} className="text-sm font-bold">
          {period === 'day'
            ? 'Day'
            : period === 'week'
              ? 'Any day in the week'
              : 'Any day in the month'}
        </label>
        <Input
          id={dayId}
          type="date"
          value={date}
          max={today}
          onChange={(e) => {
            const picked = e.target.value
            if (isDateString(picked) && picked <= today) setDate(picked)
          }}
          className="h-11 w-auto self-start rounded-lg border-2 border-border bg-card px-3 text-base font-bold"
        />
        {period !== 'day' && (
          <p className="text-sm text-muted-foreground">
            {formatPeriod(range)}
            {isPartial(range) && `, through ${formatThrough(range)}`}
          </p>
        )}
      </div>

      {ready ? (
        <>
          {canSkip && (
            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-2 border-border bg-card px-4 py-2 transition-colors has-checked:border-primary has-checked:bg-primary/10 motion-reduce:transition-none">
              <input
                type="checkbox"
                checked={skipEmpty}
                onChange={(e) => setSkipEmpty(e.target.checked)}
                className="size-5 shrink-0 accent-primary"
              />
              <span className="font-bold">
                Skip the {emptyCount} with no marks {span}
              </span>
            </label>
          )}
          {found.length > 0 && withMarks.length === 0 && (
            <p className="text-muted-foreground">
              None of them got marks {span}. Each page will say so.
            </p>
          )}
          {found.length === 0 && (
            <p className="text-muted-foreground">
              These students aren’t in this class anymore.
            </p>
          )}
        </>
      ) : failed ? (
        <div className="flex flex-col items-start gap-3">
          <p
            role="alert"
            className="flex items-center gap-2 text-sm font-medium"
          >
            <CircleAlert className="size-5 shrink-0 text-destructive" />
            Couldn’t get the reports ready.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              if (reports.isError) void reports.refetch()
              if (assignments.isError) void assignments.refetch()
            }}
            className="h-10 rounded-lg border-2 border-border bg-card font-bold"
          >
            <RefreshCw />
            Try again
          </Button>
        </div>
      ) : reports.fetchStatus === 'paused' ||
        assignments.fetchStatus === 'paused' ? null : (
        <p
          role="status"
          className="flex items-center gap-2 text-sm font-medium text-muted-foreground"
        >
          <Spinner aria-hidden className="size-4" />
          Getting {students.length}{' '}
          {students.length === 1 ? 'report' : 'reports'} ready…
        </p>
      )}

      <div className="flex flex-col gap-2">
        <OfflineNote action="print reports" />
        <Button
          onClick={() => {
            if (!reports.data || !dayAssignments) return
            onPrint({
              classroomId,
              range,
              students: toPrint,
              data: reports.data,
              assignments: dayAssignments,
            })
          }}
          disabled={!ready || toPrint.length === 0}
          className="h-12 rounded-lg border-2 border-border text-base font-bold shadow-sm"
        >
          <Printer className="size-5" />
          {ready
            ? `Print ${toPrint.length} ${toPrint.length === 1 ? 'report' : 'reports'}`
            : 'Print reports'}
        </Button>
      </div>
    </div>
  )
}

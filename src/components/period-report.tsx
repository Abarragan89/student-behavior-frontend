import { dayTally, gradePercent, gradesByCategory } from '#/lib/assignments'
import type { AssignmentStatus, DayAssignment, Tally } from '#/lib/assignments'
import { formatFullDate, formatShortDay, isWeekend, parseDate } from '#/lib/day'
import { localDate, markTime } from '#/lib/marks'
import type { Mark } from '#/lib/marks'
import { schoolDaysToShow } from '#/lib/mark-stats'
import type { DayCount } from '#/lib/mark-stats'
import {
  PERIOD_LABELS,
  PERIOD_WORDS,
  formatPeriod,
  formatThrough,
  isPartial,
  weeklyTotals,
} from '#/lib/report-period'
import type { PeriodRange } from '#/lib/report-period'
import type { StudentDetail } from '#/lib/students'
import { MarkSymbol, Meter, SplitBar } from '#/components/report-charts'
import {
  Box,
  HomeAndComments,
  MarksByKind,
  REPORT_STATUS,
  ReportArticle,
  ReportFooter,
  ReportHeader,
  ReportStatusMark,
  Signatures,
  SummaryBox,
  countOf,
  markTiles,
  marksDetail,
  marksHeadline,
  talkingPoints,
} from '#/components/report-parts'
import type { Tile } from '#/components/report-parts'
import { cn } from '@/lib/utils'

// What's left off so the page stays one sheet. A parent reads the most
// common kinds and the latest notes; the app has the rest.
/** Kinds of mark listed per box before "and N other kinds". */
const TYPES_SHOWN = { week: 4, month: 4 }
/** Notes printed per box, the latest ones. */
const NOTES_SHOWN = { week: 1, month: 1 }
/** A week's assignments named in each category's row before "+N more". */
const NAMED_PER_CATEGORY = 6
/** The legend's order: done, half, not done, not checked. */
const STATUS_ORDER: Array<AssignmentStatus | null> = [
  'complete',
  'half_credit',
  'incomplete',
  null,
]

/**
 * A week or a month of a student's marks and assignments, printed for the
 * family. It opens like the daily report (a headline, the numbers, the
 * split), then shows how the days (or weeks) compared, with the best one
 * picked out. Then what went well and what to work on, with the teacher's
 * notes, and the assignment grade for each of the teacher's categories
 * (Classwork, Homework…): a week names its assignments; a month only
 * counts them. Ideas
 * for home (checking in on work marked incomplete, too) and lines to sign
 * last.
 *
 * Like the daily report (student-report.tsx), it's only shown on paper and
 * laid out for it. The page using it names the saved PDF.
 */
export function PeriodReport({
  range,
  student,
  marks,
  days,
  assignments,
  teacherName,
  timeZone: zone,
  classroomName,
}: {
  /** A week or a month (a day is StudentReport). */
  range: PeriodRange & { period: 'week' | 'month' }
  student: StudentDetail
  /** Every mark of the period, earliest first. */
  marks: Array<Mark>
  /** One count per day from range.from to range.to. */
  days: Array<DayCount>
  /**
   * The period's assignments. Left out when they couldn't load or aren't
   * shared with this co-teacher: the box isn't printed then.
   */
  assignments?: Array<DayAssignment>
  teacherName: string
  timeZone: string
  /** The class a mark was given in, only when there's more than one. */
  classroomName?: (classroomId: string) => string | undefined
}) {
  const { period } = range
  const when = PERIOD_WORDS[period]
  const fullName = `${student.first_name} ${student.last_name}`.trim()
  const first = student.first_name || fullName
  const positive = marks.filter((m) => m.is_positive).length
  const negative = marks.length - positive
  const work = assignments && assignments.length > 0 ? assignments : undefined
  const all = work && dayTally(work)

  const schoolDays = days.filter((d) => !isWeekend(d.date)).length
  const marked = days.filter((d) => d.positive + d.negative > 0).length
  let detail = marksDetail(first, positive, negative, when)
  if (marks.length > 0 && schoolDays > 0) {
    detail += ` Marks on ${marked} of ${schoolDays} school days.`
  }
  const tiles: Array<Tile> = markTiles(positive, negative)
  if (all) {
    const percent = gradePercent(all)
    tiles.push({
      label: 'Assignment grade',
      value: percent === null ? '—' : `${percent}%`,
      note:
        percent === null
          ? 'none checked yet'
          : countOf(all.total, 'assignment'),
      symbol: <ReportStatusMark status="complete" />,
    })
  }

  const cells: Array<Cell> =
    period === 'week'
      ? schoolDaysToShow(days, '').map((d) => {
          const { weekday, monthDay } = formatShortDay(d.date)
          return { key: d.date, label: weekday, sub: monthDay, ...d }
        })
      : weeklyTotals(days).map((w) => ({
          key: w.date,
          label: shortRange(w.date, w.last),
          positive: w.positive,
          negative: w.negative,
        }))

  const dayOf = (m: Mark) =>
    new Date(markTime(m)).toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'numeric',
      day: 'numeric',
      timeZone: zone,
    })

  return (
    <ReportArticle>
      <ReportHeader
        label={PERIOD_LABELS[period]}
        student={student}
        teacherName={teacherName}
        when={formatPeriod(range)}
        note={isPartial(range) ? `Through ${formatThrough(range)}` : undefined}
      />

      <SummaryBox
        headline={marksHeadline(positive, negative, when)}
        detail={detail}
        tiles={tiles}
        positive={positive}
        negative={negative}
        split={false}
      >
        {marks.length > 0 && (
          <Strip
            title={period === 'week' ? 'Day by day' : 'Week by week'}
            best={period === 'week' ? 'Best day' : 'Best week'}
            cells={cells}
          />
        )}
      </SummaryBox>

      <MarksByKind
        marks={marks}
        when={when}
        typesShown={TYPES_SHOWN[period]}
        notesShown={NOTES_SHOWN[period]}
        noteWhen={dayOf}
        classroomName={classroomName}
      />

      {work && all && (
        <Box
          title="Assignments"
          aside={
            // A week's names have marks before them: the key goes up here.
            period === 'week' ? (
              <StatusLegend assignments={work} />
            ) : (
              countOf(all.total, 'assignment')
            )
          }
        >
          <Grades assignments={work} named={period === 'week'} />
        </Box>
      )}

      {/* Together: on a full page they go on to the next one as a whole,
        not the footer alone. */}
      <div className="break-inside-avoid space-y-3">
        <HomeAndComments
          points={talkingPoints({
            first,
            marks,
            when,
            span: period,
            assignments: work,
          })}
        />
        <Signatures studentName={fullName} teacherName={teacherName} />
        <ReportFooter>
          Marks are moments the teacher chose to record, not a full record of
          the {period}.
          {work && (
            <>
              {' '}
              Assignment grades count complete in full, half credit as half and
              incomplete as none; work not checked yet isn’t counted.
            </>
          )}{' '}
          Printed {formatFullDate(localDate())}.
        </ReportFooter>
      </div>
    </ReportArticle>
  )
}

/** A day of the week, or a week of the month, in the strip. */
type Cell = {
  key: string
  label: string
  sub?: string
  positive: number
  negative: number
}

/** "Dec 1 – 4", or "Dec 7" for a week of one day. */
function shortRange(from: string, to: string) {
  const format = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  })
  return from === to
    ? format.format(parseDate(from))
    : format.formatRange(parseDate(from), parseDate(to))
}

/**
 * The one with the most positive marks over needs-work ones, if there's a
 * clear one: none when it ties, when it has no positive marks, or when only
 * one had marks at all (nothing to compare).
 */
function bestOf(cells: Array<Cell>) {
  const marked = cells.filter((c) => c.positive + c.negative > 0)
  if (marked.length < 2) return undefined
  const score = (c: Cell) => c.positive - c.negative
  const top = Math.max(...marked.map(score))
  const tops = marked.filter((c) => score(c) === top)
  return tops.length === 1 && tops[0].positive > 0 ? tops[0].key : undefined
}

/**
 * The days of the week (or weeks of the month) side by side, each with its
 * counts and split, so a parent sees which went well: the best is outlined.
 */
function Strip({
  title,
  best,
  cells,
}: {
  title: string
  /** "Best day", "Best week". */
  best: string
  cells: Array<Cell>
}) {
  const bestKey = bestOf(cells)
  return (
    <div className="mt-3">
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[9pt]">
        <h3 className="font-bold tracking-wider text-neutral-600 uppercase">
          {title}
        </h3>
        {bestKey && (
          <p className="font-bold">
            <span className="text-report-positive">★</span> {best}
          </p>
        )}
      </div>
      <ol
        className="grid gap-2"
        style={{
          gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))`,
        }}
      >
        {cells.map((cell) => {
          const isBest = cell.key === bestKey
          const empty = cell.positive + cell.negative === 0
          return (
            <li
              key={cell.key}
              className={cn(
                'rounded-lg bg-white px-2 py-1.5',
                isBest
                  ? 'border-2 border-report-positive'
                  : 'border border-neutral-300',
              )}
            >
              <p className="flex items-baseline justify-between gap-1 text-[9pt] whitespace-nowrap">
                <b>
                  {isBest && <span className="text-report-positive">★ </span>}
                  {cell.label}
                </b>
                {cell.sub && (
                  <span className="text-neutral-600">{cell.sub}</span>
                )}
              </p>
              {empty ? (
                <p className="mt-1 text-[9pt] text-neutral-500">No marks</p>
              ) : (
                <>
                  <p className="mt-0.5 flex gap-3 text-[12pt] leading-tight font-bold">
                    <span className="flex items-center gap-1">
                      <MarkSymbol positive />
                      {cell.positive}
                    </span>
                    <span className="flex items-center gap-1">
                      <MarkSymbol positive={false} />
                      {cell.negative}
                    </span>
                  </p>
                  <SplitBar
                    positive={cell.positive}
                    negative={cell.negative}
                    thin
                    className="mt-1"
                  />
                </>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** "6 complete · 1 half credit · 2 not checked yet". */
function tallyParts(t: Tally) {
  const parts: Array<string> = []
  if (t.complete > 0) parts.push(`${t.complete} complete`)
  if (t.half_credit > 0) parts.push(`${t.half_credit} half credit`)
  if (t.incomplete > 0) parts.push(`${t.incomplete} incomplete`)
  if (t.notMarked > 0) parts.push(`${t.notMarked} not checked yet`)
  return parts.join(' · ')
}

/**
 * Each category's grade as a percent and a meter (all of them together is
 * the summary's tile). A week names each category's assignments, each after its
 * mark; a month only counts them. Work marked incomplete is named in "Talk
 * about it at home", as something to check in on.
 */
function Grades({
  assignments,
  named,
}: {
  assignments: Array<DayAssignment>
  named: boolean
}) {
  return (
    // The name column fits the longest name, from 6em to 10em (longer
    // ones wrap), so the meters line up.
    <div className="grid grid-cols-[minmax(6em,max-content)_3.25em_6.5em_1fr] items-center gap-x-3 gap-y-2">
      {gradesByCategory(assignments).map((g) => (
        <div key={g.categoryId} className="contents">
          <span className="max-w-[10em] font-bold break-words">{g.name}</span>
          <span className="text-right text-[12pt] leading-tight font-bold tabular-nums">
            {g.percent === null ? '—' : `${g.percent}%`}
          </span>
          <Meter percent={g.percent} />
          <span className="min-w-0 text-[9pt] text-neutral-700">
            {named ? (
              <Named
                items={assignments.filter(
                  (a) => a.category_id === g.categoryId,
                )}
              />
            ) : (
              tallyParts(g.tally)
            )}
          </span>
        </div>
      ))}
    </div>
  )
}

/** A category's assignments for the week, each after its mark, as a line. */
function Named({ items }: { items: Array<DayAssignment> }) {
  const more = items.length - NAMED_PER_CATEGORY
  return (
    <span className="flex min-w-0 flex-wrap gap-x-3 gap-y-0.5 text-neutral-900">
      {items.slice(0, NAMED_PER_CATEGORY).map((a) => (
        <span
          key={`${a.id}-${a.student_id}`}
          className="flex min-w-0 items-center gap-1"
        >
          <ReportStatusMark status={a.status} />
          <span className="min-w-0 break-words">{a.title}</span>
        </span>
      ))}
      {more > 0 && <span className="text-neutral-600">+{more} more</span>}
    </span>
  )
}

/** What the marks before the names mean: the ones used, in this order. */
function StatusLegend({ assignments }: { assignments: Array<DayAssignment> }) {
  const used = STATUS_ORDER.filter((status) =>
    assignments.some((a) => a.status === status),
  )
  return (
    <span className="flex gap-x-3 text-[8.5pt]">
      {used.map((status) => (
        <span key={status ?? 'none'} className="flex items-center gap-1">
          <ReportStatusMark status={status} />
          {status ? REPORT_STATUS[status] : 'Not checked yet'}
        </span>
      ))}
    </span>
  )
}

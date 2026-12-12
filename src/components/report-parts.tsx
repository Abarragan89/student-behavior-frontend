import type { ReactNode } from 'react'
import { Check, House, Minus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AssignmentStatus, DayAssignment } from '#/lib/assignments'
import { markTime } from '#/lib/marks'
import type { Mark } from '#/lib/marks'
import { countByType } from '#/lib/mark-stats'
import type { TypeCount } from '#/lib/mark-stats'
import type { StudentDetail } from '#/lib/students'
import { CountBar, MarkSymbol, SplitBar } from '#/components/report-charts'
import { Wordmark } from '#/components/Wordmark'

// The pieces every printed report is made of (student-report.tsx is the
// daily one, period-report.tsx the weekly and monthly ones). Written for a
// parent reading it at the kitchen table: one plain headline first, then
// boxes that each answer one question (what went well, what to work on,
// how schoolwork went, what to do at home), then lines to sign. Laid out for
// paper (no sm: or md:), always dark ink on white, and sized to fit one
// Letter or A4 page.

/**
 * The page itself: on screen all the time but only shown on paper
 * (`print:block`), so the browser's own Print menu prints it too. Its
 * blocks are spaced evenly down the page; a day, with less on it, more
 * widely.
 */
export function ReportArticle({
  roomy = false,
  children,
}: {
  roomy?: boolean
  children: ReactNode
}) {
  return (
    <article
      className={cn(
        'hidden bg-white',
        roomy ? 'space-y-4' : 'space-y-3',
        'text-[10pt] leading-snug text-neutral-900 [-webkit-print-color-adjust:exact] [print-color-adjust:exact] print:block',
      )}
    >
      {children}
    </article>
  )
}

/** Who it's about, their classes and teacher, and when it covers. */
export function ReportHeader({
  label,
  student,
  teacherName,
  when,
  note,
}: {
  /** "Daily report", "Weekly report". */
  label: string
  student: StudentDetail
  teacherName: string
  when: string
  /** Under the date: "Through Thu, Dec 10" for a week still going on. */
  note?: string
}) {
  const fullName = `${student.first_name} ${student.last_name}`.trim()
  const classes = student.classrooms.map((c) => c.name).join(' · ')
  return (
    <header className="flex items-end justify-between gap-6 border-b-2 border-neutral-900 pb-2.5">
      <div className="min-w-0">
        <p className="text-[9pt] font-bold tracking-widest text-neutral-600 uppercase">
          {label}
        </p>
        <h1 className="text-[22pt] leading-tight font-bold break-words">
          {fullName}
        </h1>
        <p className="text-neutral-700">
          {classes}
          {classes && teacherName && ' · '}
          {teacherName && <>Teacher: {teacherName}</>}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-[13pt] leading-tight font-bold whitespace-nowrap">
          {when}
        </p>
        {note && (
          <p className="text-[9pt] whitespace-nowrap text-neutral-600">
            {note}
          </p>
        )}
      </div>
    </header>
  )
}

/**
 * A box on the page that answers one question, under a plain title. A
 * colored rule on top ties it to positive or needs-work marks.
 */
export function Box({
  title,
  icon,
  aside,
  accent,
  className,
  children,
}: {
  title: string
  icon?: ReactNode
  /** Small, on the title's right: "6 marks", a key to the marks. */
  aside?: ReactNode
  accent?: 'positive' | 'negative'
  className?: string
  children: ReactNode
}) {
  return (
    <section
      className={cn(
        'break-inside-avoid rounded-xl border border-neutral-300 px-3.5 pt-2 pb-2.5',
        accent && 'border-t-4',
        accent === 'positive' && 'border-t-report-positive',
        accent === 'negative' && 'border-t-report-negative',
        className,
      )}
    >
      <header className="mb-1.5 flex items-baseline justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-[11pt] font-bold">
          {icon}
          {title}
        </h2>
        {aside && (
          <div className="text-[9pt] whitespace-nowrap text-neutral-600">
            {aside}
          </div>
        )}
      </header>
      {children}
    </section>
  )
}

/** One headline number: what it counts, then the number itself. */
export type Tile = {
  label: string
  value: string
  symbol?: ReactNode
  /** Small, after the number: "4 assignments". */
  note?: string
}

/**
 * The top of every report: a headline in plain words, a sentence of detail,
 * the headline numbers, and the split of positive to needs-work marks as a
 * bar. A week or month has its day-by-day or week-by-week strip instead.
 */
export function SummaryBox({
  headline,
  detail,
  tiles,
  positive,
  negative,
  split = true,
  children,
}: {
  headline: string
  detail: string
  tiles: Array<Tile>
  positive: number
  negative: number
  /** The bar of the split: off when the strip below has one per cell. */
  split?: boolean
  children?: ReactNode
}) {
  return (
    <section className="break-inside-avoid rounded-xl border border-neutral-300 bg-neutral-50 px-4 pt-3 pb-3.5">
      <h2 className="text-[15pt] leading-tight font-bold">{headline}</h2>
      <p className="mt-0.5 text-neutral-700">{detail}</p>
      <dl
        className="mt-2.5 grid gap-2.5"
        style={{
          gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))`,
        }}
      >
        {tiles.map((tile) => (
          <div
            key={tile.label}
            className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5"
          >
            <dt className="flex items-center gap-1 text-[9pt] text-neutral-600">
              {tile.symbol}
              {tile.label}
            </dt>
            <dd className="text-[18pt] leading-tight font-bold">
              {tile.value}
              {tile.note && (
                <span className="ml-1.5 text-[9pt] font-normal text-neutral-600">
                  {tile.note}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {split && (
        <SplitBar positive={positive} negative={negative} className="mt-2.5" />
      )}
      {children}
    </section>
  )
}

/** The headline tiles for marks: positive, then needs work. */
export function markTiles(positive: number, negative: number): Array<Tile> {
  return [
    {
      label: 'Positive',
      value: String(positive),
      symbol: <MarkSymbol positive />,
    },
    {
      label: 'Needs work',
      value: String(negative),
      symbol: <MarkSymbol positive={false} />,
    },
  ]
}

/**
 * "What went well" and "What to work on", side by side: each kind of mark
 * with a bar on one scale shared by both boxes, how many times, and the
 * teacher's notes under the kind they were written on. A day also lists the
 * times. Nothing when there are no marks: the headline says so.
 */
export function MarksByKind({
  marks,
  when,
  typesShown,
  notesShown,
  timeOf,
  noteWhen,
  classroomName,
}: {
  /** Earliest first. */
  marks: Array<Mark>
  /** "on Friday", "this week". */
  when: string
  /** Kinds listed per box before "and N more". */
  typesShown: number
  /** Notes printed per box, the latest ones. */
  notesShown: number
  /** A day's: each mark's time, listed under its kind. */
  timeOf?: (mark: Mark) => string
  /** When a note's mark was given: a time for a day, a day for a week. */
  noteWhen: (mark: Mark) => string
  /** The class a mark was given in, only when there's more than one. */
  classroomName?: (classroomId: string) => string | undefined
}) {
  if (marks.length === 0) return null
  const types = countByType(marks)
  const max = types[0].count
  const box = (positive: boolean) => {
    const these = types.filter((t) => t.isPositive === positive)
    const shown = these.slice(0, typesShown)
    const shownIds = new Set(shown.map((t) => t.id))
    const noted = marks.filter(
      (m) => m.is_positive === positive && m.note?.trim(),
    )
    const notes = noted
      .filter((m) => shownIds.has(m.mark_type_id))
      .slice(-notesShown)
    const total = these.reduce((sum, t) => sum + t.count, 0)
    return (
      <Box
        title={positive ? 'What went well' : 'What to work on'}
        icon={<MarkSymbol positive={positive} />}
        aside={total > 0 ? countOf(total, 'mark') : undefined}
        accent={positive ? 'positive' : 'negative'}
      >
        {shown.length === 0 ? (
          <p className="text-neutral-600">
            {positive
              ? `No positive marks ${when}.`
              : `No needs-work marks ${when}. That’s worth celebrating.`}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {shown.map((type) => (
              <TypeRow
                key={type.id}
                type={type}
                max={max}
                times={
                  timeOf &&
                  marks
                    .filter((m) => m.mark_type_id === type.id)
                    .map((m) => timeOf(m))
                }
                notes={notes.filter((m) => m.mark_type_id === type.id)}
                noteWhen={noteWhen}
                classroomName={classroomName}
              />
            ))}
          </ul>
        )}
        {these.length > shown.length && (
          <p className="mt-1.5 text-[9pt] text-neutral-600">
            And {countOf(these.length - shown.length, 'other kind')}.
          </p>
        )}
        {noted.length > notes.length && (
          <p className="mt-1.5 text-[9pt] text-neutral-600">
            {countOf(noted.length - notes.length, 'earlier note')} not shown.
          </p>
        )}
      </Box>
    )
  }
  return (
    <div className="grid grid-cols-2 items-start gap-3">
      {box(true)}
      {box(false)}
    </div>
  )
}

/** One kind of mark: its name, a bar, how many, then times and notes. */
function TypeRow({
  type,
  max,
  times,
  notes,
  noteWhen,
  classroomName,
}: {
  type: TypeCount
  max: number
  times?: Array<string>
  notes: Array<Mark>
  noteWhen: (mark: Mark) => string
  classroomName?: (classroomId: string) => string | undefined
}) {
  return (
    <li className="break-inside-avoid">
      <div className="grid grid-cols-[1fr_4.5em_1.5em] items-center gap-2">
        <span className="min-w-0 font-bold break-words">{type.name}</span>
        <CountBar count={type.count} max={max} positive={type.isPositive} />
        <span className="text-right font-bold tabular-nums">{type.count}</span>
      </div>
      {times && times.length > 0 && (
        <p className="text-[9pt] text-neutral-600">{times.join(' · ')}</p>
      )}
      {notes.map((mark) => (
        <blockquote
          key={mark.id}
          className="mt-1 border-l-2 border-neutral-300 pl-2 text-[9pt]"
        >
          <span className="italic">“{mark.note?.trim()}”</span>
          {/* A kind given once already shows its one time above. */}
          {times?.length !== 1 && (
            <span className="whitespace-nowrap text-neutral-600">
              {' '}
              — {noteWhen(mark)}
              {classroomName && `, ${classroomName(mark.classroom_id)}`}
            </span>
          )}
        </blockquote>
      ))}
    </li>
  )
}

/** The statuses on paper ("Not checked yet" where the app says "Not marked"). */
export const REPORT_STATUS: Record<AssignmentStatus, string> = {
  complete: 'Complete',
  half_credit: 'Half credit',
  incomplete: 'Incomplete',
}

/** ✓ complete, ½ half credit, ✗ incomplete, – not checked yet: reads in black and white. */
export function ReportStatusMark({
  status,
}: {
  status: AssignmentStatus | null
}) {
  const size = 'size-[0.95em] shrink-0'
  if (status === 'complete') {
    return (
      <Check
        aria-hidden
        strokeWidth={3.5}
        className={cn(size, 'text-report-positive')}
      />
    )
  }
  if (status === 'incomplete') {
    return (
      <X
        aria-hidden
        strokeWidth={3.5}
        className={cn(size, 'text-report-negative')}
      />
    )
  }
  if (status === 'half_credit') {
    return (
      <span
        aria-hidden
        className="w-[0.95em] shrink-0 text-center leading-none font-black"
      >
        ½
      </span>
    )
  }
  return <Minus aria-hidden className={cn(size, 'text-neutral-500')} />
}

/** A status in a small pill: its mark, then its word. */
export function StatusChip({ status }: { status: AssignmentStatus | null }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-px text-[8.5pt] font-bold whitespace-nowrap',
        status === 'complete' &&
          'border-report-positive/40 bg-report-positive/10',
        status === 'incomplete' &&
          'border-report-negative/50 bg-report-negative/10',
        (status === 'half_credit' || status === null) &&
          'border-neutral-300 bg-neutral-100',
      )}
    >
      <ReportStatusMark status={status} />
      {status ? REPORT_STATUS[status] : 'Not checked yet'}
    </span>
  )
}

/** Ideas to talk about at home, next to lines for the family's comments. */
export function HomeAndComments({
  points,
  lines = 2,
}: {
  points: Array<{ lead: string; text: string }>
  /** Lines to write on: more when the page has room. */
  lines?: number
}) {
  return (
    <div className="grid grid-cols-[3fr_2fr] items-stretch gap-3">
      <Box
        title="Talk about it at home"
        icon={<House aria-hidden className="size-[1em]" strokeWidth={2.5} />}
      >
        <ul className="flex flex-col gap-1">
          {points.map((point) => (
            <li key={point.lead}>
              <b>{point.lead}</b> {point.text}
            </li>
          ))}
        </ul>
      </Box>
      <Box title="Comments or questions">
        {Array.from({ length: lines }, (_, line) => (
          <div key={line} className="h-7 border-b border-neutral-400" />
        ))}
      </Box>
    </div>
  )
}

/** Lines for the student, a parent or guardian, and the teacher to sign. */
export function Signatures({
  studentName,
  teacherName,
}: {
  studentName: string
  teacherName: string
}) {
  return (
    <section className="grid break-inside-avoid grid-cols-3 gap-6 rounded-xl border border-neutral-300 px-3.5 pt-1 pb-3">
      <SignatureLine label="Student" name={studentName} />
      <SignatureLine label="Parent or guardian" />
      <SignatureLine label="Teacher" name={teacherName} />
    </section>
  )
}

/** A line to sign, who signs it, and a line for the date. */
function SignatureLine({ label, name }: { label: string; name?: string }) {
  return (
    <div className="flex flex-col">
      <div className="h-8 border-b border-neutral-900" />
      <p className="mt-0.5 text-[9pt] text-neutral-700">
        <b className="text-neutral-900">{label}</b>
        {name && <> — {name}</>}
      </p>
      <div className="mt-1.5 flex items-end gap-1.5 text-[9pt] text-neutral-700">
        Date
        <div className="h-5 flex-1 border-b border-neutral-900" />
      </div>
    </div>
  )
}

/** The small print, with the app's name beside it. */
export function ReportFooter({ children }: { children: ReactNode }) {
  return (
    <footer className="flex items-center justify-between gap-6 border-t border-neutral-300 pt-1.5">
      <p className="text-[7.5pt] leading-tight text-neutral-600">{children}</p>
      <Wordmark className="h-7" />
    </footer>
  )
}

// ---------- The words ----------

/** "3 marks", "1 mark", "no marks". */
export function countOf(n: number, noun: string) {
  if (n === 0) return `no ${noun}s`
  return `${n} ${noun}${n === 1 ? '' : 's'}`
}

/**
 * The report's headline: how the marks went, in a few plain words. `when`
 * is "on Friday", "this week"… Counts the marks a teacher chose to record,
 * so it describes them rather than judging the student.
 */
export function marksHeadline(
  positive: number,
  negative: number,
  when: string,
) {
  const total = positive + negative
  if (total === 0) return `No marks ${when}`
  if (negative === 0) {
    return total === 1 ? `A positive mark ${when}` : `All positive ${when}`
  }
  if (positive === 0) return `Some things to work on ${when}`
  const share = positive / total
  if (share >= 0.7) return `Mostly positive ${when}`
  if (share > 0.3) return `Some ups and downs ${when}`
  return `More to work on ${when}`
}

/** The sentence under the headline: the share of marks that were positive. */
export function marksDetail(
  first: string,
  positive: number,
  negative: number,
  when: string,
) {
  const total = positive + negative
  if (total === 0) return `No marks were recorded for ${first} ${when}.`
  if (total === 1) {
    return positive === 1
      ? `${first} received 1 positive mark.`
      : `${first} received 1 needs-work mark.`
  }
  // A percent of a handful of marks sounds more certain than it is.
  const percent =
    total >= 5 ? ` (${Math.round((positive / total) * 100)}%)` : ''
  return `${positive} of ${first}’s ${total} marks ${positive === 1 ? 'was' : 'were'} positive${percent}.`
}

function howOften(n: number) {
  return n === 1 ? 'once' : `${n} times`
}

/** “A”, “A” and “B”, or “A”, “B” and 2 more. */
function titles(list: Array<string>) {
  const quoted = list.map((t) => `“${t}”`)
  if (quoted.length <= 2) return quoted.join(' and ')
  return `${quoted.slice(0, 2).join(', ')} and ${quoted.length - 2} more`
}

/**
 * What to do at home: praise the most common positive mark, work on the most
 * common needs-work one, and check in on work marked incomplete.
 */
export function talkingPoints({
  first,
  marks,
  when,
  span,
  assignments,
}: {
  first: string
  marks: Array<Mark>
  /** "on Friday", "this week". */
  when: string
  /** "day", "week", "month": what "the best part of" refers to. */
  span: string
  assignments?: Array<DayAssignment>
}) {
  const types = countByType(marks)
  const praise = types.find((t) => t.isPositive)
  const work = types.find((t) => !t.isPositive)
  const points: Array<{ lead: string; text: string }> = []
  if (praise) {
    points.push({
      lead: 'Celebrate',
      text: `“${praise.name}” (${howOften(praise.count)}). Ask ${first} about it.`,
    })
  }
  if (work) {
    points.push({
      lead: 'Work on',
      text: `“${work.name}” (${howOften(work.count)}). Ask what would help.`,
    })
  } else if (praise) {
    points.push({
      lead: 'Point out',
      text: `that there were no needs-work marks ${when}.`,
    })
  }
  const unfinished = (assignments ?? [])
    .filter((a) => a.status === 'incomplete')
    .map((a) => a.title)
  if (unfinished.length > 0) {
    points.push({
      lead: 'Check in',
      text: `on ${titles(unfinished)}: marked incomplete.`,
    })
  }
  if (points.length === 0) {
    points.push({
      lead: 'Ask',
      text: `about the best part of ${first}’s ${span}.`,
    })
  }
  return points
}

/** Marks earliest first. */
export function byTime(marks: Array<Mark>) {
  return [...marks].sort((a, b) => markTime(a).localeCompare(markTime(b)))
}

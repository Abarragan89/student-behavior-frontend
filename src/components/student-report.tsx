import { formatFullDate, formatTime, parseDate, timeZoneLabel } from '#/lib/day'
import { dayTally } from '#/lib/assignments'
import type { DayAssignment } from '#/lib/assignments'
import { localDate, markTime } from '#/lib/marks'
import type { Mark } from '#/lib/marks'
import { PERIOD_LABELS } from '#/lib/report-period'
import type { StudentDetail } from '#/lib/students'
import {
  Box,
  HomeAndComments,
  MarksByKind,
  ReportArticle,
  ReportFooter,
  ReportHeader,
  ReportStatusMark,
  Signatures,
  StatusChip,
  SummaryBox,
  byTime,
  markTiles,
  marksDetail,
  marksHeadline,
  talkingPoints,
} from '#/components/report-parts'
import type { Tile } from '#/components/report-parts'

/**
 * One day of a student's marks as a printed report for the family: how the
 * day went in a headline and a few numbers, what went well and what to work
 * on (each kind of mark with its times and the teacher's notes), the day's
 * assignments, ideas for home, and lines to sign. Just the day: the weekly
 * and monthly reports (period-report.tsx) show how days compare.
 *
 * It's on the page all the time but only shows on paper (`print:block`), so
 * the browser's own Print menu prints it too. Laid out for the paper, not the
 * screen (no sm: or md:), so a phone and a computer print the same page.
 * Always dark ink on white, in dark mode too. The page using it names the
 * saved PDF (usePrintTitle), since a page can print several reports at once.
 *
 * Families see "Needs work" where the app says "Negative".
 */
export function StudentReport({
  student,
  date,
  marks,
  assignments,
  teacherName,
  timeZone: zone,
  classroomName,
}: {
  student: StudentDetail
  date: string
  marks: Array<Mark>
  /**
   * The student's assignments for the day. Left out when there are none, or
   * they couldn't load: the box isn't printed then.
   */
  assignments?: Array<DayAssignment>
  teacherName: string
  timeZone: string
  /** The class a mark was given in, only when there's more than one. */
  classroomName?: (classroomId: string) => string | undefined
}) {
  const fullName = `${student.first_name} ${student.last_name}`.trim()
  const first = student.first_name || fullName
  const sorted = byTime(marks)
  const positive = marks.filter((m) => m.is_positive).length
  const negative = marks.length - positive
  const when = `on ${parseDate(date).toLocaleDateString(undefined, { weekday: 'long' })}`
  const work = assignments && assignments.length > 0 ? assignments : undefined
  const tally = work && dayTally(work)
  const tiles: Array<Tile> = markTiles(positive, negative)
  if (tally) {
    tiles.push({
      label: 'Assignments complete',
      value: `${tally.complete} of ${tally.total}`,
      symbol: <ReportStatusMark status="complete" />,
    })
  }
  const timeOf = (mark: Mark) => formatTime(markTime(mark), zone)

  return (
    <ReportArticle roomy>
      <ReportHeader
        label={PERIOD_LABELS.day}
        student={student}
        teacherName={teacherName}
        when={formatFullDate(date)}
      />

      <SummaryBox
        headline={marksHeadline(positive, negative, when)}
        detail={marksDetail(first, positive, negative, when)}
        tiles={tiles}
        positive={positive}
        negative={negative}
      />

      <MarksByKind
        marks={sorted}
        when={when}
        typesShown={8}
        notesShown={6}
        timeOf={
          classroomName
            ? (m) => `${timeOf(m)} (${classroomName(m.classroom_id)})`
            : timeOf
        }
        noteWhen={timeOf}
        classroomName={classroomName}
      />

      {work && tally && (
        <Box
          title="Assignments"
          aside={`${tally.complete} of ${tally.total} complete`}
        >
          <ul className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1.5">
            {work.map((a) => (
              <li key={a.id} className="contents">
                <StatusChip status={a.status} />
                <b className="min-w-0 break-words">{a.title}</b>
                <span className="text-right text-[9pt] text-neutral-600">
                  {a.category}
                  {classroomName && ` · ${classroomName(a.classroom_id)}`}
                </span>
              </li>
            ))}
          </ul>
        </Box>
      )}

      {/* Together: on a full page they go on to the next one as a whole,
        not the footer alone. */}
      <div className="break-inside-avoid space-y-4">
        <HomeAndComments
          lines={3}
          points={talkingPoints({
            first,
            marks,
            when,
            span: 'day',
            assignments: work,
          })}
        />
        <Signatures studentName={fullName} teacherName={teacherName} />
        <ReportFooter>
          Times are in {timeZoneLabel(date, zone)}. Marks are moments the
          teacher chose to record, not a full record of the day. Printed{' '}
          {formatFullDate(localDate())}.
        </ReportFooter>
      </div>
    </ReportArticle>
  )
}

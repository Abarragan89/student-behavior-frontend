import type { ClassroomTab } from '#/lib/auth'
import type { DayAssignment } from '#/lib/assignments'
import type { StudentDetail } from '#/lib/students'
import { usePrintTitle } from '#/hooks/usePrintTitle'
import { periodFileTitle } from '#/lib/report-period'
import type { ReportsToPrint } from '#/components/print-reports-dialog'
import { PeriodReport } from '#/components/period-report'
import { StudentReport } from '#/components/student-report'

/**
 * Several students' reports on paper (daily, weekly or monthly), each
 * starting a new page (.report-page in styles.css), in roster order. On the
 * page only while printing, like the reports themselves. Names the saved PDF
 * after the class.
 */
export function PrintedReports({
  reports,
  className,
  classrooms,
  teacherName,
}: {
  reports: ReportsToPrint
  className: string
  /** The teacher's classes, to name each student's. */
  classrooms: Array<Pick<ClassroomTab, 'id' | 'name'>>
  teacherName: string
}) {
  const { range, data } = reports
  // "Weekly report – Period 3 – 2026-12-07", with "reports" for several.
  usePrintTitle(
    periodFileTitle(range, className).replace(' report ', ' reports '),
  )

  const names = new Map(classrooms.map((c) => [c.id, c.name]))
  const byId = new Map(data.students.map((s) => [s.student_id, s]))
  const assignmentsOf = new Map<string, Array<DayAssignment>>()
  for (const a of reports.assignments) {
    const list = assignmentsOf.get(a.student_id)
    if (list) list.push(a)
    else assignmentsOf.set(a.student_id, [a])
  }

  return (
    <div className="hidden print:block">
      {reports.students.map((student) => {
        const report = byId.get(student.id)
        if (!report) return null
        const detail: StudentDetail = {
          id: student.id,
          first_name: student.first_name,
          last_name: student.last_name,
          classrooms: report.classroom_ids.flatMap((id) => {
            const name = names.get(id)
            return name ? [{ id, name }] : []
          }),
        }
        // Only label marks with their class when there's more than one.
        const classroomName =
          detail.classrooms.length > 1
            ? (id: string) => names.get(id)
            : undefined
        if (range.period !== 'day') {
          return (
            <div key={student.id} className="report-page">
              <PeriodReport
                range={{ ...range, period: range.period }}
                student={detail}
                marks={report.marks}
                days={report.days}
                assignments={assignmentsOf.get(student.id)}
                teacherName={teacherName}
                timeZone={data.timezone}
                classroomName={classroomName}
              />
            </div>
          )
        }
        return (
          <div key={student.id} className="report-page">
            <StudentReport
              student={detail}
              date={range.to}
              marks={report.marks}
              assignments={assignmentsOf.get(student.id)}
              teacherName={teacherName}
              timeZone={data.timezone}
              classroomName={classroomName}
            />
          </div>
        )
      })}
    </div>
  )
}

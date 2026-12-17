import { queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { ApiError, apiErrorFrom, apiFetch, apiGet, apiPatch } from './api'
import { meQueryOptions } from './auth'
import type { Me } from './auth'
import { timeZone } from './marks'
import type { Mark } from './marks'
import type { PeriodRange } from './report-period'

// One student, for their own page. Names are stored encrypted by the
// backend; they're only plain text in its responses.

export type StudentDetail = {
  id: string
  first_name: string
  last_name: string // can be ""
  /** The teacher's classes the student is in, oldest first. */
  classrooms: Array<{ id: string; name: string }>
}

export type StudentName = { first_name: string; last_name: string }

// 4xx (gone, not theirs) won't change on a retry.
const retryServerErrors = (failureCount: number, error: Error) =>
  !(error instanceof ApiError && error.status < 500) && failureCount < 2

export function studentQueryOptions(studentId: string) {
  return queryOptions({
    queryKey: ['student', studentId],
    queryFn: () =>
      apiGet<StudentDetail>(`/students/${encodeURIComponent(studentId)}`),
    retry: retryServerErrors,
  })
}

/**
 * The student as far as the dashboard already knows them (if they're in the
 * open class), so their page can show a name before it has loaded.
 */
export function studentFromMe(
  me: Me | null | undefined,
  studentId: string,
): StudentDetail | undefined {
  const classroom = me?.classroom
  const student = classroom?.students.find((s) => s.id === studentId)
  if (!classroom || !student) return undefined
  return {
    ...student,
    classrooms: [{ id: classroom.id, name: classroom.name }],
  }
}

/**
 * Every mark the student got on one local date, in any of the teacher's
 * classes. The backend works out the day (midnight to midnight) in the
 * teacher's time zone.
 */
export function studentMarksQueryOptions(studentId: string, date: string) {
  return queryOptions({
    queryKey: ['student-marks', studentId, date],
    queryFn: () => {
      const params = new URLSearchParams({
        from: date,
        to: date,
        tz: timeZone(),
      })
      return apiGet<Array<Mark>>(
        `/students/${encodeURIComponent(studentId)}/marks?${params}`,
      )
    },
    // Moving to another day keeps the old day on screen (faded) until the
    // new one arrives, instead of flashing empty. Same student only: never
    // show one student's marks on another's page.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === studentId ? previous : undefined,
    retry: retryServerErrors,
  })
}

/**
 * A student's marks over several days (a weekly or monthly report), from
 * all of the teacher's classes, earliest first. Shares the day list's key
 * prefix, so deleting a mark or changing its note updates these too.
 */
export function studentMarksRangeQueryOptions(
  studentId: string,
  from: string,
  to: string,
) {
  return queryOptions({
    queryKey: ['student-marks', studentId, from, to],
    queryFn: () => {
      const params = new URLSearchParams({ from, to, tz: timeZone() })
      return apiGet<Array<Mark>>(
        `/students/${encodeURIComponent(studentId)}/marks?${params}`,
      )
    },
    // A mark given a moment ago belongs on the paper.
    staleTime: 0,
    retry: retryServerErrors,
  })
}

/** A student's + and − counts for each day of a range. */
export type DailyCounts = {
  timezone: string
  from: string
  to: string
  // One per day from `from` to `to`, oldest first; days without marks are 0.
  days: Array<{ date: string; positive: number; negative: number }>
}

/**
 * The student's counts per local date, in all of the teacher's classes, for
 * the printed report's recent-days chart. Not saved on the device (see
 * SAVED_QUERIES in src/lib/persist.ts).
 */
export function studentDailyQueryOptions(
  studentId: string,
  from: string,
  to: string,
) {
  return queryOptions({
    queryKey: ['student-daily', studentId, from, to],
    queryFn: () => {
      const params = new URLSearchParams({ from, to, tz: timeZone() })
      return apiGet<DailyCounts>(
        `/students/${encodeURIComponent(studentId)}/marks/daily?${params}`,
      )
    },
    retry: retryServerErrors,
  })
}

/** How many school days the student page's chart shows. */
export const REPORT_DAYS = 10

/**
 * The printed behavior reports for everyone in a class, in one request (one
 * per student would run into the backend's rate limits for a class of 20+).
 * No names: those come from the roster.
 */
export type ClassReports = {
  timezone: string
  from: string
  to: string // the report's (last) day
  students: Array<{
    student_id: string
    /** The teacher's classes they're in, oldest first. */
    classroom_ids: Array<string>
    /**
     * The report's marks, earliest first, from any of the teacher's
     * classes: the day's, or the whole week's or month's.
     */
    marks: Array<Mark>
    /** One per day from `from` to `to`, oldest first. */
    days: DailyCounts['days']
  }>
}

/**
 * A class's reports: every mark of the day, week or month, and a count for
 * each of its days. Always refetched when asked for (staleTime
 * 0), so a mark given a moment ago is on the paper. Not saved on the device
 * (see SAVED_QUERIES).
 */
export function classReportsQueryOptions(
  classroomId: string,
  range: PeriodRange,
) {
  return queryOptions({
    queryKey: [
      'class-reports',
      classroomId,
      range.period,
      range.from,
      range.to,
    ],
    queryFn: () => {
      const params = new URLSearchParams({
        from: range.from,
        to: range.to,
        tz: timeZone(),
        // Every mark of the period, not just its last day's.
        marks_from: range.from,
      })
      return apiGet<ClassReports>(
        `/classrooms/${encodeURIComponent(classroomId)}/reports?${params}`,
      )
    },
    staleTime: 0,
    retry: retryServerErrors,
  })
}

/** Renames a student. The backend encrypts the new name before saving it. */
export function updateStudentName(studentId: string, name: StudentName) {
  return apiPatch<StudentDetail>(
    `/students/${encodeURIComponent(studentId)}`,
    name,
  )
}

/**
 * After a rename: puts the new name everywhere it's cached (this page, and
 * the class grid if the student is in the open class), with no refetch.
 */
export function cacheStudentName(
  queryClient: QueryClient,
  student: StudentDetail,
) {
  queryClient.setQueryData(studentQueryOptions(student.id).queryKey, student)
  queryClient.setQueryData(meQueryOptions.queryKey, (me) => {
    const classroom = me?.classroom
    if (!me || !classroom?.students.some((s) => s.id === student.id)) return me
    return {
      ...me,
      classroom: {
        ...classroom,
        students: classroom.students.map((s) =>
          s.id === student.id
            ? {
                ...s,
                first_name: student.first_name,
                last_name: student.last_name,
              }
            : s,
        ),
      },
    }
  })
}

/**
 * Takes a student out of one class. If it was their last class, the backend
 * deletes the student and all of their marks (student_deleted: true);
 * otherwise they stay in their other classes with every mark kept.
 */
export async function removeStudentFromClass(
  classroomId: string,
  studentId: string,
): Promise<{ student_deleted: boolean }> {
  const res = await apiFetch(
    `/classrooms/${encodeURIComponent(classroomId)}/students/${encodeURIComponent(studentId)}`,
    { method: 'DELETE' },
  )
  if (!res.ok) throw apiErrorFrom(res)
  return res.json() as Promise<{ student_deleted: boolean }>
}

/**
 * After removeStudentFromClass: off the class grid at once (if that's the
 * open class), and gone from every cache if the student was deleted.
 */
export function forgetRemovedStudent(
  queryClient: QueryClient,
  studentId: string,
  classroomId: string,
  deleted: boolean,
) {
  queryClient.setQueryData(meQueryOptions.queryKey, (me) => {
    const classroom = me?.classroom
    if (!me || classroom?.id !== classroomId) return me
    return {
      ...me,
      classroom: {
        ...classroom,
        students: classroom.students.filter((s) => s.id !== studentId),
      },
    }
  })
  void queryClient.invalidateQueries({ queryKey: meQueryOptions.queryKey })
  void queryClient.invalidateQueries({
    queryKey: ['mark-counts', classroomId],
  })
  // The server took them out of their group in this class. Groups show
  // members through the roster, so they're gone from it already.
  void queryClient.invalidateQueries({ queryKey: ['groups', classroomId] })
  // Their seat and keep-apart pairs too (the chart is read through the
  // roster as well).
  void queryClient.invalidateQueries({
    queryKey: ['seating-chart', classroomId],
  })

  if (deleted) {
    for (const key of ['student', 'student-marks', 'student-daily']) {
      queryClient.removeQueries({ queryKey: [key, studentId] })
    }
    return
  }
  queryClient.setQueryData(studentQueryOptions(studentId).queryKey, (s) =>
    s
      ? { ...s, classrooms: s.classrooms.filter((c) => c.id !== classroomId) }
      : s,
  )
}

/** After deleteMark: off the student's page at once, on whichever day. */
export function forgetDeletedMark(queryClient: QueryClient, mark: Mark) {
  const queryKey = ['student-marks', mark.student_id]
  // A fetch already on its way was asked before the delete and could bring
  // the mark back.
  void queryClient.cancelQueries({ queryKey })
  queryClient.setQueriesData<Array<Mark>>({ queryKey }, (marks) =>
    marks?.filter((m) => m.id !== mark.id),
  )
  refetchMarkTotals(queryClient, mark)
}

/**
 * After setMarkNote: the new note on the student's page at once, and on the
 * printed reports when they're next opened.
 */
export function cacheMarkNote(queryClient: QueryClient, mark: Mark) {
  const queryKey = ['student-marks', mark.student_id]
  // A fetch already on its way (the queue refetches once its marks are sent)
  // was asked before the note was saved, and would wipe it off the screen.
  void queryClient.cancelQueries({ queryKey })
  queryClient.setQueriesData<Array<Mark>>({ queryKey }, (marks) =>
    marks?.map((m) => (m.id === mark.id ? { ...m, note: mark.note } : m)),
  )
  void queryClient.invalidateQueries({ queryKey: ['class-reports'] })
}

/** After restoreMark: back on the student's page for its day. */
export function cacheRestoredMark(
  queryClient: QueryClient,
  mark: Mark,
  date: string,
) {
  const { queryKey } = studentMarksQueryOptions(mark.student_id, date)
  void queryClient.cancelQueries({ queryKey, exact: true })
  queryClient.setQueryData(queryKey, (marks) =>
    !marks || marks.some((m) => m.id === mark.id) ? marks : [...marks, mark],
  )
  refetchMarkTotals(queryClient, mark)
}

/**
 * Everything else that counted the mark: the class grid's + and −, the
 * printed report's recent days, and the student's day itself (to match the
 * server exactly).
 */
function refetchMarkTotals(queryClient: QueryClient, mark: Mark) {
  void queryClient.invalidateQueries({
    queryKey: ['mark-counts', mark.classroom_id],
  })
  void queryClient.invalidateQueries({
    queryKey: ['student-daily', mark.student_id],
  })
  void queryClient.invalidateQueries({
    queryKey: ['student-marks', mark.student_id],
  })
}

import { queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { ApiError, apiDelete, apiGet, apiPost, apiPut } from './api'
import { byName } from './assignment-categories'
import { addDays, parseDate } from './day'
import { SHARED_STALE_MS } from './freshness'
import { localDate, timeZone } from './marks'

// Assignments in a class ("Worksheet p. 42") and, for each student, how they
// did: complete, half credit, incomplete, or not marked yet. For co-teachers
// they're part of Classes, like groups: View to see them, Edit to change
// them.
//
// Every change needs a connection. None of this is saved on the device
// (it isn't in persist.ts): titles may name students.

/** Best first: the order of the buttons, counts and bar. */
export const STATUSES = ['complete', 'half_credit', 'incomplete'] as const

export type AssignmentStatus = (typeof STATUSES)[number]

export const STATUS_LABELS: Record<AssignmentStatus, string> = {
  complete: 'Complete',
  half_credit: 'Half credit',
  incomplete: 'Incomplete',
}

/**
 * Each status's fill, from the theme: the green and red of positive and
 * negative marks, with amber between them for half credit.
 */
export const STATUS_FILL: Record<AssignmentStatus, string> = {
  complete: 'bg-chart-5',
  half_credit: 'bg-chart-3',
  incomplete: 'bg-destructive',
}

/** A row's light tint for its status, in the same colors. */
export const STATUS_TINT: Record<AssignmentStatus, string> = {
  complete: 'bg-chart-5/15',
  half_credit: 'bg-chart-3/20',
  incomplete: 'bg-destructive/10',
}

/** Student ids by status. A student in none of the lists isn't marked yet. */
type StatusLists = Record<AssignmentStatus, Array<string>>

export type Assignment = StatusLists & {
  id: string
  title: string
  /**
   * Its category (see assignment-categories.ts) and that category's name.
   * It may be one the teacher has since deleted.
   */
  category_id: string
  category: string
  /** The day it's due ("2026-12-18"), or null. */
  due_on: string | null
  created_at: string
}

/** The backend's limit for a title, in characters. */
export const MAX_TITLE_LENGTH = 100

// ---------- Reading ----------

/** A class's assignments, newest first, with every student's status. */
export function assignmentsQueryOptions(classroomId: string) {
  return queryOptions({
    queryKey: ['assignments', classroomId],
    queryFn: async () =>
      (
        await apiGet<{ assignments: Array<Assignment> }>(
          `/classrooms/${encodeURIComponent(classroomId)}/assignments`,
        )
      ).assignments,
    // Marked on other devices too (a co-teacher, the teacher's laptop).
    staleTime: SHARED_STALE_MS,
  })
}

/** A student's status on an assignment, or null if not marked yet. */
export function statusOf(
  assignment: StatusLists,
  studentId: string,
): AssignmentStatus | null {
  return STATUSES.find((s) => assignment[s].includes(studentId)) ?? null
}

/** How many students are in each state, and on the roster. */
export type Tally = Record<AssignmentStatus, number> & {
  notMarked: number
  total: number
}

/**
 * How many students on the roster are in each state. Only the roster
 * counts, so a student who left the class meanwhile isn't counted.
 */
export function tally(
  assignment: StatusLists,
  roster: Array<{ id: string }>,
): Tally {
  const out: Tally = {
    complete: 0,
    half_credit: 0,
    incomplete: 0,
    notMarked: 0,
    total: roster.length,
  }
  for (const s of roster) {
    const status = statusOf(assignment, s.id)
    if (status) out[status]++
    else out.notMarked++
  }
  return out
}

/**
 * A student's grade, as a whole percent: complete counts fully, half credit
 * half, incomplete not at all. Assignments not marked yet are left out, so
 * the grade doesn't drop before they're graded. null if none are graded.
 */
export function gradePercent(t: Tally): number | null {
  const graded = t.complete + t.half_credit + t.incomplete
  if (graded === 0) return null
  return Math.round(((t.complete + t.half_credit / 2) / graded) * 100)
}

/** "18 of 25 complete · 2 half credit · 3 incomplete". */
export function tallyText(t: Tally) {
  const parts = [`${t.complete} of ${t.total} complete`]
  if (t.half_credit > 0) parts.push(`${t.half_credit} half credit`)
  if (t.incomplete > 0) parts.push(`${t.incomplete} incomplete`)
  return parts.join(' · ')
}

/** One student's assignments: how many are in each state. */
export function dayTally(
  assignments: Array<{ status: AssignmentStatus | null }>,
): Tally {
  const out: Tally = {
    complete: 0,
    half_credit: 0,
    incomplete: 0,
    notMarked: 0,
    total: assignments.length,
  }
  for (const a of assignments) {
    if (a.status) out[a.status]++
    else out.notMarked++
  }
  return out
}

/**
 * "Due Fri, Dec 18", with the year only when it isn't this year. Due dates
 * are days, read on the device's own calendar.
 */
export function formatDue(due: string) {
  const d = parseDate(due)
  return `Due ${d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  })}`
}

/** How many assignments the Classes page lists; all of them are on /assignments. */
export const PREVIEW_COUNT = 5

/**
 * An assignment's day: when it's due, or the day it was added (on this
 * device's calendar) when it has no due date. Date ranges and a day's
 * report go by it.
 */
export function assignmentDay(
  assignment: Pick<Assignment, 'due_on' | 'created_at'>,
) {
  return assignment.due_on ?? localDate(new Date(assignment.created_at))
}

/**
 * A short label for a row: "Due today", "Due tomorrow", "Due Fri, Dec 18";
 * or, with no due date, when it was added: "Added today", "Added Dec 9".
 * The year shows only when it isn't this year.
 */
export function whenLabel(
  assignment: Pick<Assignment, 'due_on' | 'created_at'>,
  today: string,
) {
  const due = assignment.due_on
  const prefix = due ? 'Due' : 'Added'
  const day = assignmentDay(assignment)
  if (day === today) return `${prefix} today`
  if (day === addDays(today, 1)) return `${prefix} tomorrow`
  if (day === addDays(today, -1)) return `${prefix} yesterday`
  const d = parseDate(day)
  return `${prefix} ${d.toLocaleDateString(undefined, {
    // The weekday matters for when it's due, not for when it was added.
    weekday: due ? 'short' : undefined,
    month: 'short',
    day: 'numeric',
    year:
      d.getFullYear() === parseDate(today).getFullYear()
        ? undefined
        : 'numeric',
  })}`
}

// ---------- One student, for their page and printed reports ----------

/**
 * One student's status on one of their assignments. An assignment's day is
 * its due date, or the day it was added when it has none.
 */
export type DayAssignment = {
  student_id: string
  id: string
  classroom_id: string
  title: string
  category_id: string
  category: string
  due_on: string | null
  created_at: string
  status: AssignmentStatus | null
  /** Its class is archived: the status can't be changed. */
  archived: boolean
}

// 4xx (gone, not theirs) won't change on a retry.
const retryServerErrors = (failureCount: number, error: Error) =>
  !(error instanceof ApiError && error.status < 500) && failureCount < 2

/**
 * Only the day's, from a student's list: what their printed report lists.
 * Keeps the list's order (by class, oldest first).
 */
export function onDay(assignments: Array<DayAssignment>, date: string) {
  return assignments.filter((a) => assignmentDay(a) === date)
}

/** Only those whose day is from `from` to `to`: a weekly or monthly report's. */
export function inRange(
  assignments: Array<DayAssignment>,
  from: string,
  to: string,
) {
  return assignments.filter((a) => {
    const day = assignmentDay(a)
    return day >= from && day <= to
  })
}

/** One category's assignments, counted up for a report: a grade, its parts. */
export type CategoryGrade = {
  categoryId: string
  name: string
  tally: Tally
  /** gradePercent of the tally: null when none are graded yet. */
  percent: number | null
}

/**
 * A student's assignments counted by category, by name (the order
 * categories show in everywhere), leaving out categories with none.
 */
export function gradesByCategory(
  assignments: Array<DayAssignment>,
): Array<CategoryGrade> {
  const groups = new Map<string, Array<DayAssignment>>()
  for (const a of assignments) {
    const these = groups.get(a.category_id)
    if (these) these.push(a)
    else groups.set(a.category_id, [a])
  }
  return [...groups.entries()]
    .map(([categoryId, these]) => {
      const t = dayTally(these)
      return {
        categoryId,
        name: these[0].category,
        tally: t,
        percent: gradePercent(t),
      }
    })
    .sort(byName)
}

/**
 * Every one of a student's assignments, from each of the teacher's classes
 * they're in: by class, oldest first. Their page filters these by category and
 * dates on the device, so the grade changes the moment a filter does.
 */
export function studentAssignmentsQueryOptions(studentId: string) {
  return queryOptions({
    queryKey: ['student-assignments', studentId],
    queryFn: async () =>
      (
        await apiGet<{ assignments: Array<DayAssignment> }>(
          `/students/${encodeURIComponent(studentId)}/assignments`,
        )
      ).assignments,
    // Marked on other devices too, like the class's list.
    staleTime: SHARED_STALE_MS,
    retry: retryServerErrors,
  })
}

/**
 * Everyone in a class's assignments for their printed reports: the day's,
 * or the week's or month's (each assignment's day is in it). Always read
 * afresh when asked for, like the reports themselves.
 */
export function classReportAssignmentsQueryOptions(
  classroomId: string,
  range: { from: string; to: string },
) {
  return queryOptions({
    queryKey: ['class-report-assignments', classroomId, range.from, range.to],
    queryFn: async () => {
      const params = new URLSearchParams({
        from: range.from,
        to: range.to,
        tz: timeZone(),
      })
      return (
        await apiGet<{ assignments: Array<DayAssignment> }>(
          `/classrooms/${encodeURIComponent(classroomId)}/reports/assignments?${params}`,
        )
      ).assignments
    },
    staleTime: 0,
    retry: retryServerErrors,
  })
}

/**
 * After an assignment or a status changes: student pages not on screen
 * read their assignments afresh when next opened, instead of showing the
 * old statuses first.
 */
export function forgetDayAssignments(queryClient: QueryClient) {
  queryClient.removeQueries({
    queryKey: ['student-assignments'],
    type: 'inactive',
  })
}

// ---------- Changing ----------

/** What the teacher types for an assignment. */
export type AssignmentDetails = {
  title: string
  category_id: string
  due_on: string | null
}

function path(classroomId: string, assignmentId?: string) {
  const base = `/classrooms/${encodeURIComponent(classroomId)}/assignments`
  return assignmentId ? `${base}/${encodeURIComponent(assignmentId)}` : base
}

export function createAssignment(
  classroomId: string,
  details: AssignmentDetails,
) {
  return apiPost<Assignment>(path(classroomId), details)
}

/** Replaces the title, category and due date. Who's marked stays. */
export function updateAssignment(
  classroomId: string,
  assignmentId: string,
  details: AssignmentDetails,
) {
  return apiPut<Assignment>(path(classroomId, assignmentId), details)
}

/** Deletes the assignment and every student's status on it. */
export function deleteAssignment(classroomId: string, assignmentId: string) {
  return apiDelete(path(classroomId, assignmentId))
}

/**
 * One student marked down; 'unmarked' takes their status away. expected is
 * what the screen showed for them: if someone else has changed the student
 * since (a co-teacher grading at the same time), the server skips this
 * change instead of saving over theirs.
 */
export type StatusChange = {
  student_id: string
  status: AssignmentStatus | 'unmarked'
  expected?: AssignmentStatus | 'unmarked'
}

/** A change the server skipped, with the student's status now. */
export type SkippedChange = {
  student_id: string
  status: AssignmentStatus | null
}

/**
 * Marks students down. Students not named keep their status. space is the
 * space the tap was made in, so a switch while it waits can't re-aim it.
 * Resolves to the changes skipped because the student had changed since.
 */
export function setStatuses(
  classroomId: string,
  assignmentId: string,
  changes: Array<StatusChange>,
  space: string | null,
) {
  return apiPut<{ skipped: Array<SkippedChange> }>(
    `${path(classroomId, assignmentId)}/statuses`,
    { statuses: changes },
    { space },
  )
}

/** What to tell the teacher when saving a status fails. */
export function statusErrorMessage(error: unknown) {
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

/** Every status change shares this key (see useSetStatuses). */
export const STATUS_MUTATION_KEY = ['assignment-statuses'] as const

/** An assignment with changes applied, as the server will have it. */
export function withStatuses(
  assignment: Assignment,
  changes: Array<StatusChange>,
): Assignment {
  const touched = new Set(changes.map((c) => c.student_id))
  const out = { ...assignment }
  for (const status of STATUSES) {
    out[status] = [
      ...assignment[status].filter((id) => !touched.has(id)),
      ...changes.filter((c) => c.status === status).map((c) => c.student_id),
    ]
  }
  return out
}

/**
 * Puts an assignment a create or an edit answered with in the class's list,
 * so the page shows it at once. A new one goes first (newest first).
 */
export function cacheAssignment(
  queryClient: QueryClient,
  classroomId: string,
  assignment: Assignment,
) {
  forgetDayAssignments(queryClient)
  queryClient.setQueryData<Array<Assignment>>(
    assignmentsQueryOptions(classroomId).queryKey,
    (list) => {
      if (!list) return [assignment]
      return list.some((a) => a.id === assignment.id)
        ? list.map((a) => (a.id === assignment.id ? assignment : a))
        : [assignment, ...list]
    },
  )
}

/** Takes a deleted assignment out of the class's list. */
export function forgetAssignment(
  queryClient: QueryClient,
  classroomId: string,
  assignmentId: string,
) {
  forgetDayAssignments(queryClient)
  queryClient.setQueryData<Array<Assignment>>(
    assignmentsQueryOptions(classroomId).queryKey,
    (list) => list?.filter((a) => a.id !== assignmentId),
  )
}

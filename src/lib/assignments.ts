import { queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { ApiError, apiDelete, apiGet, apiPost, apiPut } from './api'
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

/** "18 of 25 complete · 2 half credit · 3 incomplete". */
export function tallyText(t: Tally) {
  const parts = [`${t.complete} of ${t.total} complete`]
  if (t.half_credit > 0) parts.push(`${t.half_credit} half credit`)
  if (t.incomplete > 0) parts.push(`${t.incomplete} incomplete`)
  return parts.join(' · ')
}

/** One student's day: how many of their assignments are in each state. */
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
 * A short label for a row on the Classes page: "Due today", "Due tomorrow",
 * "Due Fri, Dec 18"; or, with no due date, when it was added: "Added
 * today", "Added Dec 9". The year shows only when it isn't this year.
 */
export function whenLabel(
  assignment: Pick<Assignment, 'due_on' | 'created_at'>,
  today: string,
) {
  const due = assignment.due_on
  const prefix = due ? 'Due' : 'Added'
  const day = due ?? localDate(new Date(assignment.created_at))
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

// ---------- One day, for the student page and printed reports ----------

/**
 * One student's status on one assignment of a day. An assignment's day is
 * its due date, or the day it was added when it has none.
 */
export type DayAssignment = {
  student_id: string
  id: string
  classroom_id: string
  title: string
  due_on: string | null
  created_at: string
  status: AssignmentStatus | null
}

// 4xx (gone, not theirs) won't change on a retry.
const retryServerErrors = (failureCount: number, error: Error) =>
  !(error instanceof ApiError && error.status < 500) && failureCount < 2

async function getDay(url: string, date: string) {
  // The teacher's time zone says what day one without a due date was added.
  const params = new URLSearchParams({ date, tz: timeZone() })
  return (
    await apiGet<{ assignments: Array<DayAssignment> }>(`${url}?${params}`)
  ).assignments
}

/**
 * A student's assignments for one day, from each of the teacher's classes
 * they're in: by class, oldest first.
 */
export function studentAssignmentsQueryOptions(
  studentId: string,
  date: string,
) {
  return queryOptions({
    queryKey: ['student-assignments', studentId, date],
    queryFn: () =>
      getDay(`/students/${encodeURIComponent(studentId)}/assignments`, date),
    // Moving to another day keeps the old one on screen (faded) until the
    // new one arrives, like the day's marks. Same student only.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === studentId ? previous : undefined,
    retry: retryServerErrors,
  })
}

/**
 * The day's assignments of everyone in a class, for its printed reports.
 * Always read afresh when asked for, like the reports themselves.
 */
export function classReportAssignmentsQueryOptions(
  classroomId: string,
  date: string,
) {
  return queryOptions({
    queryKey: ['class-report-assignments', classroomId, date],
    queryFn: () =>
      getDay(
        `/classrooms/${encodeURIComponent(classroomId)}/reports/assignments`,
        date,
      ),
    staleTime: 0,
    retry: retryServerErrors,
  })
}

/**
 * After an assignment or a status changes: student pages not on screen
 * read their day afresh when next opened, instead of showing the old
 * statuses first.
 */
export function forgetDayAssignments(queryClient: QueryClient) {
  queryClient.removeQueries({
    queryKey: ['student-assignments'],
    type: 'inactive',
  })
}

// ---------- Changing ----------

/** What the teacher types for an assignment. */
export type AssignmentDetails = { title: string; due_on: string | null }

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

/** Replaces the title and due date. Who's marked stays. */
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

import { ApiError, apiPut } from './api'
import type { Me } from './auth'

// Teachers confirm that their school allows them to use TeachForFree before
// any student is added to a class of their own. A school's class is covered
// by the school. The server refuses until then, on every way to add students
// (backend: internal/classroom, checkMayAddStudents).

/** What the server's 403 says when the teacher hasn't confirmed. */
const REASON = 'school_permission'

/** Records the signed-in teacher's answer: always yours, never an owner's. */
export function confirmSchoolPermission() {
  return apiPut<void>('/users/me/school-permission', undefined, { space: null })
}

export function isSchoolPermissionError(error: unknown) {
  return (
    error instanceof ApiError && error.status === 403 && error.reason === REASON
  )
}

/**
 * Whether the open class needs the teacher's answer before students are
 * added. False when it isn't known (a copy saved before this existed): the
 * server still decides.
 */
export function needsSchoolPermission(me: Me) {
  return me.school_permission?.confirmed === false && !me.classroom?.school_id
}

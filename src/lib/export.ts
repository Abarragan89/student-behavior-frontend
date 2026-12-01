import { ApiError, apiFetch, apiErrorFrom } from './api'
import { localDate } from './marks'

// Copies of what's stored, as a ZIP of CSV files the backend makes
// (internal/export): one student's record, and everything a teacher has.

// Bigger than other answers, and everything in it is decrypted first.
const EXPORT_TIMEOUT_MS = 90_000

function timeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

async function download(path: string, filename: string, space?: null) {
  const res = await apiFetch(
    `${path}?tz=${encodeURIComponent(timeZone())}`,
    {},
    space === null
      ? { timeoutMs: EXPORT_TIMEOUT_MS, space }
      : { timeoutMs: EXPORT_TIMEOUT_MS },
  )
  if (!res.ok) throw apiErrorFrom(res)
  const url = URL.createObjectURL(await res.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  // Long enough for a phone to have opened it; then out of memory.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Everything in your own account. */
export function downloadMyData() {
  return download('/users/me/export', `TeachForFree ${localDate()}.zip`, null)
}

/** One student's record, in the space on screen. */
export function downloadStudent(studentId: string, name: string) {
  const safe = name.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').trim() || 'Student'
  return download(
    `/students/${encodeURIComponent(studentId)}/export`,
    `${safe} ${localDate()}.zip`,
  )
}

export function downloadErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 429) {
      return 'Too many downloads for now. Try again in an hour.'
    }
    if (error.status === 401) {
      return 'Your session has ended. Sign in again to download.'
    }
    return 'Something went wrong making the copy. Please try again.'
  }
  return 'Couldn’t reach the server. Check your connection and try again.'
}

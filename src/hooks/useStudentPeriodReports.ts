import { useQuery } from '@tanstack/react-query'
import { markTime } from '#/lib/marks'
import type { Mark } from '#/lib/marks'
import { countDays, dayIn, periodRange } from '#/lib/report-period'
import type { PeriodRange } from '#/lib/report-period'
import { studentMarksRangeQueryOptions } from '#/lib/students'

/** A week's or month's marks, ready for PeriodReport. */
export type PeriodMarks = {
  range: PeriodRange
  /** Every mark of the period, earliest first. */
  marks: Array<Mark>
  /** One count per day of the period. */
  days: ReturnType<typeof countDays>
}

/**
 * The week and the month `date` is in, for the student page's weekly and
 * monthly reports. One request covers both (a week can start in the month
 * before), and each is cut from it on the device, in the teacher's time
 * zone. Nothing is asked for until `enabled` (the print menu was opened).
 */
export function useStudentPeriodReports(
  studentId: string,
  date: string,
  today: string,
  zone: string,
  enabled: boolean,
) {
  const week = periodRange('week', date, today)
  const month = periodRange('month', date, today)
  const from = week.from < month.from ? week.from : month.from
  const to = week.to > month.to ? week.to : month.to
  const marks = useQuery({
    ...studentMarksRangeQueryOptions(studentId, from, to),
    enabled,
  })

  const pick = (range: PeriodRange): PeriodMarks | undefined => {
    if (!marks.data) return undefined
    const list = marks.data
      .filter((m) => {
        const day = dayIn(markTime(m), zone)
        return day >= range.from && day <= range.to
      })
      .sort((a, b) => markTime(a).localeCompare(markTime(b)))
    return {
      range,
      marks: list,
      days: countDays(list, range.from, range.to, zone),
    }
  }

  // Not while refetching: what's cached may be missing a mark just given.
  const status: 'ready' | 'loading' | 'failed' | 'offline' =
    marks.isError && !marks.isFetching
      ? 'failed'
      : marks.fetchStatus === 'paused'
        ? 'offline'
        : marks.data !== undefined && !marks.isFetching
          ? 'ready'
          : 'loading'

  return {
    week,
    month,
    weekMarks: pick(week),
    monthMarks: pick(month),
    status,
    refetch: () => void marks.refetch(),
  }
}

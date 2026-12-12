import { addDays, isWeekend, parseDate } from './day'
import { localDate } from './marks'

// Printed reports come as a day, a week or a month. A week is a school week:
// Monday to Friday, with the weekend after it counted too (marks given at a
// Saturday event belong to that week). A month is a calendar month. One
// still going on is reported up to today.

export type ReportPeriod = 'day' | 'week' | 'month'

export const PERIODS: ReadonlyArray<ReportPeriod> = ['day', 'week', 'month']

/** "Daily report", as the menus and the printed page's header say it. */
export const PERIOD_LABELS: Record<ReportPeriod, string> = {
  day: 'Daily report',
  week: 'Weekly report',
  month: 'Monthly report',
}

/** "this day", "this week", "this month": for the report's sentences. */
export const PERIOD_WORDS: Record<ReportPeriod, string> = {
  day: 'this day',
  week: 'this week',
  month: 'this month',
}

export type PeriodRange = {
  period: ReportPeriod
  /** The first day reported. */
  from: string
  /** The last day reported: the period's end, or today if it's still going. */
  to: string
  /** The period's own last day (Sunday, or the month's last). */
  end: string
}

/** The day, week or month `date` is in, up to `today`. */
export function periodRange(
  period: ReportPeriod,
  date: string,
  today: string,
): PeriodRange {
  let from = date
  let end = date
  if (period === 'week') {
    // getDay(): Sunday is 0, so Sunday goes back 6 days to its Monday.
    from = addDays(date, -((parseDate(date).getDay() + 6) % 7))
    end = addDays(from, 6)
  } else if (period === 'month') {
    const d = parseDate(date)
    from = localDate(new Date(d.getFullYear(), d.getMonth(), 1))
    end = localDate(new Date(d.getFullYear(), d.getMonth() + 1, 0))
  }
  const to = end > today ? (today >= from ? today : from) : end
  return { period, from, to, end }
}

/** True while the period isn't over yet: the report covers part of it. */
export function isPartial(range: PeriodRange) {
  return range.to < range.end
}

/**
 * The period in words, always with the year (it's for paper): "Friday,
 * December 11, 2026"; "Dec 7 – 11, 2026" (the school days); "December
 * 2026".
 */
export function formatPeriod(range: PeriodRange) {
  if (range.period === 'day') {
    return parseDate(range.from).toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
  }
  if (range.period === 'month') {
    return parseDate(range.from).toLocaleDateString(undefined, {
      month: 'long',
      year: 'numeric',
    })
  }
  // The weekend shows only when the report reaches into it.
  const friday = addDays(range.from, 4)
  const last = range.to > friday ? range.to : friday
  return formatDayRange(range.from, last)
}

/** "Dec 7 – 11, 2026", "Nov 30 – Dec 4, 2026". */
export function formatDayRange(from: string, to: string) {
  const format = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  return format.formatRange(parseDate(from), parseDate(to))
}

/** "Thu, Dec 10": how far a period still going on is reported. */
export function formatThrough(range: PeriodRange) {
  return parseDate(range.to).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

/**
 * What a menu says about each choice: the day, "Dec 7 – 11", "December".
 * Shorter than formatPeriod, for a button.
 */
export function periodHint(range: PeriodRange) {
  const d = parseDate(range.from)
  if (range.period === 'day') {
    return d.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    })
  }
  if (range.period === 'month') {
    return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  }
  const friday = addDays(range.from, 4)
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).formatRange(d, parseDate(range.to > friday ? range.to : friday))
}

/** The saved PDF's name: "Weekly report – Ava Chen – 2026-12-07". */
export function periodFileTitle(range: PeriodRange, who: string) {
  const when = range.period === 'month' ? range.from.slice(0, 7) : range.from
  const label =
    range.period === 'day' ? 'Behavior report' : PERIOD_LABELS[range.period]
  return `${label} – ${who} – ${when}`
}

/**
 * The Monday-to-Sunday weeks of a range, each with its days' counts added
 * up: the monthly report's week-by-week strip. Each week runs from its first
 * day in the range (`date`) to its last school day in it (`last`), or to a
 * weekend day if that had marks.
 */
export function weeklyTotals(
  days: Array<{ date: string; positive: number; negative: number }>,
) {
  // Named after its first day here, so a month that starts midweek doesn't
  // name a day of the month before.
  const weeks: Array<{
    date: string
    last: string
    positive: number
    negative: number
  }> = []
  let monday = ''
  for (const day of days) {
    const its = addDays(day.date, -((parseDate(day.date).getDay() + 6) % 7))
    if (its !== monday) {
      monday = its
      weeks.push({ date: day.date, last: day.date, positive: 0, negative: 0 })
    }
    const week = weeks[weeks.length - 1]
    week.positive += day.positive
    week.negative += day.negative
    if (!isWeekend(day.date) || day.positive + day.negative > 0) {
      week.last = day.date
    }
  }
  return weeks
}

/** A moment's day ("2026-12-11") on the clock of `zone`. */
export function dayIn(when: string, zone: string) {
  return new Date(when).toLocaleDateString('en-CA', { timeZone: zone })
}

/**
 * One count per day from `from` to `to`, from marks already in hand (their
 * days on the teacher's clock): what the daily endpoint would send.
 */
export function countDays(
  marks: Array<{
    occurred_at?: string | null
    created_at: string
    is_positive: boolean
  }>,
  from: string,
  to: string,
  zone: string,
) {
  const days: Array<{ date: string; positive: number; negative: number }> = []
  const byDate = new Map<string, (typeof days)[number]>()
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const day = { date: d, positive: 0, negative: 0 }
    days.push(day)
    byDate.set(d, day)
  }
  for (const m of marks) {
    const day = byDate.get(dayIn(m.occurred_at ?? m.created_at, zone))
    if (!day) continue
    if (m.is_positive) day.positive++
    else day.negative++
  }
  return days
}

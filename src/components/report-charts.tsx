import { cn } from '@/lib/utils'

// The printed reports' small charts (report-parts.tsx, student-report.tsx,
// period-report.tsx). Plain HTML boxes rather than scaled drawings, so a bar
// is as thick on Letter as on A4, from a phone or a computer. No hover:
// paper can't have any, so every number they show is printed beside them.
//
// Made to read in black and white as well as in color. Positive and
// needs-work always differ in more than color:
// - shape: ▲ positive, ▼ needs work
// - fill: solid green, or orange stripes (.report-stripes in styles.css)
// - and a word or a number beside each one.

/** ▲ or ▼, sized to the text beside it. */
export function MarkSymbol({
  positive,
  className,
}: {
  positive: boolean
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 10 10"
      aria-hidden
      className={cn('inline-block size-[0.85em] shrink-0', className)}
    >
      <polygon
        points={positive ? '5,0.5 9.8,9 0.2,9' : '0.2,1 9.8,1 5,9.5'}
        className={positive ? 'fill-report-positive' : 'fill-report-negative'}
      />
    </svg>
  )
}

/** The fill of a positive or a needs-work bar. */
function fill(positive: boolean) {
  return positive ? 'bg-report-positive' : 'report-stripes'
}

/**
 * One whole split in two: positive, then needs work, each as wide as its
 * share, with a sliver of paper between. No numbers on it: the page prints
 * them beside it. Nothing when there's nothing to split.
 */
export function SplitBar({
  positive,
  negative,
  thin = false,
  className,
}: {
  positive: number
  negative: number
  /** 4px instead of 8px, for a bar inside a small box. */
  thin?: boolean
  className?: string
}) {
  if (positive + negative === 0) return null
  return (
    <div
      aria-hidden
      className={cn('flex gap-[2px]', thin ? 'h-1' : 'h-2', className)}
    >
      {positive > 0 && (
        <div
          className={cn('rounded-full', fill(true))}
          style={{ flexGrow: positive, flexBasis: 0 }}
        />
      )}
      {negative > 0 && (
        <div
          className={cn('rounded-full', fill(false))}
          style={{ flexGrow: negative, flexBasis: 0 }}
        />
      )}
    </div>
  )
}

/**
 * A count as a bar on a scale shared with the rows beside it: square where
 * it starts, rounded where it ends.
 */
export function CountBar({
  count,
  max,
  positive,
}: {
  count: number
  max: number
  positive: boolean
}) {
  return (
    <div aria-hidden className="h-2">
      <div
        className={cn('h-full rounded-r-sm', fill(positive))}
        style={{ width: `${Math.max((count / Math.max(max, 1)) * 100, 4)}%` }}
      />
    </div>
  )
}

/**
 * A percent against 100: green filled over a pale green track. Only the
 * track when nothing's counted yet.
 */
export function Meter({ percent }: { percent: number | null }) {
  return (
    <div
      aria-hidden
      className="h-2 overflow-hidden rounded-full bg-report-positive/15"
    >
      {percent !== null && percent > 0 && (
        <div
          className="h-full rounded-full bg-report-positive"
          style={{ width: `${Math.max(percent, 3)}%` }}
        />
      )}
    </div>
  )
}

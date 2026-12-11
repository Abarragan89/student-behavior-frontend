import { cn } from '@/lib/utils'
import { STATUSES, STATUS_FILL } from '#/lib/assignments'
import type { Tally } from '#/lib/assignments'

/**
 * A thin bar for an assignment: green for complete, amber for half credit,
 * red for incomplete, gray for not marked yet. Decorative: the counts next
 * to it are the text.
 */
export function CompletionBar({
  tally,
  className,
}: {
  tally: Tally
  className?: string
}) {
  const share = (n: number) =>
    tally.total === 0 ? '0%' : `${(n / tally.total) * 100}%`
  return (
    <div
      aria-hidden
      className={cn(
        'flex h-2.5 w-full overflow-hidden rounded-full border border-border bg-muted',
        className,
      )}
    >
      {STATUSES.map((status) => (
        <div
          key={status}
          className={cn(
            STATUS_FILL[status],
            'transition-[width] motion-reduce:transition-none',
          )}
          style={{ width: share(tally[status]) }}
        />
      ))}
    </div>
  )
}

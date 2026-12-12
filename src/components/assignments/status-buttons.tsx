import { Check, Minus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { STATUSES, STATUS_FILL, STATUS_LABELS } from '#/lib/assignments'
import type { AssignmentStatus } from '#/lib/assignments'

// The pieces assignments are marked and labelled with, shared by the
// grading page and the student page.

/**
 * Lit: the status's own fill. The outline variant's dark-mode background
 * is overridden too, or the lit button would look unlit there.
 */
const LIT: Record<AssignmentStatus, string> = {
  complete:
    'bg-chart-5 text-black hover:bg-chart-5/80 hover:text-black dark:bg-chart-5 dark:hover:bg-chart-5/80',
  half_credit:
    'bg-chart-3 text-black hover:bg-chart-3/80 hover:text-black dark:bg-chart-3 dark:hover:bg-chart-3/80',
  incomplete:
    'bg-destructive text-destructive-foreground hover:bg-destructive/80 hover:text-destructive-foreground dark:bg-destructive dark:hover:bg-destructive/80',
}

/**
 * Complete (a check), Half credit (½) or Incomplete (an X). On phones only
 * the mark shows; the name is still read out.
 */
export function StatusButton({
  status,
  pressed,
  disabled,
  onClick,
}: {
  status: AssignmentStatus
  pressed: boolean
  disabled: boolean
  onClick: () => void
}) {
  return (
    <Button
      type="button"
      variant="outline"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'h-11 min-w-11 rounded-lg border-2 border-border bg-card px-3 font-bold [&_svg:not([class*=size-])]:size-5',
        pressed && LIT[status],
      )}
    >
      {status === 'complete' ? (
        <Check strokeWidth={3} aria-hidden />
      ) : status === 'incomplete' ? (
        <X strokeWidth={3} aria-hidden />
      ) : (
        <span
          aria-hidden
          className="flex size-5 items-center justify-center text-lg leading-none font-black"
        >
          ½
        </span>
      )}
      <span className="max-sm:sr-only">{STATUS_LABELS[status]}</span>
    </Button>
  )
}

/**
 * The three status buttons for one student on one assignment. Tapping the
 * lit one again takes the mark away (the caller decides what a tap does).
 */
export function StatusButtons({
  label,
  status,
  disabled,
  onToggle,
  className,
}: {
  /** Read out for the group: whose mark, on what. */
  label: string
  status: AssignmentStatus | null
  disabled: boolean
  onToggle: (status: AssignmentStatus) => void
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={`${label}: ${status ? STATUS_LABELS[status] : 'Not marked'}`}
      className={cn('flex shrink-0 gap-2', className)}
    >
      {STATUSES.map((s) => (
        <StatusButton
          key={s}
          status={s}
          pressed={status === s}
          disabled={disabled}
          onClick={() => onToggle(s)}
        />
      ))}
    </div>
  )
}

/** A small dot in a status's color (gray for not marked). */
export function StatusDot({
  status,
}: {
  status: AssignmentStatus | 'not_marked'
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'size-2.5 shrink-0 rounded-full border border-border',
        status === 'not_marked' ? 'bg-muted' : STATUS_FILL[status],
      )}
    />
  )
}

/** The mark on the status's button, lit: ✓, ½ or ✗, and a dash for none. */
export function StatusMark({ status }: { status: AssignmentStatus | null }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-border',
        status === 'complete' && 'bg-chart-5 text-black',
        status === 'half_credit' && 'bg-chart-3 text-black',
        status === 'incomplete' && 'bg-destructive text-destructive-foreground',
        status === null && 'bg-muted text-muted-foreground',
      )}
    >
      {status === 'complete' && <Check className="size-4" strokeWidth={3} />}
      {status === 'half_credit' && (
        <span className="text-base leading-none font-black">½</span>
      )}
      {status === 'incomplete' && <X className="size-4" strokeWidth={3} />}
      {status === null && <Minus className="size-4" />}
    </span>
  )
}

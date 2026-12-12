import { Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { CategoryOption } from '#/lib/assignment-categories'

/** Which assignments a list shows: every category ('all'), or one (its id). */
export type CategoryFilterValue = string

/**
 * The filter to use: the one picked, or 'all' when it's no longer among
 * the options (its category was deleted, or it's from another space).
 */
export function shownCategory(
  value: CategoryFilterValue,
  options: Array<CategoryOption>,
): CategoryFilterValue {
  return options.some((o) => o.id === value) ? value : 'all'
}

/** Keeps a list to one category ('all': every one). */
export function matchesCategory(
  categoryId: string,
  filter: CategoryFilterValue,
) {
  return filter === 'all' || categoryId === filter
}

/**
 * All · Classwork · Homework …: pill buttons, one lit at a time, like the
 * grading page's counts. Each shows how many there are. With onEdit, an
 * Edit button at the end opens the teacher's categories.
 */
export function CategoryFilter({
  value,
  onChange,
  options,
  onEdit,
  className,
}: {
  value: CategoryFilterValue
  onChange: (value: CategoryFilterValue) => void
  /** From categoryOptions: every category, with how many the list holds. */
  options: Array<CategoryOption>
  onEdit?: () => void
  className?: string
}) {
  const total = options.reduce((sum, o) => sum + o.count, 0)
  const shown = shownCategory(value, options)
  return (
    <div
      role="group"
      aria-label="Show"
      className={cn('flex flex-wrap items-center gap-2', className)}
    >
      {[{ id: 'all', name: 'All', count: total }, ...options].map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={shown === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            'flex h-10 max-w-full min-w-0 items-center gap-2 rounded-full border-2 border-border px-3 text-sm font-bold transition-colors outline-none focus-visible:ring-4 focus-visible:ring-ring motion-reduce:transition-none',
            shown === o.id
              ? 'bg-primary text-primary-foreground'
              : 'bg-background hover:bg-muted',
          )}
        >
          <span className="truncate">{o.name}</span>
          <span className="tabular-nums">{o.count}</span>
        </button>
      ))}
      {onEdit && (
        <Button
          type="button"
          variant="ghost"
          onClick={onEdit}
          className="h-10 rounded-full px-3 text-sm font-bold text-muted-foreground"
        >
          <Pencil className="size-4" />
          Edit categories
        </Button>
      )}
    </div>
  )
}

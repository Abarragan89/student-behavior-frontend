import { ChevronDown, Printer, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'
import { PERIOD_LABELS } from '#/lib/report-period'
import type { ReportPeriod } from '#/lib/report-period'

/** One report the menu offers, and whether it can print yet. */
export type PrintChoice = {
  period: ReportPeriod
  /** When it covers: "Fri, Dec 11", "Dec 7 – 11", "December 2026". */
  hint: string
  status: 'ready' | 'loading' | 'failed' | 'offline'
}

/**
 * The student page's Print report button: a small menu of a daily, weekly
 * or monthly report. The page starts loading the week and month when it
 * opens (onOpenChange), and each choice prints straight from its tap once
 * it's ready, since browsers can refuse a print that starts later.
 */
export function PrintReportMenu({
  open,
  onOpenChange,
  choices,
  onPrint,
  onRetry,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  choices: Array<PrintChoice>
  onPrint: (period: ReportPeriod) => void
  /** A choice that couldn't load, tapped again. */
  onRetry: (period: ReportPeriod) => void
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            className="h-10 rounded-lg border-2 border-border bg-card px-3 text-base font-bold"
          />
        }
      >
        <Printer className="size-5" />
        Print report
        <ChevronDown className="size-4" />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-64 gap-1 rounded-lg border-2 border-border p-2 shadow-md ring-0"
      >
        <PopoverTitle className="px-2 pt-1 pb-0.5 text-sm font-bold text-muted-foreground">
          Print a report for the family
        </PopoverTitle>
        {choices.map((choice) => (
          <Button
            key={choice.period}
            variant="ghost"
            disabled={
              choice.status === 'loading' || choice.status === 'offline'
            }
            onClick={() =>
              choice.status === 'failed'
                ? onRetry(choice.period)
                : onPrint(choice.period)
            }
            className="h-auto min-h-12 justify-between gap-3 rounded-lg px-2 py-1.5 text-left"
          >
            <span className="flex min-w-0 flex-col">
              <span className="font-bold">{PERIOD_LABELS[choice.period]}</span>
              <span
                className={cn(
                  'text-sm font-normal whitespace-normal',
                  choice.status === 'failed'
                    ? 'text-destructive'
                    : 'text-muted-foreground',
                )}
              >
                {choice.status === 'failed'
                  ? 'Couldn’t get it ready. Tap to try again.'
                  : choice.status === 'offline'
                    ? 'Connect to the internet to print this.'
                    : choice.hint}
              </span>
            </span>
            {choice.status === 'loading' ? (
              <Spinner
                aria-label="Getting it ready"
                className="size-4 shrink-0"
              />
            ) : choice.status === 'failed' ? (
              <RefreshCw aria-hidden className="size-4 shrink-0" />
            ) : (
              <Printer aria-hidden className="size-4 shrink-0" />
            )}
          </Button>
        ))}
      </PopoverContent>
    </Popover>
  )
}

import { useMemo } from 'react'
import {
  COLUMNS,
  makeTemplate,
  rowsUsed,
  seatCount,
} from '#/lib/seating-layout'
import type { ChartTable, TemplateKind } from '#/lib/seating-layout'
import { TableShape, area, fullFrame, screenRect } from './chart-grid'

const TEMPLATES: Array<{ kind: TemplateKind; label: string }> = [
  { kind: 'rows', label: 'Rows' },
  { kind: 'pods', label: 'Pods of 4' },
  { kind: 'u-shape', label: 'U-shape' },
  { kind: 'blank', label: 'Blank' },
]

/** A layout's name, as its card shows it. */
export function templateLabel(kind: TemplateKind) {
  return TEMPLATES.find((t) => t.kind === kind)?.label ?? 'This layout'
}

/**
 * How a new chart starts: rows of desks, pods of 4, a U of desks, or an
 * empty room. Each has seats enough for the class (as many as the grid
 * holds), shown small. It's only a starting point: picking one opens the
 * Room step, where every table can be moved, turned, copied or removed.
 */
export function TemplatePicker({
  studentCount,
  onPick,
}: {
  studentCount: number
  onPick: (tables: Array<ChartTable>, kind: TemplateKind) => void
}) {
  // Made once per class size, so the previews match what's placed. The
  // ids only have to differ from each other here; picking makes real ones.
  const previews = useMemo(() => {
    let n = 0
    const id = () => `preview-${++n}`
    return TEMPLATES.map((t) => ({
      ...t,
      tables: makeTemplate(t.kind, studentCount, id),
    }))
  }, [studentCount])

  return (
    <section aria-labelledby="template-heading" className="flex flex-col gap-3">
      <div>
        <h3 id="template-heading" className="text-base font-bold">
          Start with a layout
        </h3>
        <p className="text-sm font-medium text-muted-foreground">
          Pick the one closest to your room. Each has a seat for all{' '}
          {studentCount} {studentCount === 1 ? 'student' : 'students'} when the
          room has space. It’s only a starting point: next you can move, turn,
          add or remove tables.
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {previews.map(({ kind, label, tables }) => {
          const seats = seatCount(tables)
          return (
            <li key={kind} className="min-w-0">
              <button
                type="button"
                onClick={() => onPick(tables, kind)}
                className="flex size-full flex-col gap-2 rounded-xl border-2 border-border bg-card p-3 text-left shadow-md outline-none hover:bg-muted focus-visible:ring-4 focus-visible:ring-ring active:scale-95 motion-reduce:transition-none"
              >
                <MiniChart tables={tables} />
                <span className="text-base font-bold">{label}</span>
                <span className="text-xs font-medium text-muted-foreground">
                  {kind === 'blank'
                    ? 'Place every table yourself'
                    : `${seats} ${seats === 1 ? 'seat' : 'seats'}`}
                  {kind !== 'blank' && seats < studentCount && (
                    <span className="text-destructive">
                      {' '}
                      · {studentCount - seats} short
                    </span>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** A whole chart drawn small, front of the room at the top. */
function MiniChart({ tables }: { tables: Array<ChartTable> }) {
  const frame = fullFrame(Math.max(4, rowsUsed(tables)), false)
  return (
    <div aria-hidden className="flex flex-col gap-1">
      <div className="h-1.5 rounded-full bg-foreground/20" />
      <div
        className="grid w-full gap-px"
        style={{
          gridTemplateColumns: `repeat(${COLUMNS}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${frame.rows}, minmax(0, 1fr))`,
          // Cells a little wider than deep, like the chart's.
          aspectRatio: `${COLUMNS * 3} / ${frame.rows * 2}`,
        }}
      >
        {tables.map((table) => (
          <div
            key={table.id}
            style={area(screenRect(frame, table))}
            className="rounded-[2px] bg-foreground/15"
          >
            <TableShape table={table} mini />
          </div>
        ))}
      </div>
    </div>
  )
}

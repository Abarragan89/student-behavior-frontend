import type { CSSProperties, ReactNode, Ref } from 'react'
import { ArrowDownUp, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  COLUMNS,
  compactGrid,
  flipCell,
  footprint as footprintOf,
  seatCells,
  tableCells,
  teacherCell,
} from '#/lib/seating-layout'
import type { Cell, ChartTable } from '#/lib/seating-layout'

// Drawing a seating chart: a CSS grid whose columns share the width (so it
// never scrolls sideways), each table a tray behind its cells, and each
// seat a tile in its cell. Used by the tap view and the editor.

/**
 * Where the chart's cells go on screen: a grid of rows × cols, and the
 * screen cell for each chart cell (with empty rows and columns taken out,
 * in the tap view, and turned half round when flipped).
 */
export type Frame = {
  rows: number
  cols: number
  flipped: boolean
  toScreen: (cell: Cell) => Cell
}

/** The tap view: empty rows and columns taken out. */
export function compactFrame(
  tables: ReadonlyArray<ChartTable>,
  flipped: boolean,
): Frame {
  const grid = compactGrid(tables)
  return {
    rows: grid.rows,
    cols: grid.cols,
    flipped,
    toScreen: (cell) => {
      const c = grid.cell(cell)
      return flipped ? flipCell(c, grid.rows, grid.cols) : c
    },
  }
}

/** The editor: the whole 7-column grid, `rows` deep. */
export function fullFrame(rows: number, flipped: boolean): Frame {
  return {
    rows,
    cols: COLUMNS,
    flipped,
    toScreen: (cell) => (flipped ? flipCell(cell, rows, COLUMNS) : cell),
  }
}

/** The chart cell at a screen cell: toScreen backwards (editor frames). */
export function fromScreen(frame: Frame, cell: Cell): Cell {
  return frame.flipped ? flipCell(cell, frame.rows, frame.cols) : cell
}

/**
 * Where a table's top-left corner goes in the chart, for it to cover the
 * screen cells from `screen` across and down (editor frames). Flipped, the
 * screen's top-left is the chart's bottom-right.
 */
export function topLeftFor(
  frame: Frame,
  screen: Cell,
  size: { width: number; height: number },
): Cell {
  if (!frame.flipped) return screen
  return fromScreen(frame, {
    row: screen.row + size.height - 1,
    col: screen.col + size.width - 1,
  })
}

/** Whether a table at `topLeft` stays inside the editor's rows. */
export function inFrame(
  frame: Frame,
  topLeft: Cell,
  size: { width: number; height: number },
) {
  return (
    topLeft.row >= 0 &&
    topLeft.col >= 0 &&
    topLeft.row + size.height <= frame.rows &&
    topLeft.col + size.width <= frame.cols
  )
}

export type Rect = { row: number; col: number; width: number; height: number }

/** The screen rectangle a table covers. */
export function screenRect(frame: Frame, table: ChartTable): Rect {
  const cells = tableCells(table).map(frame.toScreen)
  const rows = cells.map((c) => c.row)
  const cols = cells.map((c) => c.col)
  const row = Math.min(...rows)
  const col = Math.min(...cols)
  return {
    row,
    col,
    width: Math.max(...cols) - col + 1,
    height: Math.max(...rows) - row + 1,
  }
}

/** Grid placement for a screen rectangle (or one cell). */
export function area({
  row,
  col,
  width = 1,
  height = 1,
}: Cell & { width?: number; height?: number }): CSSProperties {
  return {
    gridRow: `${row + 1} / span ${height}`,
    gridColumn: `${col + 1} / span ${width}`,
  }
}

/**
 * The grid itself. Columns share the width, up to a cap on wide screens;
 * 2px gaps on phones keep 7 seats at least 44px wide from 360px screens up.
 */
export function ChartGrid({
  frame,
  label,
  className,
  children,
  ref,
}: {
  frame: Frame
  label: string
  className?: string
  children: ReactNode
  ref?: Ref<HTMLDivElement>
}) {
  return (
    <div
      ref={ref}
      role="group"
      aria-label={label}
      className={cn(
        // Rows are a set height, so a seat fits a name, an initial and the
        // counts, whatever's in it.
        'mx-auto grid w-full gap-0.5 [--row:3.5rem] sm:gap-1.5 sm:[--row:4.25rem]',
        className,
      )}
      style={{
        gridTemplateColumns: `repeat(${frame.cols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${frame.rows}, var(--row))`,
        // About 7.5rem a column at most.
        maxWidth: `${frame.cols * 7.5}rem`,
      }}
    >
      {children}
    </div>
  )
}

/**
 * A table: one tray behind its cells, so its seats read as one table even
 * when it touches another. The kidney table is rounder.
 */
export function TableTray({
  table,
  rect,
  className,
}: {
  table: ChartTable
  rect: Rect
  className?: string
}) {
  return (
    <div
      aria-hidden
      style={area(rect)}
      className={cn(
        'pointer-events-none rounded-lg bg-foreground/10',
        table.kind === 'kidney' && 'rounded-3xl',
        className,
      )}
    />
  )
}

/** The kidney table's teacher spot: drawn, but nothing to tap. */
export function TeacherSpot({ cell }: { cell: Cell }) {
  return (
    <div
      style={area(cell)}
      className="pointer-events-none z-10 flex items-center justify-center p-0.5"
    >
      <span
        role="img"
        aria-label="Teacher’s spot"
        title="Teacher’s spot"
        className="flex size-6 items-center justify-center rounded-full border-2 border-dashed border-foreground/30 text-[0.625rem] font-bold text-muted-foreground sm:size-7 sm:text-xs"
      >
        T
      </span>
    </div>
  )
}

/** A seat no one sits in. */
export function EmptySeat({
  cell,
  className,
}: {
  cell: Cell
  className?: string
}) {
  return (
    <div style={area(cell)} className="z-10 p-0.5" aria-hidden>
      <div
        className={cn(
          'size-full rounded-md border-2 border-dashed border-foreground/25',
          className,
        )}
      />
    </div>
  )
}

/**
 * The chart's front edge: Flip on the left, Edit on the right (left out
 * where the chart can't be changed). At the top, or at the bottom when
 * flipped, as the room is.
 */
export function FrontOfRoom({
  flipped,
  onFlip,
  onEdit,
  editDisabled = false,
  className,
}: {
  flipped: boolean
  onFlip: () => void
  onEdit?: () => void
  editDisabled?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        'mx-auto grid h-9 w-full grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-lg bg-foreground/10 px-1',
        className,
      )}
    >
      <Button
        variant="link"
        onClick={onFlip}
        aria-pressed={flipped}
        title={
          flipped ? 'Show the front at the top' : 'Show the front at the bottom'
        }
        className="h-8 justify-self-start px-2 text-sm font-bold"
      >
        <ArrowDownUp className="size-4" aria-hidden />
        Flip
      </Button>
      <span className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
        Front of room
      </span>
      {onEdit ? (
        <Button
          variant="link"
          onClick={onEdit}
          disabled={editDisabled}
          className="h-8 justify-self-end px-2 text-sm font-bold"
        >
          <Pencil className="size-4" aria-hidden />
          Edit
        </Button>
      ) : (
        <span />
      )}
    </div>
  )
}

/**
 * A table drawn on its own, in a box of its size as turned: its seats (and
 * the kidney table's teacher spot) in their cells. `seat` fills a seat; by
 * default an outline. Used inside the editor's tables, the drag preview,
 * the palette and the template previews; `mini` draws it small.
 */
export function TableShape({
  table,
  seat,
  mini = false,
  className,
}: {
  table: ChartTable
  seat?: (seat: number) => ReactNode
  mini?: boolean
  className?: string
}) {
  const origin = { ...table, row: 0, col: 0 }
  const { width, height } = footprintOf(origin)
  const teacher = teacherCell(origin)
  return (
    <div
      aria-hidden
      className={cn(
        'grid size-full',
        mini ? 'gap-px' : 'gap-0.5 sm:gap-1.5',
        className,
      )}
      style={{
        gridTemplateColumns: `repeat(${width}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${height}, minmax(0, 1fr))`,
      }}
    >
      {seatCells(origin).map((cell, n) => (
        <div
          key={n}
          style={area(cell)}
          className={cn('min-w-0', mini ? 'p-px' : 'p-0.5')}
        >
          {seat ? (
            seat(n)
          ) : (
            <div
              className={cn(
                'size-full border-border bg-card',
                mini ? 'rounded-[2px] border' : 'rounded-md border-2',
              )}
            />
          )}
        </div>
      ))}
      {teacher && (
        <div style={area(teacher)} className="flex items-center justify-center">
          <span
            className={cn(
              'rounded-full border-dashed border-foreground/30',
              mini ? 'size-1.5 border' : 'size-5 border-2 sm:size-6',
            )}
          />
        </div>
      )}
    </div>
  )
}

/** "Table of 4", "Kidney table": a table's name in messages and labels. */
export function tableName(table: Pick<ChartTable, 'kind' | 'seatCount'>) {
  switch (table.kind) {
    case 'desk':
      return 'Desk'
    case 'pair':
      return 'Pair of desks'
    case 'kidney':
      return 'Kidney table'
    default:
      return `Table of ${table.seatCount}`
  }
}

import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type {
  Announcements,
  DragMoveEvent,
  DragStartEvent,
} from '@dnd-kit/core'
import { Copy, Move, RotateCw, Settings2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  FIXED_SHAPES,
  duplicateTable,
  fits,
  footprint,
  newTable,
  removeTable,
  rotateTable,
} from '#/lib/seating-layout'
import type {
  Cell,
  ChartTable,
  Layout,
  Shape,
  TableKind,
} from '#/lib/seating-layout'
import { uuidv7 } from '#/lib/uuid'
import { SENSOR_OPTIONS, moveClass } from '#/components/groups/group-editor'
import {
  ChartGrid,
  TableShape,
  area,
  inFrame,
  screenRect,
  tableName,
  topLeftFor,
} from './chart-grid'
import type { Frame } from './chart-grid'
import { CustomTableDialog } from './table-dialogs'

/** A table on its way onto the grid: a new one, or one being moved. */
type Placing =
  { kind: 'new'; table: ChartTable } | { kind: 'move'; tableId: string }

/** What's being dragged, and the screen cell its top-left is over. */
type Drag = {
  table: ChartTable
  isNew: boolean
  /** Its size on screen, in pixels, for the preview. */
  width: number
  height: number
  cell: Cell | null
}

const PALETTE: Array<{ kind: Exclude<TableKind, 'custom'>; label: string }> = [
  { kind: 'desk', label: 'Desk' },
  { kind: 'pair', label: 'Pair' },
  { kind: 'table4', label: 'Table of 4' },
  { kind: 'table6', label: 'Table of 6' },
  { kind: 'kidney', label: 'Kidney' },
]

// The picked table's actions: four across on a phone, icon over label.
const actionClass = cn(
  moveClass,
  'h-14 flex-col justify-center gap-0.5 px-1 text-xs sm:h-10 sm:flex-row sm:gap-2 sm:px-3 sm:text-sm',
)

const paletteClass =
  'flex h-11 shrink-0 items-center gap-2 rounded-lg border-2 border-border bg-card px-2.5 text-sm font-bold whitespace-nowrap outline-none hover:bg-muted focus-visible:ring-4 focus-visible:ring-ring active:scale-95 motion-reduce:transition-none'

/**
 * The editor's Room step: laying out the tables. Pick a type from the
 * palette, then tap the cell for its top-left corner (cells it can't go in
 * are dimmed). With a mouse, types and tables can be dragged onto the grid
 * too. Tapping a table picks it, for Move, Turn, Copy and Remove.
 *
 * Students stay in their seats when a table moves or turns; removing a
 * table sends its students back to Not seated.
 */
export function RoomStep({
  layout,
  onChange,
  frame,
  occupantName,
  front,
  intro,
}: {
  layout: Layout
  onChange: (layout: Layout) => void
  frame: Frame
  /** Who sits in a seat, for drawing it: first name, or null if empty. */
  occupantName: (tableId: string, seat: number) => string | null
  /** The front of the room's bar, drawn on the grid's front edge. */
  front: ReactNode
  /** Shown above the palette in place of the usual one-line help. */
  intro?: ReactNode
}) {
  const { tables } = layout
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [placing, setPlacing] = useState<Placing | null>(null)
  const [hover, setHover] = useState<Cell | null>(null)
  const [customOpen, setCustomOpen] = useState(false)
  const [customKey, setCustomKey] = useState(0)
  const [drag, setDrag] = useState<Drag | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)

  const selected = tables.find((t) => t.id === selectedId) ?? null
  const moving =
    placing?.kind === 'move'
      ? (tables.find((t) => t.id === placing.tableId) ?? null)
      : null
  const toPlace = placing?.kind === 'new' ? placing.table : moving

  // Escape stops placing a table, or lets go of the picked one.
  useEffect(() => {
    if (!placing && !selectedId) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      const inPopup =
        e.target instanceof Element &&
        e.target.closest('[role=dialog], [role=alertdialog], [role=menu]')
      if (inPopup) return
      e.preventDefault()
      if (placing) setPlacing(null)
      else setSelectedId(null)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [placing, selectedId])

  /** The table moved so its screen top-left is at `screen`, if it can go there. */
  function spotFor(table: ChartTable, screen: Cell): ChartTable | null {
    const size = footprint(table)
    const topLeft = topLeftFor(frame, screen, size)
    if (!inFrame(frame, topLeft, size)) return null
    const there = { ...table, ...topLeft }
    return fits(tables, there) ? there : null
  }

  function put(table: ChartTable, screen: Cell, isNew: boolean) {
    const there = spotFor(table, screen)
    if (!there) return false
    onChange({
      ...layout,
      tables: isNew
        ? [...tables, there]
        : tables.map((t) => (t.id === there.id ? there : t)),
    })
    setSelectedId(there.id)
    setPlacing(null)
    setHover(null)
    return true
  }

  function startPlacing(kind: Exclude<TableKind, 'custom'>) {
    setSelectedId(null)
    setPlacing({ kind: 'new', table: newTable(uuidv7(), kind) })
  }

  function placeCustom(shape: Shape) {
    setSelectedId(null)
    setPlacing({ kind: 'new', table: newTable(uuidv7(), 'custom', shape) })
  }

  function turn(table: ChartTable) {
    const next = rotateTable(tables, table.id)
    if (next) onChange({ ...layout, tables: next })
    else
      toast.error('No room to turn it here', {
        description: 'Move it first, or make room around it.',
      })
  }

  function copy(table: ChartTable) {
    const result = duplicateTable(tables, table.id, uuidv7())
    // Only within the rows on screen, so it doesn't land out of sight.
    if (result && inFrame(frame, result.table, footprint(result.table))) {
      onChange({ ...layout, tables: result.tables })
      setSelectedId(result.table.id)
    } else {
      toast.error('No room for a copy', {
        description: 'Move or remove a table to make room.',
      })
    }
  }

  function remove(table: ChartTable) {
    onChange(removeTable(layout, table.id))
    setSelectedId(null)
  }

  // ---------- Dragging (mouse; a long press on touch) ----------

  const sensors = useSensors(
    useSensor(MouseSensor, SENSOR_OPTIONS.mouse),
    useSensor(TouchSensor, SENSOR_OPTIONS.touch),
  )

  /** The grid's cell pitch on screen, in pixels. */
  function measure() {
    const grid = gridRef.current
    if (!grid) return null
    const rect = grid.getBoundingClientRect()
    const style = getComputedStyle(grid)
    const gapX = parseFloat(style.columnGap) || 0
    const gapY = parseFloat(style.rowGap) || 0
    return {
      rect,
      gapX,
      gapY,
      pitchX: (rect.width + gapX) / frame.cols,
      pitchY: (rect.height + gapY) / frame.rows,
    }
  }

  function onDragStart({ active }: DragStartEvent) {
    const id = String(active.id)
    const m = measure()
    let table: ChartTable | undefined
    let isNew = false
    if (id.startsWith('new:')) {
      table = newTable(uuidv7(), id.slice(4) as TableKind)
      isNew = true
    } else {
      table = tables.find((t) => `table:${t.id}` === id)
    }
    if (!table || !m) return
    const size = footprint(table)
    setPlacing(null)
    setSelectedId(null)
    setDrag({
      table,
      isNew,
      width: size.width * m.pitchX - m.gapX,
      height: size.height * m.pitchY - m.gapY,
      cell: null,
    })
  }

  function onDragMove({ active }: DragMoveEvent) {
    const box = active.rect.current.translated
    const m = measure()
    if (!box || !m || !drag) return
    const cell = {
      row: Math.round((box.top - m.rect.top) / m.pitchY),
      col: Math.round((box.left - m.rect.left) / m.pitchX),
    }
    const size = footprint(drag.table)
    const onGrid =
      cell.row > -size.height &&
      cell.col > -size.width &&
      cell.row < frame.rows &&
      cell.col < frame.cols
    const next = onGrid ? cell : null
    if (next?.row !== drag.cell?.row || next?.col !== drag.cell?.col) {
      setDrag({ ...drag, cell: next })
    }
  }

  function onDragEnd() {
    if (drag?.cell && !put(drag.table, drag.cell, drag.isNew)) {
      toast.error('It doesn’t fit there', {
        description: 'Tables can’t overlap or go off the grid.',
      })
    }
    setDrag(null)
  }

  // Screen readers place tables by tapping cells instead, so just the basics.
  const announcements: Announcements = {
    onDragStart: () => 'Picked up a table.',
    onDragOver: () => undefined,
    onDragEnd: () => 'Dropped the table.',
    onDragCancel: () => 'Put the table back.',
  }

  // The outline of where a table would go: under the pointer while
  // placing, or under a dragged one.
  const ghostTable = drag?.table ?? toPlace
  const ghostCell = drag ? drag.cell : hover
  const ghost =
    ghostTable && ghostCell
      ? clampRect(frame, ghostCell, footprint(ghostTable))
      : null
  const ghostFits =
    ghostTable && ghostCell ? spotFor(ghostTable, ghostCell) !== null : false

  return (
    <div className="flex flex-col gap-3">
      {intro ?? (
        <p className="text-sm font-medium text-muted-foreground">
          Tap a table type, then tap where it goes. Tap a table to move, turn,
          copy or remove it.
        </p>
      )}

      <DndContext
        sensors={sensors}
        accessibility={{ announcements }}
        onDragStart={onDragStart}
        onDragMove={onDragMove}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDrag(null)}
      >
        <ul
          aria-label="Add a table"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
        >
          {PALETTE.map((item) => (
            <li key={item.kind}>
              <PaletteItem
                kind={item.kind}
                label={item.label}
                active={
                  placing?.kind === 'new' && placing.table.kind === item.kind
                }
                onPick={() => startPlacing(item.kind)}
              />
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => {
                setCustomKey((k) => k + 1)
                setCustomOpen(true)
              }}
              aria-pressed={
                placing?.kind === 'new' && placing.table.kind === 'custom'
              }
              className={cn(
                paletteClass,
                placing?.kind === 'new' &&
                  placing.table.kind === 'custom' &&
                  'border-primary bg-primary/10',
              )}
            >
              <Settings2 className="size-5" aria-hidden />
              Custom
            </button>
          </li>
        </ul>

        <div className="flex flex-col gap-2">
          {!frame.flipped && front}
          <ChartGrid
            ref={gridRef}
            frame={frame}
            label="Room"
            className="touch-manipulation"
          >
            {/* The empty grid, so the teacher can see where tables can go. */}
            {cells(frame).map((cell) => (
              <div
                key={`bg:${cell.row}:${cell.col}`}
                aria-hidden
                style={area(cell)}
                className="rounded-md border border-dashed border-foreground/15"
              />
            ))}

            {tables.map((table) => (
              <RoomTable
                key={table.id}
                table={table}
                frame={frame}
                selected={table.id === selectedId}
                faded={table.id === moving?.id || table.id === drag?.table.id}
                occupantName={occupantName}
                onPress={() =>
                  setSelectedId((id) => (id === table.id ? null : table.id))
                }
              />
            ))}

            {ghost && (
              <div
                aria-hidden
                style={area(ghost)}
                className={cn(
                  'pointer-events-none z-20 rounded-lg border-2 border-dashed',
                  ghostFits
                    ? 'border-primary bg-primary/15'
                    : 'border-destructive bg-destructive/10',
                )}
              />
            )}

            {/* Placing: every cell is a button for the table's top-left
              corner; where it can't go, dimmed and skipped by Tab. */}
            {toPlace &&
              cells(frame).map((cell) => {
                const ok = spotFor(toPlace, cell) !== null
                const at = topLeftFor(frame, cell, footprint(toPlace))
                return (
                  <button
                    key={`place:${cell.row}:${cell.col}`}
                    type="button"
                    style={area(cell)}
                    aria-disabled={!ok}
                    tabIndex={ok ? 0 : -1}
                    aria-label={`Row ${at.row + 1}, column ${at.col + 1}`}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') setHover(cell)
                    }}
                    onPointerLeave={() =>
                      setHover((h) =>
                        h?.row === cell.row && h.col === cell.col ? null : h,
                      )
                    }
                    onClick={() => {
                      if (ok) put(toPlace, cell, placing?.kind === 'new')
                    }}
                    className={cn(
                      'z-30 rounded-md outline-none focus-visible:ring-4 focus-visible:ring-ring',
                      ok
                        ? 'bg-primary/5 hover:bg-primary/20'
                        : 'cursor-not-allowed bg-background/60',
                    )}
                  />
                )
              })}
          </ChartGrid>
          {frame.flipped && front}
        </div>

        <DragOverlay dropAnimation={null}>
          {drag && (
            <div
              className="rounded-lg bg-foreground/20 shadow-lg"
              style={{ width: drag.width, height: drag.height }}
            >
              <TableShape table={drag.table} />
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {/* What to do next: where the table goes, or what to do with the
          picked one. Sticks to the bottom of the screen, above the phone's
          tab bar. */}
      {(toPlace || selected) && (
        <div
          role="region"
          aria-label={toPlace ? 'Placing a table' : 'Picked table'}
          className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex flex-col gap-2 rounded-xl border-2 border-border bg-card p-2 shadow-lg md:bottom-4"
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <p role="status" className="min-w-0 text-base font-bold">
              {toPlace
                ? `Tap where the ${tableName(toPlace).toLowerCase()} goes.`
                : selected && tableName(selected)}
            </p>
            <Button
              variant="link"
              onClick={() => {
                setPlacing(null)
                setHover(null)
                if (!toPlace) setSelectedId(null)
              }}
              className="h-8 shrink-0 px-1 text-sm font-bold"
            >
              {toPlace ? 'Cancel' : 'Done'}
            </Button>
          </div>
          {!toPlace && selected && (
            <div className="grid grid-cols-4 gap-1.5 sm:flex sm:gap-2">
              <button
                type="button"
                onClick={() =>
                  setPlacing({ kind: 'move', tableId: selected.id })
                }
                className={actionClass}
              >
                <Move className="size-4" aria-hidden />
                Move
              </button>
              <button
                type="button"
                onClick={() => turn(selected)}
                className={actionClass}
              >
                <RotateCw className="size-4" aria-hidden />
                Turn
              </button>
              <button
                type="button"
                onClick={() => copy(selected)}
                className={actionClass}
              >
                <Copy className="size-4" aria-hidden />
                Copy
              </button>
              <button
                type="button"
                onClick={() => remove(selected)}
                className={cn(actionClass, 'text-destructive')}
              >
                <Trash2 className="size-4" aria-hidden />
                Remove
              </button>
            </div>
          )}
        </div>
      )}

      <CustomTableDialog
        key={customKey}
        open={customOpen}
        onOpenChange={setCustomOpen}
        onPlace={placeCustom}
      />
    </div>
  )
}

/** Every screen cell, in reading order. */
function cells(frame: Frame) {
  const out: Array<Cell> = []
  for (let row = 0; row < frame.rows; row++) {
    for (let col = 0; col < frame.cols; col++) out.push({ row, col })
  }
  return out
}

/** A table's screen rectangle with its top-left at `cell`, kept on the grid. */
function clampRect(
  frame: Frame,
  cell: Cell,
  size: { width: number; height: number },
) {
  const width = Math.min(size.width, frame.cols)
  const height = Math.min(size.height, frame.rows)
  return {
    row: Math.max(0, Math.min(cell.row, frame.rows - height)),
    col: Math.max(0, Math.min(cell.col, frame.cols - width)),
    width,
    height,
  }
}

/** A table type to add: tap to place it, or drag it onto the grid. */
function PaletteItem({
  kind,
  label,
  active,
  onPick,
}: {
  kind: Exclude<TableKind, 'custom'>
  label: string
  active: boolean
  onPick: () => void
}) {
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `new:${kind}`,
  })
  const shape = FIXED_SHAPES[kind]
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...listeners}
      onClick={onPick}
      aria-pressed={active}
      className={cn(
        paletteClass,
        'touch-manipulation select-none [-webkit-touch-callout:none]',
        active && 'border-primary bg-primary/10',
        isDragging && 'opacity-40',
      )}
    >
      <span
        aria-hidden
        className="rounded-[3px] bg-foreground/10 p-px"
        style={{
          width: shape.width * 9 + 2,
          height: shape.height * 9 + 2,
        }}
      >
        <TableShape table={newTable('icon', kind)} mini />
      </span>
      {label}
    </button>
  )
}

/**
 * A table on the editor's grid: its tray, its seats with who sits there,
 * and a button over it all to pick it (or, with a mouse, drag it).
 */
function RoomTable({
  table,
  frame,
  selected,
  faded,
  occupantName,
  onPress,
}: {
  table: ChartTable
  frame: Frame
  selected: boolean
  faded: boolean
  occupantName: (tableId: string, seat: number) => string | null
  onPress: () => void
}) {
  const { setNodeRef, listeners } = useDraggable({ id: `table:${table.id}` })
  const rect = screenRect(frame, table)
  // Seats as the screen shows them: turned half round when flipped.
  const shown = frame.flipped
    ? {
        ...table,
        rotation: ((table.rotation + 180) % 360) as typeof table.rotation,
      }
    : table
  const seated = Array.from({ length: table.seatCount }, (_, n) =>
    occupantName(table.id, n),
  ).filter((name): name is string => name !== null)

  return (
    <div
      ref={setNodeRef}
      style={area(rect)}
      className={cn(
        'relative z-10 rounded-lg bg-foreground/10 transition-opacity',
        table.kind === 'kidney' && 'rounded-3xl',
        selected && 'ring-4 ring-primary',
        faded && 'opacity-40',
      )}
    >
      <TableShape
        table={shown}
        seat={(n) => {
          const name = occupantName(table.id, n)
          return (
            <div
              className={cn(
                'flex size-full min-w-0 items-center justify-center rounded-md border-2 px-0.5',
                name
                  ? 'border-border bg-card'
                  : 'border-dashed border-foreground/25',
              )}
            >
              {name && (
                <span className="truncate text-[0.625rem] font-bold sm:text-sm">
                  {name}
                </span>
              )}
            </div>
          )
        }}
      />
      <button
        type="button"
        {...listeners}
        onClick={onPress}
        aria-pressed={selected}
        aria-label={`${tableName(table)}, row ${table.row + 1}, column ${table.col + 1}${
          seated.length > 0 ? `: ${seated.join(', ')}` : ', empty'
        }`}
        className="absolute inset-0 touch-manipulation rounded-lg outline-none select-none focus-visible:ring-4 focus-visible:ring-ring [-webkit-touch-callout:none]"
      />
    </div>
  )
}

import { useState } from 'react'
import type { ReactNode } from 'react'
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { Announcements, DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import {
  ArrowDownAZ,
  CircleAlert,
  Plus,
  Shuffle,
  TriangleAlert,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Student } from '#/lib/auth'
import {
  assignSeat,
  closePairs,
  emptySpots,
  fillAZ,
  fillRandom,
  occupants,
  pairOf,
  seatCells,
  spotKey,
  teacherCell,
  unseat,
  unseated,
} from '#/lib/seating-layout'
import type { Cell, Layout, Pair, SeatSpot } from '#/lib/seating-layout'
import {
  Chips,
  DropZone,
  PanelHeading,
  SENSOR_OPTIONS,
  StudentChip,
  chipClass,
  collision,
  moveClass,
} from '#/components/groups/group-editor'
import {
  ChartGrid,
  TableTray,
  TeacherSpot,
  area,
  screenRect,
  tableName,
} from './chart-grid'
import type { Frame } from './chart-grid'
import { seatCardClass, seatNameClass } from './seat'
import type { SeatName } from './seat'
import { KeepApartDialog } from './table-dialogs'

/** The drop target for Not seated. Never a seat's id (those start "seat:"). */
const TRAY = 'unseated'

const boxClass =
  'h-9 rounded-lg border-2 border-border bg-card px-2.5 text-sm font-bold'

const seatId = ({ tableId, seat }: SeatSpot) => `seat:${tableId}:${seat}`

function spotOf(id: string): SeatSpot | null {
  const [kind, tableId, seat] = id.split(':')
  return kind === 'seat' && tableId ? { tableId, seat: Number(seat) } : null
}

/** A random whole number from 0 up to (not including) max, from crypto. */
function randomBelow(max: number) {
  const [n] = crypto.getRandomValues(new Uint32Array(1))
  return n % max
}

/**
 * The editor's Students step: who sits where. Tap a student (in Not seated
 * or in a seat), then tap a seat: an empty one seats them, a taken one
 * swaps the two. Or drag them (a short hold on touch). Fill puts the
 * students without a seat into the empty ones, A–Z or at random; Random
 * keeps keep-apart pairs apart when it can.
 */
export function StudentsStep({
  layout,
  onChange,
  frame,
  students,
  names,
  labelFor,
  front,
}: {
  layout: Layout
  onChange: (layout: Layout) => void
  frame: Frame
  /** The roster, in its order. */
  students: Array<Student>
  names: Map<string, SeatName>
  /** "Sam L." when two share a first name. */
  labelFor: (student: Student) => string
  /** The front of the room's bar, drawn on the grid's front edge. */
  front: ReactNode
}) {
  const [picked, setPicked] = useState<string | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const [keepApartOpen, setKeepApartOpen] = useState(false)
  const [keepApartKey, setKeepApartKey] = useState(0)

  const byId = new Map(students.map((s) => [s.id, s]))
  const sitting = occupants(layout.seats)
  const seatOf = new Map(layout.seats.map((s) => [s.studentId, s]))
  const waiting = unseated(students, layout.seats)
  const open = emptySpots(layout).length
  const close = closePairs(layout)
  const warned = new Set(close.flat())
  const pickedStudent = picked ? byId.get(picked) : undefined
  const nameOf = (id: string) => {
    const s = byId.get(id)
    return s ? labelFor(s) : 'A student'
  }

  // ---------- Changing who sits where ----------

  function seat(studentId: string, spot: SeatSpot) {
    onChange({ ...layout, seats: assignSeat(layout.seats, studentId, spot) })
    setPicked(null)
  }

  function takeOut(studentId: string) {
    onChange({ ...layout, seats: unseat(layout.seats, studentId) })
    setPicked(null)
  }

  function tapSeat(spot: SeatSpot) {
    const occupant = sitting.get(spotKey(spot))
    if (picked) {
      if (picked === occupant) setPicked(null)
      else seat(picked, spot)
      return
    }
    if (occupant) setPicked(occupant)
  }

  function fillRandomly() {
    const { layout: next, together } = fillRandom(layout, students, randomBelow)
    onChange(next)
    setPicked(null)
    if (together.length > 0) {
      toast.warning(`Couldn’t keep ${listPairs(together, nameOf)} apart`, {
        description: 'Move them by hand if you can.',
      })
    }
  }

  function addPair(a: string, b: string) {
    onChange({ ...layout, keepApart: [...layout.keepApart, pairOf(a, b)] })
  }

  function removePair(pair: Pair) {
    const [a, b] = pairOf(pair[0], pair[1])
    onChange({
      ...layout,
      keepApart: layout.keepApart.filter(([x, y]) => !(x === a && y === b)),
    })
  }

  // ---------- Dragging ----------

  const sensors = useSensors(
    useSensor(MouseSensor, SENSOR_OPTIONS.mouse),
    useSensor(TouchSensor, SENSOR_OPTIONS.touch),
  )
  const tableOf = (id: string) => layout.tables.find((t) => t.id === id)
  const placeOf = (id: unknown) => {
    const spot = spotOf(String(id))
    if (!spot) return 'Not seated'
    const table = tableOf(spot.tableId)
    const who = sitting.get(spotKey(spot))
    const where = table
      ? `a seat at the ${tableName(table).toLowerCase()}`
      : 'a seat'
    return who ? `${nameOf(who)}’s seat` : where
  }
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(String(active.id))}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${nameOf(String(active.id))} is over ${placeOf(over.id)}.`
        : `${nameOf(String(active.id))} is not over a seat.`,
    onDragEnd: ({ active, over }) =>
      over
        ? `Moved ${nameOf(String(active.id))} to ${placeOf(over.id)}.`
        : `${nameOf(String(active.id))} was put back.`,
    onDragCancel: ({ active }) => `${nameOf(String(active.id))} was put back.`,
  }

  function onDragStart({ active }: DragStartEvent) {
    setDragging(String(active.id))
    setPicked(null)
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setDragging(null)
    if (!over) return
    const id = String(active.id)
    if (over.id === TRAY) {
      if (seatOf.has(id)) takeOut(id)
      return
    }
    const spot = spotOf(String(over.id))
    if (spot) seat(id, spot)
  }

  // Seats in the order they're on screen, so Tab goes along each row.
  const seats: Array<{ spot: SeatSpot; cell: Cell; at: Cell }> = []
  const teacherSpots: Array<Cell> = []
  for (const table of layout.tables) {
    seatCells(table).forEach((at, n) =>
      seats.push({
        spot: { tableId: table.id, seat: n },
        cell: frame.toScreen(at),
        at,
      }),
    )
    const teacher = teacherCell(table)
    if (teacher) teacherSpots.push(frame.toScreen(teacher))
  }
  seats.sort((a, b) => a.cell.row - b.cell.row || a.cell.col - b.cell.col)

  const draggingStudent = dragging ? byId.get(dragging) : undefined

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-medium text-muted-foreground">
        Tap a student, then tap a seat. Tap a seated student to move them;
        tapping another student’s seat swaps the two. Or drag them.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold">Fill empty seats</span>
        <Button
          variant="outline"
          onClick={() => {
            onChange(fillAZ(layout, students))
            setPicked(null)
          }}
          disabled={waiting.length === 0 || open === 0}
          className={boxClass}
        >
          <ArrowDownAZ className="size-4" aria-hidden />
          A–Z
        </Button>
        <Button
          variant="outline"
          onClick={fillRandomly}
          disabled={waiting.length === 0 || open === 0}
          className={boxClass}
        >
          <Shuffle className="size-4" aria-hidden />
          Random
        </Button>
        {layout.seats.length > 0 && (
          <Button
            variant="link"
            onClick={() => {
              onChange({ ...layout, seats: [] })
              setPicked(null)
            }}
            className="h-9 px-0 text-sm font-bold"
          >
            Unseat everyone
          </Button>
        )}
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        accessibility={{ announcements }}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(null)}
      >
        <DropZone
          id={TRAY}
          className="border-dashed bg-muted/40"
          label="Not seated"
        >
          <PanelHeading>
            Not seated
            <span className="ml-1.5 font-medium text-muted-foreground">
              {waiting.length}
            </span>
          </PanelHeading>
          {waiting.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Everyone has a seat.
            </p>
          ) : (
            <Chips>
              {waiting.map((s) => (
                <StudentChip
                  key={s.id}
                  student={s}
                  label={labelFor(s)}
                  picked={picked === s.id}
                  onToggle={() =>
                    setPicked((id) => (id === s.id ? null : s.id))
                  }
                />
              ))}
            </Chips>
          )}
        </DropZone>

        <div className="flex flex-col gap-2">
          {!frame.flipped && front}
          <ChartGrid frame={frame} label="Seats">
            {layout.tables.map((table) => (
              <TableTray
                key={table.id}
                table={table}
                rect={screenRect(frame, table)}
              />
            ))}
            {teacherSpots.map((cell) => (
              <TeacherSpot key={`${cell.row}:${cell.col}`} cell={cell} />
            ))}
            {seats.map(({ spot, cell, at }) => {
              const id = sitting.get(spotKey(spot))
              const student = id ? byId.get(id) : undefined
              const where = `row ${at.row + 1}, column ${at.col + 1}`
              return student ? (
                <TakenSeat
                  key={seatId(spot)}
                  spot={spot}
                  cell={cell}
                  student={student}
                  name={names.get(student.id)}
                  picked={picked === student.id}
                  warn={warned.has(student.id)}
                  label={
                    pickedStudent && picked !== student.id
                      ? `Swap ${labelFor(pickedStudent)} with ${labelFor(student)}, ${where}`
                      : `${labelFor(student)}, ${where}`
                  }
                  onTap={() => tapSeat(spot)}
                />
              ) : (
                <OpenSeat
                  key={seatId(spot)}
                  spot={spot}
                  cell={cell}
                  ready={pickedStudent !== undefined}
                  label={
                    pickedStudent
                      ? `Seat ${labelFor(pickedStudent)} here, ${where}`
                      : `Empty seat, ${where}`
                  }
                  onTap={() => tapSeat(spot)}
                />
              )
            })}
          </ChartGrid>
          {frame.flipped && front}
        </div>

        <DragOverlay dropAnimation={null}>
          {draggingStudent && (
            <span className={cn(chipClass, 'shadow-lg')}>
              {labelFor(draggingStudent)}
            </span>
          )}
        </DragOverlay>
      </DndContext>

      {close.length > 0 && (
        <p role="status" className="flex items-start gap-2 text-sm font-medium">
          <TriangleAlert
            className="mt-0.5 size-4 shrink-0 text-destructive"
            aria-hidden
          />
          <span>
            {listPairs(close, nameOf)} {close.length === 1 ? 'are' : 'are each'}{' '}
            seated close together, but you’re keeping them apart.
          </span>
        </p>
      )}

      <section
        aria-labelledby="keep-apart-heading"
        className="flex flex-col gap-2 rounded-xl border-2 border-border bg-card p-3 shadow-md"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 id="keep-apart-heading" className="text-base font-bold">
            Keep apart
          </h3>
          <Button
            variant="outline"
            onClick={() => {
              setKeepApartKey((k) => k + 1)
              setKeepApartOpen(true)
            }}
            disabled={students.length < 2}
            className={boxClass}
          >
            <Plus className="size-4" aria-hidden />
            Add pair
          </Button>
        </div>
        {layout.keepApart.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Pairs of students Random won’t seat at the same table or next to
            each other. Only you and co-teachers who can edit see them.
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {layout.keepApart.map((pair) => {
              const together = close.some(
                ([a, b]) => a === pair[0] && b === pair[1],
              )
              const text = `${nameOf(pair[0])} and ${nameOf(pair[1])}`
              return (
                <li
                  key={pair.join(':')}
                  className="flex min-h-9 items-center justify-between gap-2"
                >
                  <span className="flex min-w-0 items-center gap-2 text-sm font-bold">
                    {together && (
                      <CircleAlert
                        className="size-4 shrink-0 text-destructive"
                        aria-label="Seated close together"
                      />
                    )}
                    <span className="truncate">{text}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => removePair(pair)}
                    aria-label={`Stop keeping ${text} apart`}
                    title="Remove"
                    className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-4 focus-visible:ring-ring"
                  >
                    <X className="size-5" aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* Where the picked student goes. Sticks to the bottom of the screen,
          above the phone's tab bar. */}
      {pickedStudent && (
        <div
          role="region"
          aria-label="Move the picked student"
          className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex items-center justify-between gap-2 rounded-xl border-2 border-border bg-card p-2 shadow-lg md:bottom-4"
        >
          <p role="status" className="min-w-0 px-1 text-base font-bold">
            <span className="truncate">{labelFor(pickedStudent)}</span>: tap a
            seat
          </p>
          <div className="flex shrink-0 items-center gap-1">
            {seatOf.has(pickedStudent.id) && (
              <button
                type="button"
                onClick={() => takeOut(pickedStudent.id)}
                className={cn(moveClass, 'h-9 border-dashed')}
              >
                Unseat
              </button>
            )}
            <Button
              variant="link"
              onClick={() => setPicked(null)}
              className="h-8 px-1 text-sm font-bold"
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      <KeepApartDialog
        key={keepApartKey}
        open={keepApartOpen}
        onOpenChange={setKeepApartOpen}
        students={students}
        pairs={layout.keepApart}
        labelFor={labelFor}
        onAdd={addPair}
      />
    </div>
  )
}

/** "Ava and Ben", "Ava and Ben, and Cy and Dee". */
function listPairs(pairs: ReadonlyArray<Pair>, nameOf: (id: string) => string) {
  const each = pairs.map(([a, b]) => `${nameOf(a)} and ${nameOf(b)}`)
  if (each.length <= 1) return each[0] ?? ''
  return `${each.slice(0, -1).join(', ')}, and ${each[each.length - 1]}`
}

/** A seat no one's in: tap (or drop on) it to seat someone. */
function OpenSeat({
  spot,
  cell,
  ready,
  label,
  onTap,
}: {
  spot: SeatSpot
  cell: Cell
  /** A student is picked, so tapping seats them. */
  ready: boolean
  label: string
  onTap: () => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: seatId(spot) })
  return (
    <button
      ref={setNodeRef}
      type="button"
      style={area(cell)}
      onClick={onTap}
      aria-label={label}
      className="group z-10 min-w-0 p-0.5 outline-none"
    >
      <span
        aria-hidden
        className={cn(
          'block size-full rounded-md border-2 border-dashed transition-colors group-focus-visible:ring-4 group-focus-visible:ring-ring motion-reduce:transition-none',
          isOver
            ? 'border-primary bg-primary/15'
            : ready
              ? 'border-primary/60 bg-card group-hover:bg-primary/10'
              : 'border-foreground/25',
        )}
      />
    </button>
  )
}

/** A seat with a student in it: tap to pick them, or drag them elsewhere. */
function TakenSeat({
  spot,
  cell,
  student,
  name,
  picked,
  warn,
  label,
  onTap,
}: {
  spot: SeatSpot
  cell: Cell
  student: Student
  name: SeatName | undefined
  picked: boolean
  /** In a keep-apart pair that's seated close together. */
  warn: boolean
  label: string
  onTap: () => void
}) {
  const drop = useDroppable({ id: seatId(spot) })
  const drag = useDraggable({ id: student.id })
  return (
    <button
      ref={(el) => {
        drop.setNodeRef(el)
        drag.setNodeRef(el)
      }}
      type="button"
      {...drag.listeners}
      style={area(cell)}
      onClick={onTap}
      aria-pressed={picked}
      aria-label={label}
      title={`${student.first_name} ${student.last_name}`.trim()}
      className="group z-10 min-w-0 touch-manipulation p-0.5 outline-none select-none [-webkit-touch-callout:none]"
    >
      <span
        aria-hidden
        className={cn(
          seatCardClass,
          'group-focus-visible:ring-4 group-focus-visible:ring-ring',
          picked
            ? 'border-primary bg-primary text-primary-foreground'
            : drop.isOver
              ? 'border-primary bg-primary/15'
              : 'border-border bg-card group-hover:bg-muted',
          drag.isDragging && 'opacity-40',
        )}
      >
        {warn && (
          <TriangleAlert
            className={cn(
              'absolute top-0.5 right-0.5 size-3 sm:size-3.5',
              picked ? 'text-primary-foreground' : 'text-destructive',
            )}
          />
        )}
        <span className={seatNameClass}>
          {name?.first ?? student.first_name}
        </span>
        {name?.initial && (
          <span
            className={cn(
              'text-[0.625rem] leading-none font-bold sm:text-xs',
              picked ? 'text-primary-foreground/80' : 'text-muted-foreground',
            )}
          >
            {name.initial}
          </span>
        )}
      </span>
    </button>
  )
}

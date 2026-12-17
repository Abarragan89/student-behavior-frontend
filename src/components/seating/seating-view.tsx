import { useMemo } from 'react'
import { Armchair, Check, CircleAlert, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'
import type { Student } from '#/lib/auth'
import { useOnline } from '#/lib/online'
import { hasChart, layoutOf } from '#/lib/seating'
import type { SeatingChart } from '#/lib/seating'
import {
  forRoster,
  occupants,
  seatCells,
  spotKey,
  teacherCell,
  unseated,
} from '#/lib/seating-layout'
import type { Cell } from '#/lib/seating-layout'
import { OfflineNote } from '#/components/offline-note'
import { markSummary } from '#/components/student-card'
import type { Today } from '#/components/student-card'
import {
  ChartGrid,
  EmptySeat,
  FrontOfRoom,
  TableTray,
  TeacherSpot,
  compactFrame,
  screenRect,
} from './chart-grid'
import { SeatTile, seatNames } from './seat'

const boxClass =
  'h-11 rounded-lg border-2 border-border px-4 text-base font-bold shadow-md active:scale-95 motion-reduce:transition-none'

/** Which part of the editor to open. */
export type SeatingEditStep = 'room' | 'students'

/**
 * The Seats tab while not editing: the class where it sits, with the front
 * of the room marked. Tapping a seat does what tapping a card does (gives a
 * mark, picks the student while selecting, or opens their page when
 * read-only). Rows and columns with nothing in them are left out, so the
 * chart is as big as it can be. Students without a seat are listed under
 * it, to tap as well.
 */
export function SeatingView({
  chart,
  students,
  todayFor,
  selecting,
  selectedIds,
  onPress,
  canEdit,
  onEdit,
  flipped,
  onFlip,
}: {
  /** The class's seating chart query: pending, failed, or loaded. */
  chart: {
    data: SeatingChart | undefined
    isPending: boolean
    isError: boolean
    isFetching: boolean
    refetch: () => unknown
  }
  /** The roster, in its order. */
  students: Array<Student>
  todayFor: (studentId: string) => Today
  selecting: boolean
  selectedIds: ReadonlySet<string>
  /** A student's seat (or chip) was tapped. */
  onPress: (student: Student) => void
  /** May make and change the chart (the teacher, or a co-teacher with Edit). */
  canEdit: boolean
  onEdit: (step: SeatingEditStep) => void
  flipped: boolean
  onFlip: () => void
}) {
  const online = useOnline()
  const names = useMemo(() => seatNames(students), [students])
  const byId = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students],
  )
  const layout = useMemo(
    () => (chart.data ? forRoster(layoutOf(chart.data), students) : null),
    [chart.data, students],
  )

  if (chart.isPending) {
    return (
      <p
        role="status"
        className="flex items-center justify-center gap-2 py-16 font-medium text-muted-foreground"
      >
        <Spinner aria-hidden className="size-5" />
        Loading the seating chart…
      </p>
    )
  }

  if (chart.isError || !layout) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <p className="flex items-center gap-2 font-medium">
          <CircleAlert className="size-5 shrink-0 text-destructive" />
          Couldn’t load the seating chart.
        </p>
        <Button
          variant="outline"
          onClick={() => void chart.refetch()}
          disabled={chart.isFetching}
          className="h-11 rounded-lg border-2 border-border font-bold"
        >
          <RefreshCw className={cn(chart.isFetching && 'animate-spin')} />
          Try again
        </Button>
      </div>
    )
  }

  if (!hasChart(chart.data)) {
    return (
      <Empty className="rounded-xl border-2 border-dashed border-border px-4 py-10">
        <EmptyHeader>
          <EmptyMedia
            variant="icon"
            className="size-14 rounded-lg border-2 border-border bg-card text-foreground"
          >
            <Armchair className="size-7" />
          </EmptyMedia>
          <EmptyTitle className="text-xl font-bold">
            No seating chart yet
          </EmptyTitle>
          <EmptyDescription className="text-base">
            {canEdit
              ? 'Lay out the room’s tables and seat the class, then tap a seat to give a mark.'
              : 'This class has no seating chart.'}
          </EmptyDescription>
        </EmptyHeader>
        {canEdit && (
          <EmptyContent className="gap-3">
            <Button
              onClick={() => onEdit('room')}
              disabled={!online}
              className={boxClass}
            >
              <Armchair aria-hidden />
              Make a seating chart
            </Button>
            <OfflineNote action="make a seating chart" />
          </EmptyContent>
        )}
      </Empty>
    )
  }

  const summaryOf = (s: Student) =>
    markSummary(`${s.first_name} ${s.last_name}`.trim(), todayFor(s.id))
  const frame = compactFrame(layout.tables, flipped)
  const sitting = occupants(layout.seats)
  const waiting = unseated(students, layout.seats)

  // Seats in the order they're on screen, so Tab goes along each row.
  const seats: Array<{ key: string; cell: Cell; student?: Student }> = []
  const teacherSpots: Array<Cell> = []
  for (const table of layout.tables) {
    seatCells(table).forEach((cell, seat) => {
      const key = spotKey({ tableId: table.id, seat })
      const id = sitting.get(key)
      seats.push({
        key,
        cell: frame.toScreen(cell),
        student: id ? byId.get(id) : undefined,
      })
    })
    const teacher = teacherCell(table)
    if (teacher) teacherSpots.push(frame.toScreen(teacher))
  }
  seats.sort((a, b) => a.cell.row - b.cell.row || a.cell.col - b.cell.col)

  const front = (
    <FrontOfRoom
      flipped={flipped}
      onFlip={onFlip}
      onEdit={canEdit ? () => onEdit('room') : undefined}
      editDisabled={!online}
      className="max-w-[var(--chart-width)]"
    />
  )

  return (
    <div
      className="flex flex-col gap-2"
      style={{ ['--chart-width' as string]: `${frame.cols * 7.5}rem` }}
    >
      {!flipped && front}
      <ChartGrid frame={frame} label="Seating chart">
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
        {seats.map(({ key, cell, student }) =>
          student ? (
            <SeatTile
              key={key}
              student={student}
              cell={cell}
              name={
                names.get(student.id) ?? {
                  first: student.first_name,
                  initial: null,
                }
              }
              today={todayFor(student.id)}
              selecting={selecting}
              selected={selecting && selectedIds.has(student.id)}
              onPress={() => onPress(student)}
            />
          ) : (
            <EmptySeat key={key} cell={cell} />
          ),
        )}
      </ChartGrid>
      {flipped && front}
      {canEdit && <OfflineNote action="change the seating chart" />}

      {waiting.length > 0 && (
        <section aria-label="Not seated" className="mt-2 flex flex-col gap-2">
          <p className="text-sm">
            <span className="font-bold">Not seated</span>{' '}
            <span className="font-medium text-muted-foreground">
              {waiting.length}
            </span>
            {canEdit && online && (
              <>
                {' · '}
                <Button
                  variant="link"
                  onClick={() => onEdit('students')}
                  className="h-auto p-0 text-sm font-bold"
                >
                  Seat them
                </Button>
              </>
            )}
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {waiting.map((student) => {
              const picked = selecting && selectedIds.has(student.id)
              const name = names.get(student.id)
              const fullName =
                `${student.first_name} ${student.last_name}`.trim()
              return (
                <li key={student.id} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onPress(student)}
                    title={fullName}
                    aria-pressed={selecting ? picked : undefined}
                    aria-label={
                      selecting
                        ? summaryOf(student)
                        : `${summaryOf(student)}. Give a mark`
                    }
                    className={cn(
                      'inline-flex h-9 max-w-full items-center gap-1.5 rounded-full border-2 px-3 text-sm font-bold outline-none focus-visible:ring-4 focus-visible:ring-ring active:scale-95 motion-reduce:transition-none',
                      picked
                        ? 'border-primary bg-primary/10 hover:bg-primary/15'
                        : 'border-border bg-card hover:bg-muted',
                    )}
                  >
                    {picked && (
                      <Check
                        className="size-3.5 shrink-0 text-primary"
                        strokeWidth={4}
                        aria-hidden
                      />
                    )}
                    <span className="truncate">
                      {name?.first ?? student.first_name}
                      {name?.initial && ` ${name.initial}`}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}

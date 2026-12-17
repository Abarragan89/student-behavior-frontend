import { queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { ApiError, apiGet, apiPut } from './api'
import { SHARED_STALE_MS } from './freshness'
import { FIXED_SHAPES, sameLayout } from './seating-layout'
import type {
  ChartTable,
  Layout,
  Pair,
  Rotation,
  TableKind,
} from './seating-layout'

// A class's seating chart, as the server keeps it: tables on a grid, who
// sits where, and pairs of students to keep apart (see
// docs/seating-chart.md, and seating-layout.ts for the geometry). The
// teacher edits a copy of the whole chart and saves it at once, like groups.
//
// Ids and positions only: names come from the roster.

export type SeatingTableJSON = {
  id: string
  type: string
  row: number
  col: number
  rotation: number
  /** Size before it's turned, for every type. */
  width: number
  height: number
  seat_count: number
}

export type SeatingChart = {
  /** Bumped by every save; a save from an older copy is refused (409). */
  version: number
  /** Empty when the class has no chart. */
  tables: Array<SeatingTableJSON>
  seats: Array<{ student_id: string; table_id: string; seat: number }>
  /**
   * Sent only to whoever may change the class's charts (not to a co-teacher
   * who can only look, an administrator, or a sub): only the editor uses it.
   */
  keep_apart?: Array<[string, string]>
}

// ---------- Reading ----------

export function seatingQueryOptions(classroomId: string) {
  return queryOptions({
    queryKey: ['seating-chart', classroomId],
    queryFn: () =>
      apiGet<SeatingChart>(
        `/classrooms/${encodeURIComponent(classroomId)}/seating-chart`,
      ),
    // Changed on other devices too (a co-teacher, the teacher's laptop).
    staleTime: SHARED_STALE_MS,
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status < 500) && failureCount < 1,
  })
}

const KINDS = new Set<string>(['desk', 'pair', 'table4', 'table6', 'kidney'])
const ROTATIONS = new Set([0, 90, 180, 270])

/**
 * The chart as seating-layout.ts works with it. A table type from a newer
 * app is drawn as a custom table of its size: its seats in reading order.
 */
export function layoutOf(chart: SeatingChart): Layout {
  return {
    tables: chart.tables.map(tableOf),
    seats: chart.seats.map((s) => ({
      studentId: s.student_id,
      tableId: s.table_id,
      seat: s.seat,
    })),
    keepApart: (chart.keep_apart ?? []).map(([a, b]): Pair => [a, b]),
  }
}

function tableOf(t: SeatingTableJSON): ChartTable {
  const kind = (KINDS.has(t.type) ? t.type : 'custom') as TableKind
  return {
    id: t.id,
    kind,
    row: t.row,
    col: t.col,
    rotation: (ROTATIONS.has(t.rotation) ? t.rotation : 0) as Rotation,
    width: t.width,
    height: t.height,
    seatCount: t.seat_count,
  }
}

/** Whether the class has a chart to show: one with at least one table. */
export function hasChart(chart: SeatingChart | undefined) {
  return (chart?.tables.length ?? 0) > 0
}

// ---------- Saving ----------

export type SaveSeatingBody = {
  version: number
  tables: Array<SeatingTableJSON>
  seats: SeatingChart['seats']
  keep_apart: Array<[string, string]>
}

/** The edited chart as PUT /classrooms/{id}/seating-chart takes it. */
export function saveBody(version: number, layout: Layout): SaveSeatingBody {
  return {
    version,
    tables: layout.tables.map((t) => {
      // The server fills in a fixed type's size; sent anyway, matching.
      const shape = t.kind === 'custom' ? t : FIXED_SHAPES[t.kind]
      return {
        id: t.id,
        type: t.kind,
        row: t.row,
        col: t.col,
        rotation: t.rotation,
        width: shape.width,
        height: shape.height,
        seat_count: shape.seatCount,
      }
    }),
    seats: layout.seats.map((s) => ({
      student_id: s.studentId,
      table_id: s.tableId,
      seat: s.seat,
    })),
    keep_apart: layout.keepApart.map(([a, b]) => [a, b]),
  }
}

/**
 * Replaces the class's chart. Answers with it as saved. A 409 means another
 * device saved first (see isSeatingConflict).
 */
export function saveSeatingChart(classroomId: string, body: SaveSeatingBody) {
  return apiPut<SeatingChart>(
    `/classrooms/${encodeURIComponent(classroomId)}/seating-chart`,
    body,
  )
}

/** The chart was changed somewhere else since this copy was read. */
export function isSeatingConflict(error: unknown) {
  return error instanceof ApiError && error.status === 409
}

/**
 * Puts the chart a save answered with in the cache, so the tab shows it at
 * once without refetching.
 */
export function cacheSeatingChart(
  queryClient: QueryClient,
  classroomId: string,
  data: SeatingChart,
) {
  const { queryKey } = seatingQueryOptions(classroomId)
  // A refetch already on its way was asked before the save.
  void queryClient.cancelQueries({ queryKey, exact: true })
  queryClient.setQueryData(queryKey, data)
}

/**
 * Whether the saved chart already matches the edited one: a save whose
 * answer was lost still went through.
 */
export function sameChart(data: SeatingChart, layout: Layout) {
  return sameLayout(layoutOf(data), layout)
}

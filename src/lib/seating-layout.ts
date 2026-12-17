// A seating chart's geometry: tables on a grid 7 cells wide and up to 12
// deep (row 0 at the front of the room), the seats at each table, who sits
// where, and the pairs of students kept apart. Pure functions only, and no
// imports, so `npm test` runs its tests (seating-layout.test.ts) straight
// from the TypeScript.
//
// The server knows only each table's rectangle and number of seats. Which
// cell each seat number is in is decided here, and must never change, or
// students already seated would move (see docs/seating-chart.md): seats are
// numbered in reading order (row by row, left to right) of the table before
// it's turned, and turning a table turns its seats with it. The kidney
// table skips the teacher's spot:
//
//   0 1 2   ← curved side
//   3 T 4   ← T: the teacher's spot, inside the U (not a seat)

// 8 columns: the most that keeps phone seats about 40px wide or more, with
// no sideways scroll (the tap view drops empty columns, so most charts get
// bigger seats than that).
export const COLUMNS = 8
export const MAX_ROWS = 12

export type TableKind =
  'desk' | 'pair' | 'table4' | 'table6' | 'kidney' | 'custom'

/** Degrees clockwise. */
export type Rotation = 0 | 90 | 180 | 270

export type Cell = { row: number; col: number }

/** A table's size before it's turned, and its number of seats. */
export type Shape = { width: number; height: number; seatCount: number }

export type ChartTable = Shape & {
  id: string
  kind: TableKind
  /** The top-left cell it covers, as turned. */
  row: number
  col: number
  rotation: Rotation
}

/** One seat: a table and the seat's number at it. */
export type SeatSpot = { tableId: string; seat: number }

/** A student in a seat. */
export type Seating = SeatSpot & { studentId: string }

/** Two students kept apart, the smaller id first (see pairOf). */
export type Pair = readonly [string, string]

export type Layout = {
  tables: Array<ChartTable>
  seats: Array<Seating>
  keepApart: Array<Pair>
}

export const FIXED_SHAPES: Record<Exclude<TableKind, 'custom'>, Shape> = {
  desk: { width: 1, height: 1, seatCount: 1 },
  pair: { width: 2, height: 1, seatCount: 2 },
  table4: { width: 2, height: 2, seatCount: 4 },
  table6: { width: 3, height: 2, seatCount: 6 },
  kidney: { width: 3, height: 2, seatCount: 5 },
}

/** What a custom table may be, as the server checks it. */
export const CUSTOM_LIMITS = { minSeats: 2, maxSeats: 8, maxSide: 4 }

/** Whether a custom table of this size can hold this many seats. */
export function validCustom({ width, height, seatCount: seats }: Shape) {
  const { minSeats, maxSeats, maxSide } = CUSTOM_LIMITS
  return (
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    Number.isInteger(seats) &&
    seats >= minSeats &&
    seats <= maxSeats &&
    width >= 1 &&
    width <= maxSide &&
    height >= 1 &&
    height <= maxSide &&
    width * height >= seats
  )
}

/** A new, unturned table at the top-left corner; place it with placeTable. */
export function newTable(
  id: string,
  kind: TableKind,
  customShape?: Shape,
): ChartTable {
  const shape =
    kind === 'custom'
      ? (customShape ?? { width: 2, height: 1, seatCount: 2 })
      : FIXED_SHAPES[kind]
  return { id, kind, row: 0, col: 0, rotation: 0, ...shape }
}

// ---------- Cells ----------

const quarterTurned = (rotation: Rotation) =>
  rotation === 90 || rotation === 270

/** The table's size on the grid, as turned. */
export function footprint(
  t: Pick<ChartTable, 'width' | 'height' | 'rotation'>,
) {
  return quarterTurned(t.rotation)
    ? { width: t.height, height: t.width }
    : { width: t.width, height: t.height }
}

/** The seats' cells, in seat order, and the teacher's spot, in the shape. */
function shapeCells(t: ChartTable): {
  seats: Array<Cell>
  teacher: Cell | null
} {
  if (t.kind === 'kidney') {
    return {
      seats: [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 0, col: 2 },
        { row: 1, col: 0 },
        { row: 1, col: 2 },
      ],
      teacher: { row: 1, col: 1 },
    }
  }
  const seats: Array<Cell> = []
  for (let row = 0; row < t.height; row++) {
    for (let col = 0; col < t.width; col++) {
      if (seats.length < t.seatCount) seats.push({ row, col })
    }
  }
  return { seats, teacher: null }
}

/** A cell of the unturned shape, as turned, on the grid. */
function placeCell(t: ChartTable, { row: r, col: c }: Cell): Cell {
  const { width: w, height: h } = t
  const turned =
    t.rotation === 90
      ? { row: c, col: h - 1 - r }
      : t.rotation === 180
        ? { row: h - 1 - r, col: w - 1 - c }
        : t.rotation === 270
          ? { row: w - 1 - c, col: r }
          : { row: r, col: c }
  return { row: t.row + turned.row, col: t.col + turned.col }
}

/** Each seat's cell on the grid, by seat number. */
export function seatCells(t: ChartTable): Array<Cell> {
  return shapeCells(t).seats.map((cell) => placeCell(t, cell))
}

/** The kidney table's teacher spot on the grid; null for other tables. */
export function teacherCell(t: ChartTable): Cell | null {
  const { teacher } = shapeCells(t)
  return teacher ? placeCell(t, teacher) : null
}

/** Every cell the table covers. */
export function tableCells(t: ChartTable): Array<Cell> {
  const { width, height } = footprint(t)
  const cells: Array<Cell> = []
  for (let row = t.row; row < t.row + height; row++) {
    for (let col = t.col; col < t.col + width; col++) cells.push({ row, col })
  }
  return cells
}

/** How deep the chart is: one past the last row any table covers. */
export function rowsUsed(tables: ReadonlyArray<ChartTable>) {
  let rows = 0
  for (const t of tables) rows = Math.max(rows, t.row + footprint(t).height)
  return rows
}

// ---------- Placing tables ----------

/** Whether the table, as turned, is inside the grid. */
export function inGrid(t: ChartTable) {
  const { width, height } = footprint(t)
  return (
    t.row >= 0 &&
    t.col >= 0 &&
    t.col + width <= COLUMNS &&
    t.row + height <= MAX_ROWS
  )
}

/** Whether two tables share a cell. */
export function overlaps(a: ChartTable, b: ChartTable) {
  const fa = footprint(a)
  const fb = footprint(b)
  return (
    a.row < b.row + fb.height &&
    b.row < a.row + fa.height &&
    a.col < b.col + fb.width &&
    b.col < a.col + fa.width
  )
}

/** Whether t can be where it says: on the grid, over no other table. */
export function fits(tables: ReadonlyArray<ChartTable>, t: ChartTable) {
  return inGrid(t) && tables.every((o) => o.id === t.id || !overlaps(o, t))
}

/** The tables with t added, or null if it doesn't fit there. */
export function placeTable(tables: Array<ChartTable>, t: ChartTable) {
  return fits(tables, t) ? [...tables, t] : null
}

/** The tables with one moved so its top-left is at `to`, or null. */
export function moveTable(tables: Array<ChartTable>, id: string, to: Cell) {
  return replaceTable(tables, id, (t) => ({ ...t, row: to.row, col: to.col }))
}

/**
 * The tables with one turned a quarter clockwise, its top-left corner kept,
 * or null if turned it would go off the grid or over another table.
 */
export function rotateTable(tables: Array<ChartTable>, id: string) {
  return replaceTable(tables, id, (t) => ({
    ...t,
    rotation: ((t.rotation + 90) % 360) as Rotation,
  }))
}

function replaceTable(
  tables: Array<ChartTable>,
  id: string,
  change: (t: ChartTable) => ChartTable,
) {
  const current = tables.find((t) => t.id === id)
  if (!current) return null
  const next = change(current)
  if (!fits(tables, next)) return null
  return tables.map((t) => (t.id === id ? next : t))
}

/**
 * The first top-left cell where t fits, in reading order from `from`
 * (wrapping round to the top), or null if it fits nowhere.
 */
export function freeSpot(
  tables: ReadonlyArray<ChartTable>,
  t: ChartTable,
  from: Cell = { row: 0, col: 0 },
): Cell | null {
  const total = MAX_ROWS * COLUMNS
  const start = from.row * COLUMNS + from.col
  for (let i = 0; i < total; i++) {
    const n = (start + i) % total
    const cell = { row: Math.floor(n / COLUMNS), col: n % COLUMNS }
    if (fits(tables, { ...t, ...cell })) return cell
  }
  return null
}

/**
 * A copy of a table, with no one in it, in the next free spot after the
 * original (or anywhere). Null if there's no room.
 */
export function duplicateTable(
  tables: Array<ChartTable>,
  id: string,
  newId: string,
) {
  const original = tables.find((t) => t.id === id)
  if (!original) return null
  const copy = { ...original, id: newId }
  const spot = freeSpot(tables, copy, {
    row: original.row,
    col: original.col,
  })
  if (!spot) return null
  const table = { ...copy, ...spot }
  return { tables: [...tables, table], table }
}

/** The layout without a table; its students go back to Not seated. */
export function removeTable(layout: Layout, id: string): Layout {
  return {
    ...layout,
    tables: layout.tables.filter((t) => t.id !== id),
    seats: layout.seats.filter((s) => s.tableId !== id),
  }
}

// ---------- Seats ----------

export function spotKey({ tableId, seat }: SeatSpot) {
  return `${tableId}:${seat}`
}

/** Every seat on the chart with its cell, front to back, left to right. */
export function allSpots(tables: ReadonlyArray<ChartTable>) {
  const spots: Array<SeatSpot & Cell> = []
  for (const t of tables) {
    seatCells(t).forEach((cell, seat) =>
      spots.push({ tableId: t.id, seat, ...cell }),
    )
  }
  return spots.sort((a, b) => a.row - b.row || a.col - b.col)
}

/** Who sits in each seat, by spotKey. */
export function occupants(seats: ReadonlyArray<Seating>) {
  return new Map(seats.map((s) => [spotKey(s), s.studentId]))
}

/** Seats with no one in them, front to back, left to right. */
export function emptySpots(layout: Pick<Layout, 'tables' | 'seats'>) {
  const taken = occupants(layout.seats)
  return allSpots(layout.tables).filter((s) => !taken.has(spotKey(s)))
}

export function seatCount(tables: ReadonlyArray<ChartTable>) {
  return tables.reduce((n, t) => n + t.seatCount, 0)
}

/** Students on the roster without a seat, in roster order. */
export function unseated<TStudent extends { id: string }>(
  roster: ReadonlyArray<TStudent>,
  seats: ReadonlyArray<Seating>,
) {
  const seated = new Set(seats.map((s) => s.studentId))
  return roster.filter((s) => !seated.has(s.id))
}

/**
 * Seats a student. Whoever was in that seat swaps into the student's old
 * seat, or goes back to Not seated if the student had none.
 */
export function assignSeat(
  seats: ReadonlyArray<Seating>,
  studentId: string,
  to: SeatSpot,
): Array<Seating> {
  const from = seats.find((s) => s.studentId === studentId)
  const there = seats.find(
    (s) => s.tableId === to.tableId && s.seat === to.seat,
  )
  if (there?.studentId === studentId) return [...seats]
  const out: Array<Seating> = []
  for (const s of seats) {
    if (s.studentId === studentId) continue
    if (there && s.studentId === there.studentId) {
      if (from)
        out.push({
          studentId: s.studentId,
          tableId: from.tableId,
          seat: from.seat,
        })
      continue
    }
    out.push(s)
  }
  out.push({ studentId, tableId: to.tableId, seat: to.seat })
  return out
}

/** Takes a student out of their seat. */
export function unseat(seats: ReadonlyArray<Seating>, studentId: string) {
  return seats.filter((s) => s.studentId !== studentId)
}

/**
 * The layout as it applies to a roster: seats and pairs of students who left
 * the class are dropped, and so is anything that no longer matches a table
 * (a seat number it doesn't have, or a table that's gone).
 */
export function forRoster(
  layout: Layout,
  roster: ReadonlyArray<{ id: string }>,
): Layout {
  const ids = new Set(roster.map((s) => s.id))
  const seatsAt = new Map(layout.tables.map((t) => [t.id, t.seatCount]))
  const taken = new Set<string>()
  const seated = new Set<string>()
  const seats = layout.seats.filter((s) => {
    const key = spotKey(s)
    const count = seatsAt.get(s.tableId)
    const ok =
      ids.has(s.studentId) &&
      count !== undefined &&
      s.seat >= 0 &&
      s.seat < count &&
      !taken.has(key) &&
      !seated.has(s.studentId)
    if (ok) {
      taken.add(key)
      seated.add(s.studentId)
    }
    return ok
  })
  const keepApart = layout.keepApart.filter(
    ([a, b]) => ids.has(a) && ids.has(b),
  )
  return { tables: layout.tables, seats, keepApart }
}

// ---------- Keeping students apart ----------

/** A pair with the smaller id first, as the server stores it. */
export function pairOf(a: string, b: string): Pair {
  return a < b ? [a, b] : [b, a]
}

export function hasPair(pairs: ReadonlyArray<Pair>, a: string, b: string) {
  const [x, y] = pairOf(a, b)
  return pairs.some(([p, q]) => p === x && q === y)
}

/** Seat spots as cells, for telling whether two are close. */
function cellsBySpot(tables: ReadonlyArray<ChartTable>) {
  return new Map(allSpots(tables).map((s) => [spotKey(s), s]))
}

/**
 * Whether two seats are close: at the same table, or in cells that touch
 * by a side or a corner. In rows of single desks every desk is its own
 * table, so touching counts too.
 */
function close(cells: Map<string, SeatSpot & Cell>, a: SeatSpot, b: SeatSpot) {
  if (a.tableId === b.tableId) return true
  const ca = cells.get(spotKey(a))
  const cb = cells.get(spotKey(b))
  if (!ca || !cb) return false
  return Math.abs(ca.row - cb.row) <= 1 && Math.abs(ca.col - cb.col) <= 1
}

/** Keep-apart pairs who are both seated, close to each other. */
export function closePairs(layout: Layout): Array<Pair> {
  const cells = cellsBySpot(layout.tables)
  const seatOf = new Map(layout.seats.map((s) => [s.studentId, s]))
  return layout.keepApart.filter(([a, b]) => {
    const sa = seatOf.get(a)
    const sb = seatOf.get(b)
    return sa !== undefined && sb !== undefined && close(cells, sa, sb)
  })
}

// ---------- Filling empty seats ----------

/** Fills empty seats, front to back, with Not seated students in roster order. */
export function fillAZ(
  layout: Layout,
  roster: ReadonlyArray<{ id: string }>,
): Layout {
  const waiting = unseated(roster, layout.seats)
  const spots = emptySpots(layout)
  const seats = [...layout.seats]
  spots.forEach((spot, i) => {
    if (i < waiting.length) {
      seats.push({
        studentId: waiting[i].id,
        tableId: spot.tableId,
        seat: spot.seat,
      })
    }
  })
  return { ...layout, seats }
}

/** How many different deals Random tries, keeping the one with fewest pairs together. */
const RANDOM_TRIES = 40

/**
 * Fills empty seats with Not seated students at random, keeping keep-apart
 * pairs out of close seats when it can. random(max) is a whole number from
 * 0 up to max. Students already seated stay put. Returns the layout and the
 * pairs left close together (including any the teacher seated that way).
 */
export function fillRandom(
  layout: Layout,
  roster: ReadonlyArray<{ id: string }>,
  random: (max: number) => number,
): { layout: Layout; together: Array<Pair> } {
  const waiting = unseated(roster, layout.seats).map((s) => s.id)
  const spots = emptySpots(layout)
  if (waiting.length === 0 || spots.length === 0) {
    return { layout, together: closePairs(layout) }
  }
  const cells = cellsBySpot(layout.tables)
  const partners = new Map<string, Array<string>>()
  for (const [a, b] of layout.keepApart) {
    partners.set(a, [...(partners.get(a) ?? []), b])
    partners.set(b, [...(partners.get(b) ?? []), a])
  }

  let best: { layout: Layout; together: Array<Pair> } | null = null
  for (let attempt = 0; attempt < RANDOM_TRIES; attempt++) {
    // Most-constrained first: students with more partners pick first.
    const order = shuffle(waiting, random).sort(
      (a, b) => (partners.get(b)?.length ?? 0) - (partners.get(a)?.length ?? 0),
    )
    let open = shuffle(spots, random)
    const seats = [...layout.seats]
    const seatOf = new Map(seats.map((s) => [s.studentId, s]))
    for (const studentId of order) {
      if (open.length === 0) break
      const theirs = (partners.get(studentId) ?? [])
        .map((p) => seatOf.get(p))
        .filter((s): s is Seating => s !== undefined)
      const good = open.filter((spot) =>
        theirs.every((s) => !close(cells, spot, s)),
      )
      const pool = good.length > 0 ? good : open
      const spot = pool[random(pool.length)]
      open = open.filter((s) => s !== spot)
      const seated = { studentId, tableId: spot.tableId, seat: spot.seat }
      seats.push(seated)
      seatOf.set(studentId, seated)
    }
    const result = { ...layout, seats }
    const together = closePairs(result)
    if (!best || together.length < best.together.length) {
      best = { layout: result, together }
    }
    if (together.length === 0) break
  }
  return best ?? { layout, together: closePairs(layout) }
}

/** A shuffled copy (Fisher–Yates). */
function shuffle<T>(items: ReadonlyArray<T>, random: (max: number) => number) {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = random(i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

// ---------- The tap view ----------

/**
 * The grid without its completely empty rows and columns, keeping
 * everyone's place relative to each other: how many rows and columns are
 * left, and where each old row and column went. Rows and columns a table
 * covers are always kept, so tables keep their size.
 */
export function compactGrid(tables: ReadonlyArray<ChartTable>) {
  const usedRows = new Set<number>()
  const usedCols = new Set<number>()
  for (const t of tables) {
    for (const { row, col } of tableCells(t)) {
      usedRows.add(row)
      usedCols.add(col)
    }
  }
  const rowAt = new Map(
    [...usedRows].sort((a, b) => a - b).map((r, i) => [r, i]),
  )
  const colAt = new Map(
    [...usedCols].sort((a, b) => a - b).map((c, i) => [c, i]),
  )
  return {
    rows: rowAt.size,
    cols: colAt.size,
    cell: ({ row, col }: Cell): Cell => ({
      row: rowAt.get(row) ?? 0,
      col: colAt.get(col) ?? 0,
    }),
  }
}

/**
 * A cell as seen with the chart turned half round (front of the room at
 * the bottom), in a grid of rows × cols.
 */
export function flipCell({ row, col }: Cell, rows: number, cols: number): Cell {
  return { row: rows - 1 - row, col: cols - 1 - col }
}

// ---------- Templates ----------

export type TemplateKind = 'rows' | 'pods' | 'u-shape' | 'blank'

/**
 * Tables for a new chart with enough seats for `students` (as many as fit,
 * past what the grid holds). newId makes each table's id.
 */
export function makeTemplate(
  kind: TemplateKind,
  students: number,
  newId: () => string,
): Array<ChartTable> {
  const n = Math.max(1, students)
  const desk = (row: number, col: number) => ({
    ...newTable(newId(), 'desk'),
    row,
    col,
  })
  switch (kind) {
    case 'rows': {
      // Six desks a row, in pairs, with two aisles.
      const cols = [0, 1, 3, 4, 6, 7]
      const tables: Array<ChartTable> = []
      for (let i = 0; i < n && i < cols.length * MAX_ROWS; i++) {
        tables.push(desk(Math.floor(i / cols.length), cols[i % cols.length]))
      }
      return tables
    }
    case 'pods': {
      // The roomiest layout that seats everyone: two pods a row, then three,
      // aisles between them and a row between rows; then no rows between.
      const pods = Math.ceil(n / 4)
      const layouts = [
        { cols: [1, 5], step: 3 },
        { cols: [0, 3, 6], step: 3 },
        { cols: [0, 3, 6], step: 2 },
      ]
      const capacity = (l: { cols: Array<number>; step: number }) =>
        l.cols.length * Math.floor((MAX_ROWS - 2) / l.step + 1)
      const chosen =
        layouts.find((l) => capacity(l) >= pods) ?? layouts[layouts.length - 1]
      const tables: Array<ChartTable> = []
      for (let i = 0; i < pods && i < capacity(chosen); i++) {
        tables.push({
          ...newTable(newId(), 'table4'),
          row: Math.floor(i / chosen.cols.length) * chosen.step,
          col: chosen.cols[i % chosen.cols.length],
        })
      }
      return tables
    }
    case 'u-shape': {
      // Desks down both sides and across the back, open to the front. A
      // second, inner U when one isn't enough.
      const tables: Array<ChartTable> = []
      const back = COLUMNS - 2
      const depth = Math.min(MAX_ROWS, Math.max(3, Math.ceil((n - back) / 2)))
      for (let row = 0; row < depth; row++) tables.push(desk(row, 0))
      for (let col = 1; col < COLUMNS - 1; col++)
        tables.push(desk(depth - 1, col))
      for (let row = 0; row < depth; row++) tables.push(desk(row, COLUMNS - 1))
      const left = n - tables.length
      if (left > 0) {
        // Columns 2 and 5, with 3 and 4 across its back.
        const innerBack = COLUMNS - 6
        const inner = Math.min(
          MAX_ROWS - 2,
          Math.max(1, Math.ceil((left - innerBack) / 2)),
        )
        for (let row = 0; row < inner; row++) tables.push(desk(row, 2))
        for (let col = 3; col < COLUMNS - 3; col++)
          tables.push(desk(inner - 1, col))
        for (let row = 0; row < inner; row++)
          tables.push(desk(row, COLUMNS - 3))
      }
      return tables
    }
    case 'blank':
      return []
  }
}

// ---------- Comparing ----------

/** Whether two layouts are the same: tables in order, seats, pairs. */
export function sameLayout(a: Layout, b: Layout) {
  if (a.tables.length !== b.tables.length) return false
  const sameTables = a.tables.every((t, i) => {
    const u = b.tables[i]
    return (
      t.id === u.id &&
      t.kind === u.kind &&
      t.row === u.row &&
      t.col === u.col &&
      t.rotation === u.rotation &&
      t.width === u.width &&
      t.height === u.height &&
      t.seatCount === u.seatCount
    )
  })
  const seatsOf = (l: Layout) =>
    new Set(l.seats.map((s) => `${s.studentId}|${spotKey(s)}`))
  const pairsOf = (l: Layout) =>
    new Set(l.keepApart.map(([x, y]) => pairOf(x, y).join('|')))
  return (
    sameTables &&
    sameSet(seatsOf(a), seatsOf(b)) &&
    sameSet(pairsOf(a), pairsOf(b))
  )
}

function sameSet(a: Set<string>, b: Set<string>) {
  return a.size === b.size && [...a].every((x) => b.has(x))
}

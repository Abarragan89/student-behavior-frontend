// Run with `npm test` (Node's own test runner, straight from TypeScript).
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  COLUMNS,
  MAX_ROWS,
  allSpots,
  assignSeat,
  closePairs,
  compactGrid,
  duplicateTable,
  emptySpots,
  fillAZ,
  fillRandom,
  fits,
  flipCell,
  footprint,
  forRoster,
  freeSpot,
  makeTemplate,
  moveTable,
  newTable,
  pairOf,
  placeTable,
  removeTable,
  rotateTable,
  sameLayout,
  seatCells,
  seatCount,
  tableCells,
  teacherCell,
  unseat,
  unseated,
  validCustom,
} from './seating-layout.ts'
import type {
  ChartTable,
  Layout,
  Rotation,
  Seating,
  TableKind,
} from './seating-layout.ts'

let nextId = 0
const id = () => `t${++nextId}`

function at(
  kind: TableKind,
  row: number,
  col: number,
  rotation: Rotation = 0,
): ChartTable {
  return { ...newTable(id(), kind), row, col, rotation }
}

function layoutOf(
  tables: Array<ChartTable>,
  seats: Array<Seating> = [],
): Layout {
  return { tables, seats, keepApart: [] }
}

/** A seeded random(max), so the tests are repeatable. */
function seeded(seed: number) {
  let s = seed
  return (max: number) => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s % max
  }
}

const roster = (...ids: Array<string>) => ids.map((i) => ({ id: i }))

describe('seats', () => {
  it('numbers seats in reading order', () => {
    const pod = at('table4', 2, 3)
    assert.deepEqual(seatCells(pod), [
      { row: 2, col: 3 },
      { row: 2, col: 4 },
      { row: 3, col: 3 },
      { row: 3, col: 4 },
    ])
  })

  it('puts the kidney table’s seats round the teacher’s spot', () => {
    const kidney = at('kidney', 0, 0)
    assert.deepEqual(seatCells(kidney), [
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
      { row: 1, col: 0 },
      { row: 1, col: 2 },
    ])
    assert.deepEqual(teacherCell(kidney), { row: 1, col: 1 })
    assert.equal(teacherCell(at('table6', 0, 0)), null)
  })

  it('turns seats with the table', () => {
    // A pair turned a quarter clockwise stands on end: seat 0 on top.
    const pair = at('pair', 0, 0, 90)
    assert.deepEqual(footprint(pair), { width: 1, height: 2 })
    assert.deepEqual(seatCells(pair), [
      { row: 0, col: 0 },
      { row: 1, col: 0 },
    ])
    // Half round, seat 0 is on the right.
    assert.deepEqual(seatCells(at('pair', 0, 0, 180)), [
      { row: 0, col: 1 },
      { row: 0, col: 0 },
    ])
    // The kidney's U turns too: turned a quarter, the teacher's spot is on
    // the left, inside the U.
    const kidney = at('kidney', 0, 0, 90)
    assert.deepEqual(footprint(kidney), { width: 2, height: 3 })
    assert.deepEqual(teacherCell(kidney), { row: 1, col: 0 })
    assert.deepEqual(seatCells(kidney), [
      { row: 0, col: 1 },
      { row: 1, col: 1 },
      { row: 2, col: 1 },
      { row: 0, col: 0 },
      { row: 2, col: 0 },
    ])
    assert.deepEqual(teacherCell(at('kidney', 0, 0, 270)), { row: 1, col: 1 })
  })

  it('fills a custom table’s cells in order, leaving the rest as table top', () => {
    const t = {
      ...newTable(id(), 'custom', { width: 3, height: 2, seatCount: 4 }),
    }
    assert.deepEqual(seatCells(t), [
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
      { row: 1, col: 0 },
    ])
  })

  it('checks custom table sizes like the server', () => {
    assert.ok(validCustom({ width: 1, height: 2, seatCount: 2 }))
    assert.ok(validCustom({ width: 4, height: 2, seatCount: 8 }))
    assert.ok(!validCustom({ width: 2, height: 2, seatCount: 1 }))
    assert.ok(!validCustom({ width: 4, height: 4, seatCount: 9 }))
    assert.ok(!validCustom({ width: 5, height: 1, seatCount: 3 }))
    assert.ok(!validCustom({ width: 1, height: 3, seatCount: 4 }))
  })
})

describe('placing and colliding', () => {
  it('keeps tables on the grid', () => {
    assert.ok(fits([], at('desk', MAX_ROWS - 1, COLUMNS - 1)))
    assert.ok(fits([], at('table6', 0, COLUMNS - 3)))
    assert.ok(!fits([], at('table6', 0, COLUMNS - 2)))
    assert.ok(!fits([], at('table4', MAX_ROWS - 1, 0)))
    assert.ok(!fits([], at('desk', -1, 0)))
  })

  it('never overlaps tables, but lets them touch', () => {
    const pod = at('table4', 0, 0)
    assert.equal(placeTable([pod], at('table4', 1, 1)), null)
    assert.equal(placeTable([pod], at('desk', 1, 1)), null)
    assert.equal(placeTable([pod], at('table4', 0, 2))?.length, 2)
    assert.equal(placeTable([pod], at('pair', 2, 0))?.length, 2)
  })

  it('moves a table only where it fits', () => {
    const a = at('table4', 0, 0)
    const b = at('desk', 0, 3)
    assert.equal(moveTable([a, b], a.id, { row: 0, col: 2 }), null)
    assert.equal(moveTable([a, b], a.id, { row: 0, col: COLUMNS - 1 }), null)
    const moved = moveTable([a, b], a.id, { row: 3, col: 5 })
    assert.deepEqual(
      moved?.find((t) => t.id === a.id),
      { ...a, row: 3, col: 5 },
    )
    // Moving onto part of its own old place is fine.
    assert.ok(moveTable([a, b], a.id, { row: 1, col: 1 }))
  })

  it('finds a free spot for a copy, after the original', () => {
    const pod = at('table4', 0, 0)
    const copy = duplicateTable([pod], pod.id, 'copy')
    assert.deepEqual(copy?.table, { ...pod, id: 'copy', row: 0, col: 2 })
    // A full grid has no room.
    const full = Array.from({ length: MAX_ROWS * COLUMNS }, (_, i) =>
      at('desk', Math.floor(i / COLUMNS), i % COLUMNS),
    )
    assert.equal(duplicateTable(full, full[0].id, 'x'), null)
    assert.equal(freeSpot(full, at('desk', 0, 0)), null)
  })

  it('frees a removed table’s seats', () => {
    const pod = at('table4', 0, 0)
    const desk = at('desk', 0, 3)
    const layout = layoutOf(
      [pod, desk],
      [
        { studentId: 'ava', tableId: pod.id, seat: 1 },
        { studentId: 'ben', tableId: desk.id, seat: 0 },
      ],
    )
    const after = removeTable(layout, pod.id)
    assert.deepEqual(after.tables, [desk])
    assert.deepEqual(
      after.seats.map((s) => s.studentId),
      ['ben'],
    )
  })
})

describe('rotation limits', () => {
  it('turns a table a quarter, keeping its top-left corner', () => {
    const t = at('table6', 0, 0)
    const tablesAfter = rotateTable([t], t.id)
    assert.ok(tablesAfter)
    const [turned] = tablesAfter
    assert.equal(turned.rotation, 90)
    assert.deepEqual([turned.row, turned.col], [0, 0])
    assert.deepEqual(footprint(turned), { width: 2, height: 3 })
    // Four turns come back round.
    let tables: Array<ChartTable> | null = [t]
    for (let i = 0; i < 4; i++) tables = tables && rotateTable(tables, t.id)
    assert.equal(tables?.[0].rotation, 0)
  })

  it('won’t turn a table off the grid', () => {
    // Turned, a table of 6 is 3 deep: not at the bottom two rows.
    const low = at('table6', MAX_ROWS - 2, 0)
    assert.equal(rotateTable([low], low.id), null)
    // A table of 6 standing on end in the last two columns can't lie down.
    const edge = at('table6', 0, COLUMNS - 2, 90)
    assert.equal(rotateTable([edge], edge.id), null)
  })

  it('won’t turn a table onto another', () => {
    const pair = at('pair', 0, 0)
    const below = at('desk', 1, 0)
    assert.equal(rotateTable([pair, below], pair.id), null)
    const beside = at('desk', 0, 2)
    assert.ok(rotateTable([pair, beside], pair.id))
  })
})

describe('compacting the tap view', () => {
  it('drops empty rows and columns, keeping places in order', () => {
    const a = at('desk', 1, 1)
    const b = at('pair', 4, 5)
    const grid = compactGrid([a, b])
    assert.deepEqual([grid.rows, grid.cols], [2, 3])
    assert.deepEqual(grid.cell(a), { row: 0, col: 0 })
    assert.deepEqual(grid.cell(b), { row: 1, col: 1 })
    assert.deepEqual(grid.cell({ row: 4, col: 6 }), { row: 1, col: 2 })
  })

  it('keeps rows and columns a table covers, even with no seat in them', () => {
    // The kidney's teacher spot is in column 1; a turned pair covers 2 rows.
    const kidney = at('kidney', 0, 0)
    const pair = at('pair', 5, 6, 90)
    const grid = compactGrid([kidney, pair])
    assert.deepEqual([grid.rows, grid.cols], [4, 4])
  })

  it('keeps a full 8-column, 40-student room 8 columns wide', () => {
    const tables = Array.from({ length: 40 }, (_, i) =>
      at('desk', Math.floor(i / COLUMNS), i % COLUMNS),
    )
    const grid = compactGrid(tables)
    assert.deepEqual([grid.rows, grid.cols], [5, 8])
    // The Rows template's aisles are empty all the way down, so they go.
    assert.equal(compactGrid(makeTemplate('rows', 35, id)).cols, 6)
  })

  it('flips the view half round', () => {
    assert.deepEqual(flipCell({ row: 0, col: 0 }, 3, 7), { row: 2, col: 6 })
    assert.deepEqual(flipCell({ row: 2, col: 3 }, 3, 7), { row: 0, col: 3 })
  })
})

describe('templates', () => {
  for (const kind of ['rows', 'pods', 'u-shape'] as const) {
    for (const students of [1, 12, 24, 29, 35, 40]) {
      it(`${kind} seats ${students} students on the grid`, () => {
        const tables = makeTemplate(kind, students, id)
        assert.ok(seatCount(tables) >= students, `${seatCount(tables)} seats`)
        tables.forEach((t) =>
          assert.ok(fits(tables, t), `${t.kind} at ${t.row},${t.col}`),
        )
      })
    }
  }

  it('lays out full rows the same on both sides', () => {
    // Class sizes that fill each template's last row (a part row is ragged,
    // like the back row of a real room).
    const full = { rows: [12, 36], pods: [8, 24, 36], 'u-shape': [12, 24, 35] }
    for (const kind of ['rows', 'pods', 'u-shape'] as const) {
      for (const students of full[kind]) {
        const tables = makeTemplate(kind, students, id)
        const cells = new Set(
          tables.flatMap((t) => tableCells(t).map((c) => `${c.row},${c.col}`)),
        )
        for (const key of cells) {
          const [row, col] = key.split(',').map(Number)
          assert.ok(
            cells.has(`${row},${COLUMNS - 1 - col}`),
            `${kind} for ${students}: ${key} has no mirror`,
          )
        }
      }
    }
  })

  it('fills what fits when the room is too small', () => {
    const tables = makeTemplate('u-shape', 80, id)
    assert.ok(seatCount(tables) < 80)
    tables.forEach((t) => assert.ok(fits(tables, t)))
  })

  it('makes nothing for Blank', () => {
    assert.deepEqual(makeTemplate('blank', 30, id), [])
  })
})

describe('seating students', () => {
  const pod = at('table4', 0, 0)

  it('swaps two students when one is dragged onto the other', () => {
    const seats: Array<Seating> = [
      { studentId: 'ava', tableId: pod.id, seat: 0 },
      { studentId: 'ben', tableId: pod.id, seat: 1 },
    ]
    const after = assignSeat(seats, 'ava', { tableId: pod.id, seat: 1 })
    assert.deepEqual(after.map((s) => [s.studentId, s.seat]).sort(), [
      ['ava', 1],
      ['ben', 0],
    ])
  })

  it('sends the one sitting there to Not seated when the newcomer had no seat', () => {
    const seats: Array<Seating> = [
      { studentId: 'ben', tableId: pod.id, seat: 1 },
    ]
    const after = assignSeat(seats, 'cy', { tableId: pod.id, seat: 1 })
    assert.deepEqual(after, [{ studentId: 'cy', tableId: pod.id, seat: 1 }])
    assert.deepEqual(unseat(after, 'cy'), [])
  })

  it('fills empty seats A–Z, front to back', () => {
    const back = at('pair', 2, 0)
    const front = at('pair', 0, 0)
    const layout = layoutOf(
      [back, front],
      [{ studentId: 'b', tableId: front.id, seat: 0 }],
    )
    const filled = fillAZ(layout, roster('a', 'b', 'c', 'd', 'e'))
    const where = (s: string) => filled.seats.find((x) => x.studentId === s)
    assert.deepEqual(where('a'), { studentId: 'a', tableId: front.id, seat: 1 })
    assert.deepEqual(where('c'), { studentId: 'c', tableId: back.id, seat: 0 })
    assert.deepEqual(where('d'), { studentId: 'd', tableId: back.id, seat: 1 })
    assert.equal(where('e'), undefined)
    assert.equal(emptySpots(filled).length, 0)
  })
})

describe('random fill with keep-apart pairs', () => {
  it('keeps pairs at different tables when there’s room', () => {
    const tables = [
      at('table4', 0, 0),
      at('table4', 0, 3),
      at('table4', 3, 0),
      at('table4', 3, 3),
    ]
    const ids = Array.from({ length: 16 }, (_, i) => `s${i}`)
    const keepApart = [
      pairOf('s0', 's1'),
      pairOf('s2', 's3'),
      pairOf('s0', 's2'),
      pairOf('s4', 's5'),
    ]
    for (let seed = 1; seed <= 25; seed++) {
      const { layout, together } = fillRandom(
        { tables, seats: [], keepApart },
        roster(...ids),
        seeded(seed),
      )
      assert.equal(layout.seats.length, 16)
      assert.deepEqual(together, [], `seed ${seed}`)
      assert.deepEqual(closePairs(layout), [])
    }
  })

  it('counts desks that touch as together', () => {
    const a = at('desk', 0, 0)
    const b = at('desk', 1, 1)
    const layout: Layout = {
      tables: [a, b],
      seats: [
        { studentId: 'x', tableId: a.id, seat: 0 },
        { studentId: 'y', tableId: b.id, seat: 0 },
      ],
      keepApart: [pairOf('x', 'y')],
    }
    assert.equal(closePairs(layout).length, 1)
  })

  it('seats everyone anyway when it can’t, and says who’s together', () => {
    const pair = at('pair', 0, 0)
    const { layout, together } = fillRandom(
      { tables: [pair], seats: [], keepApart: [pairOf('x', 'y')] },
      roster('x', 'y'),
      seeded(7),
    )
    assert.equal(layout.seats.length, 2)
    assert.deepEqual(together, [pairOf('x', 'y')])
  })

  it('leaves students already seated where they are', () => {
    const pod = at('table4', 0, 0)
    const seats = [{ studentId: 'kept', tableId: pod.id, seat: 2 }]
    const { layout } = fillRandom(
      layoutOf([pod], seats),
      roster('kept', 'a', 'b'),
      seeded(3),
    )
    assert.deepEqual(
      layout.seats.find((s) => s.studentId === 'kept'),
      seats[0],
    )
    assert.equal(layout.seats.length, 3)
  })
})

describe('roster changes', () => {
  const pod = at('table4', 0, 0)
  const layout: Layout = {
    tables: [pod],
    seats: [
      { studentId: 'ava', tableId: pod.id, seat: 0 },
      { studentId: 'gone', tableId: pod.id, seat: 1 },
      // Left over from a table that's been removed, and a seat it lacks.
      { studentId: 'ben', tableId: 'old', seat: 0 },
      { studentId: 'cy', tableId: pod.id, seat: 9 },
    ],
    keepApart: [pairOf('ava', 'gone'), pairOf('ava', 'ben')],
  }

  it('drops seats and pairs of students who left', () => {
    const now = forRoster(layout, roster('ava', 'ben', 'cy', 'new'))
    assert.deepEqual(
      now.seats.map((s) => s.studentId),
      ['ava'],
    )
    assert.deepEqual(now.keepApart, [pairOf('ava', 'ben')])
  })

  it('shows new students, and freed ones, as Not seated', () => {
    const now = forRoster(layout, roster('ava', 'ben', 'cy', 'new'))
    assert.deepEqual(
      unseated(roster('ava', 'ben', 'cy', 'new'), now.seats).map((s) => s.id),
      ['ben', 'cy', 'new'],
    )
    assert.equal(emptySpots(now).length, 3)
  })
})

describe('comparing', () => {
  it('ignores seat and pair order, not table order', () => {
    const a = at('desk', 0, 0)
    const b = at('desk', 0, 1)
    const one: Layout = {
      tables: [a, b],
      seats: [
        { studentId: 'x', tableId: a.id, seat: 0 },
        { studentId: 'y', tableId: b.id, seat: 0 },
      ],
      keepApart: [pairOf('x', 'y')],
    }
    const two: Layout = {
      ...one,
      seats: [...one.seats].reverse(),
      keepApart: [['y', 'x']],
    }
    assert.ok(sameLayout(one, two))
    assert.ok(!sameLayout(one, { ...one, tables: [b, a] }))
    assert.ok(!sameLayout(one, { ...one, seats: one.seats.slice(1) }))
  })

  it('lists every seat front to back', () => {
    const back = at('pair', 1, 0)
    const front = at('desk', 0, 4)
    assert.deepEqual(
      allSpots([back, front]).map((s) => [s.row, s.col]),
      [
        [0, 4],
        [1, 0],
        [1, 1],
      ],
    )
  })
})

# Feature: Seating chart, a Seats view in the class roster

## Context

A class's students show as a grid of cards (`ClassRoster`), with a **Students | Groups** switch above it. Tapping a card opens the mark picker. Every mark is timestamped, waits in a queue when offline, and can be undone for 5 seconds.

Add a seating chart to each class as a third view: **Students | Seats | Groups**. In Seats, students sit where they sit in the room. Tapping a seat gives a mark exactly the way tapping a card does.

The Classes page, the lesson-plan presenter's class view and the sub link all render `ClassRoster`, so Seats appears in all three.

## Words

- **Groups** already means teams with team points (src/lib/groups.ts). Never use "group" for furniture.
- A chart is made of **tables**. A single desk is a 1-seat table.
- A **seat** is a cell at a table where one student sits.

## Before you write code

1. Read these files:
   - src/components/class-roster.tsx: the tabs, Select, Random, and opening the mark picker.
   - src/components/roster-toolbar.tsx: the tab switch and the one-line phone toolbar.
   - src/components/student-card.tsx: how a card looks, `MarkCounts`, and the wording of the card's accessible label.
   - src/hooks/useGiveMark.ts, src/components/mark-dialog.tsx and src/lib/mark-queue.ts: the only way marks are recorded.
   - src/lib/mark-source.tsx and src/lib/sub.ts: teacher data vs sub data. Copy how `useGroups` is done.
   - src/lib/groups.ts and src/components/groups/: the model for the save (whole layout + version, 409 when stale), the in-place editor, tap-to-pick, dnd-kit drag and the offline note.
   - src/lib/persist.ts: what's saved on the device (installed app only).
2. Reuse existing components, classes and patterns. Add no new colors, fonts, design tokens or one-off styles.
3. Don't add a second way to record marks. A seat calls `openMarks({ kind: 'student', student })`, the same call a card makes.
4. Both halves are built (2026-12-16, not yet committed): the backend (see Data below) and the frontend (see Frontend pieces). Deploy the backend before the frontend, because the backend answers unknown JSON fields with a 400, and an older backend has no seating routes (the Seats tab would say it couldn't load the chart).

## The Seats tab

### The switch

- `RosterView` becomes `'students' | 'seats' | 'groups'`, and the tabs read **Students | Seats | Groups**.
- Phone toolbar room:
  - Below `sm`, the speaker button (`SoundButton`) leaves the toolbar. It moves into the mark picker's header, beside the student's name. `ResponsiveDialog` (src/components/responsive-dialogue.tsx) gets an optional header slot for it.
  - On larger screens the toolbar doesn't change.
  - At 360px that still wasn't enough, so on phones only the tabs' padding is px-1.5 (was px-2.5), the gap between the tabs and the buttons is 4px, and the Select link's padding is px-1.5. That leaves about 10px spare at 360px. Larger screens are unchanged.
- The toolbar on Seats is the same as on Students:
  - **Select**: tap seats to pick students, then Mark N or Print, like the cards.
  - **Random**: picks a student, as it does on the cards.
  - **Flip** and **Edit** are in the chart's front bar, not the toolbar.
- Remember the open tab per class on this device:
  - Stored in localStorage under `tff:roster` with class ids only, the last 60 classes (src/lib/roster-prefs.ts). This replaces the in-memory `lastView`, so Students and Groups are remembered too.
  - A chart is saved from the Seats tab, so the device that saves it is on Seats afterwards.
  - On the sub link it's kept in memory only. Nothing is saved on a sub's device.

### No chart yet

- Seats shows an empty state like Groups' "No groups yet": "No seating chart yet" and a **Make a seating chart** button.
  - Teachers and co-teachers with Classes: Edit see the button. Offline it's disabled, with `OfflineNote`.
  - Read-only co-teachers and subs see "This class has no seating chart."
- Select is hidden on this empty tab. Random still works.

### Layout (never scrolls sideways)

- Remove rows and columns that are completely empty, keeping everyone's relative position.
- Use a CSS grid where columns share the width equally:
  - On wide screens, cap the column width and center the chart.
  - On phones, use a 2px gap. The grid is 8 columns wide (it was 7; a teacher asked for one more). A chart that really uses all 8 has seats about 39px wide at 360px, 41px at 375px, 43px at 390px and 48px at 430px, all 56px deep, so they're taller than 44px but narrower. Most charts use fewer: empty columns are dropped, so a layout with aisles (Rows, Pods) shows 6 columns. Mis-taps are caught before a mark is given, because the mark picker's title is the student's full name.
  - Names get as much of the seat as possible on phones: no side padding inside a seat card, and the first name is 11px with letters 0.025em closer (`seatNameClass`; 14px and normal spacing from `sm`). 11px is Apple's smallest recommended size; the counts under the name are already 10px. Not `tracking-tight`: this theme's `--tracking-normal` is the keyword `normal`, so the theme's tracking utilities compute to an invalid `calc()` and do nothing.
  - With 40 common first names at 375px: a full 8-across chart shows 25 in full (10 at the original 12px with padding), and a 7-across chart 32 (20 before). Longer names end in "…". 10px would fit a few more but is as small as the counts; it was ruled out.
  - Give rows a fixed height (about 56px on phones, taller from `sm`) so a seat fits a name, an initial and the counts.
- Draw each table as one muted, rounded block behind its cells. The gaps inside a table are filled and the gaps between tables aren't, so tables read as tables even when they touch.
- Check the chart in the presenter's class layer too, since its padding differs.

### Front of room and Flip

- A **Front of room** bar sits on the chart's front edge.
  - **Flip** is on its left.
  - **Edit** is on its right, only for people with Edit, and disabled offline.
- Flip puts the front at the bottom, for teachers who stand at the front.
  - Reverse the row and column order instead of rotating with CSS, so names stay upright.
  - Remember it per class on this device. On the sub link, keep it in memory only.

### A seat

- It looks like a small `StudentCard`: same border, card background, hover, press and focus styles, and the same tick in Select mode.
- First name, cut off with "…" if it doesn't fit.
- When two students in the class share a first name, add the last initial on a small second line. (The cards show "Sam L." on one line, but on a narrow seat the "…" could cut off the initial.)
- Today's counts as `MarkCounts` ("+2 −1"), or nothing when there are none. The + and − signs carry the meaning, not only the color.
  - The seat's border is the card's ring (added 2026-12-16, at the teacher's request). Once there are marks today, the 2px border is green for the share that were positive and red for the rest, clockwise from the top, with the ring's small gap where they meet (`ringShares` in student-card.tsx, shared with `MarkRing`). With no marks yet it's the normal black card border. A picked seat in Select mode shows the blue pick border instead. The shares slide when a mark is given or undone.
  - It's drawn with a conic gradient on the border (`.seat-ring` in styles.css, with `@property` so it animates), so the split is by angle from the seat's center: on a seat that isn't square, a share of the border's length is close to, but not exactly, the share of marks.
  - The app stores counts per day, not a list of recent marks, so "last 3 marks" would need a new API. It's left out.
- The accessible label uses the card's wording: "Ava Adams, 2 positive, 1 negative today. Give a mark".
- Empty seats and the kidney table's teacher spot are drawn but aren't buttons.

### Not seated

Under the chart, list the students on the roster who have no seat (new students, or more students than seats) as small chips that can be tapped. That way anyone can get a mark from this tab. People with Edit also get a **Seat them** link.

### Marking

- Tapping a seat opens the same mark picker as a card (full name as the title).
- It uses the same `useGiveMark`, queue, timestamps and offline behavior, with the same 5-second Undo toast and Add note.
- A read-only co-teacher who taps a seat gets the student's page, as with a card.
- In the presenter, `pageLinks` stays off, as it is now.

## Editor

- It opens in place in the Seats tab, like `GroupEditor`.
  - The toolbar is replaced by an **Edit seating chart** bar with Cancel and Save.
  - Nothing is saved until Save. Cancel asks first when anything changed (an AlertDialog, as in GroupEditor).
- It shows the full 8-column grid (no rows or columns removed), with the front edge marked. It follows this device's Flip setting.
- It has two steps, switched with the same segmented control style as the roster tabs: **Room** (arrange tables) and **Students** (seat students). On a phone, a tap can't both pick a table and assign a seat, so the steps keep taps clear.

### Starting

- **Make a seating chart** opens the editor on a choice of layouts, shown in place (not a sheet): Rows, Pods of 4, U-shape, Blank. Each card has a small preview sized for the class and its seat count ("· 3 short" when the grid can't hold everyone).
- A template places enough empty seats for the roster, up to the 8 × 12 limit, the same on both sides of the room (a part-filled back row is ragged, like a real one):
  - Rows: 6 desks a row in pairs, with two aisles.
  - Pods of 4: the roomiest arrangement that fits (2 pods a row with gap rows, then 3 a row with aisles between, then no gap rows).
  - U-shape: desks down both sides and across the back, plus an inner U (in the 3rd and 6th columns, open to the front) when one isn't enough.
- A layout is only a starting point. Picking one (Blank too) opens the **Room** step, so the teacher can make it match the room before seating anyone:
  - A note above the table types says so: "Pods of 4 is only a starting point. Make it match your room: tap a table to move, turn, copy or remove it…". Blank's note says "Add the tables in your room." Focus moves to the note, since the card that was tapped is gone.
  - **Next: seat the class** under the grid (once there's a table) opens the Students step and scrolls its tabs into view. Everyone is in Not seated there, with the Fill buttons ready.
  - The picker's own line says the same: "It's only a starting point: next you can move, turn, add or remove tables."
- **Start over with a layout** (under the Room grid) asks first, then shows the layouts again, with **Back to the chart** to change nothing. Picking one replaces the tables and unseats everyone; keep-apart pairs stay.

### Tables

| Type         | Size (wide × deep) | Seats                      |
| ------------ | ------------------ | -------------------------- |
| Desk         | 1×1                | 1                          |
| Pair         | 2×1                | 2                          |
| Table of 4   | 2×2                | 4                          |
| Table of 6   | 3×2                | 6                          |
| Kidney table | 3×2                | 5, plus the teacher's spot |
| Custom       | the teacher picks  | 2–8                        |

The kidney table before it's rotated:

```
S S S   ← curved side
S T S   ← T: the teacher's spot, inside the U (not a seat)
```

- **Custom**: the teacher picks the number of seats (2–8) and a width and depth (each 1–4) with at least that many cells. Seats fill the cells row by row. Any leftover cells are plain table top.
- **Turn**: turns the table 90° clockwise each time.
  - Width and depth swap, and the seats and the teacher's spot turn with the table.
  - The top-left corner stays where it is.
  - A rotation is refused (with a short message, and nothing moves) if it would go past column 8 or row 12, or overlap another table.
- Tables snap to whole cells. They never overlap, and never go past 8 columns or 12 rows.

### Room step

- The grid shows the rows in use plus 2 (at least 5, at most 12), so there's always room to add a table below.
- A palette of table types sits above the grid on every screen: Desk, Pair, Table of 4, Table of 6, Kidney, Custom. On phones it scrolls sideways. (Built in place of the planned touch-only "Add table" sheet: one tap fewer, and the same on every screen.)
- Tap a type, then tap the cell for its top-left corner. While placing, every cell is a button; cells where it can't fit are dimmed and skipped by Tab. A bar stuck to the bottom of the screen says what to do and has Cancel. Escape cancels too.
- With a mouse (or a long press on touch), a type or a table can also be dragged onto the grid with dnd-kit. An outline shows where it will land: blue where it fits, red where it can't go.
- Tap a table to pick it. The bottom bar then has:
  - **Move**: tap Move, then tap a cell (or just drag the table).
  - **Turn**.
  - **Copy**: placed in the next free spot within the rows shown, or a message if there's none.
  - **Remove**: its students go back to Not seated.
- Seats show who sits in them (first name, plus the last initial when two share it), so the room can be rearranged without losing track.

### Students step

- A **Not seated** tray, using GroupEditor's chip and DropZone patterns.
- Tap to pick one student (in the tray or in a seat), then tap a seat:
  - Tapping an empty seat seats them.
  - Tapping an occupied seat swaps the two students. If the picked student had no seat, the other goes to Not seated.
  - A bar stuck to the bottom says "Ava: tap a seat", with **Unseat** (for a seated student) and Cancel.
- Dragging works too, with the same `SENSOR_OPTIONS` as GroupEditor (a short hold on touch). Dropping on the tray unseats.
- **Fill empty seats** fills only empty seats, from Not seated. Students already seated stay put.
  - **A–Z** uses roster order, front to back.
  - **Random** uses `crypto` randomness, like `makeRandomGroups`.
- **Unseat everyone** sends the whole class back to Not seated (for a fresh Random).
- **Keep apart**: a list of pairs, each with a remove button, and **Add pair** (pick two students).
  - "Apart" means not at the same table and not in cells that touch, by side or corner. (In Rows, every desk is its own table, so "not at the same table" alone would do nothing.)
  - Random fill keeps pairs apart. If it can't, it seats everyone anyway and says which pair it couldn't keep apart.
  - Seating a pair together by hand shows a warning but isn't blocked: a line under the grid, a warning sign on both seats and on the pair in the list.
- When there are more students than seats, "3 students won't have a seat" shows next to the Room | Students switch.

### Saving and offline

- Save the whole chart in one PUT, with the version the edit started from.
- On a 409, refetch. If the saved chart already matches the draft (the save went through but its answer was lost), finish. Otherwise offer to reload. This is the same as groups (`sameLayout`).
- Save with nothing changed just closes the editor. Saving with every table removed asks first ("Remove the seating chart?"), since that removes the chart and its keep-apart pairs.
- Editing needs a connection, as with groups. Offline, Edit and Save are disabled, with `OfflineNote` ("save the seating chart").
- The chart can be read offline: add it to persist.ts (installed app only).

## Roster changes

- New students show in Not seated, both in the tap view and in the editor's tray. The Students tab is unchanged.
- When a student is removed from the class:
  - Their seat empties and any keep-apart pair with them is deleted, by backend foreign-key cascades.
  - The frontend also skips any seat or pair whose student isn't on the roster it has (`forRoster`, as `groupMembers` does), so a cached chart never shows a removed student.
  - Removing a student refetches the class's chart, and deleting a class forgets its cached chart (src/lib/students.ts, src/lib/classroom.ts).

## Data (backend: student-behavior-go-backend) — built

Built 2026-12-16, uncommitted: package `internal/seating`, migration 000050, the sub route, and the export. Deploy it before the frontend.

### Tables (migration 000050)

- `seating_charts`: one row per class with a chart. `classroom_id` (PK), `teacher_id`, `version` (bumped by every save), `updated_at`. FK (classroom_id, teacher_id) → classrooms, ON DELETE CASCADE.
- `seating_tables`: `id` (picked by the app), `classroom_id`, `kind`, `grid_row`, `grid_col`, `rotation`, `width`, `height`, `seat_count`, `position`.
  - Rewritten by every save.
  - CHECKs keep every table inside the grid as turned, and `seat_count ≤ width × height`.
- `seating_chart_seats`: `classroom_id`, `student_id`, `table_id`, `seat`.
  - PK (classroom_id, student_id): one seat per student.
  - UNIQUE (table_id, seat): one student per seat.
  - FK to classroom_students and to the table, both ON DELETE CASCADE.
- `seating_keep_apart`: `classroom_id`, `student_a`, `student_b`, with `student_a < student_b`. Both students FK → classroom_students, ON DELETE CASCADE.
- Nothing is encrypted: the chart holds only ids and positions. Student names stay encrypted in the students table. If tables ever get names, encrypt them like group names.

### What the server checks

- Each table has its own non-nil id, a known type, and a rotation of 0, 90, 180 or 270.
- Fixed types have fixed shapes (below). The app may leave out `width`, `height` and `seat_count` for them, or send the right ones.
- A custom table has 2–8 seats, a width and height of 1–4 each, and at least one cell per seat.
- Every table, as turned, sits inside 8 columns and 12 rows and overlaps no other table. The migration's CHECKs say the same (`grid_col` 0–7).
- Every seat is at a table in the same save, with a seat number that table has. One student per seat, one seat per student.
- A keep-apart pair is two different students. The server sorts each pair and drops repeats.
- Students who aren't on the class's roster are silently left out of seats and pairs, as with groups.
- An archived class can be read but not saved (404).

### The seat numbering contract

The server only knows each table's rectangle and how many seats it has. **The app decides which cell each seat number is in**, so this order must never change, or saved students would move:

- Seats are numbered in reading order (row by row, left to right) of the table **before it's turned**.
- Turning a table turns its seats with it.
- The kidney table skips the teacher's spot:
  ```
  0 1 2   ← curved side
  3 T 4   ← T: the teacher's spot (not a seat)
  ```
- A custom table's seats fill its cells in reading order. Seat _n_ is cell _n_, and the leftover cells are plain table top.

| `type`   | width × height | `seat_count` |
| -------- | -------------- | ------------ |
| `desk`   | 1 × 1          | 1            |
| `pair`   | 2 × 1          | 2            |
| `table4` | 2 × 2          | 4            |
| `table6` | 3 × 2          | 6            |
| `kidney` | 3 × 2          | 5            |
| `custom` | 1–4 × 1–4      | 2–8          |

### Endpoints

- `GET /classrooms/{id}/seating-chart` (Classes: View) answers:
  ```json
  {
    "version": 3,
    "tables": [
      {
        "id": "…",
        "type": "table4",
        "row": 1,
        "col": 2,
        "rotation": 0,
        "width": 2,
        "height": 2,
        "seat_count": 4
      }
    ],
    "seats": [{ "student_id": "…", "table_id": "…", "seat": 3 }],
    "keep_apart": [["…", "…"]]
  }
  ```
  - `row` and `col` are the table's top-left cell as turned, from 0. Row 0 is the front of the room.
  - `width` and `height` are the shape before turning.
  - With no chart, `tables`, `seats` and `keep_apart` are `[]` at version 0.
  - `keep_apart` is **left out** (not `[]`) for a co-teacher with Classes: View and for a school administrator. It's sent to the owner and to Classes: Edit.
- `PUT /classrooms/{id}/seating-chart` (Classes: Edit) takes `{ version, tables, seats, keep_apart }`. Each of the three lists is required; `[]` clears it.
  - It answers with the saved chart, as GET does.
  - 409: stale version.
  - 400: anything the checks above refuse, or an unknown field.
  - 404: someone else's class, or an archived one.
- `GET /sub/classrooms/{id}/seating-chart`: the same JSON, minus `keep_apart`. It uses the sub link's usual checks and expiry, and 404s for classes the link doesn't share.
- Rate limits match groups: GET 30/min, PUT 20/min, and the sub GET 30/min per link.
- The access log records `view_class` for both GETs, and `change_seating_chart` for PUT.

### Export

- The teacher's ZIP gets two new files:
  - `seats.csv`: class, table type, row, column, seat number (all from 1), and the student's name.
  - `keep_apart.csv`: class, both students' names.
- A student's own ZIP gets their seat and their keep-apart rows, with the other student written as "another student". It never names them.
- Classes held for a school the teacher left are left out, as with groups.

## Frontend pieces (built)

- **src/lib/seating-layout.ts** has no imports, so `node --test` can run it (src/lib/seating-layout.test.ts, 48 tests). It's pure and covers:
  - table shapes, the seat numbering contract, turning, fit and overlap checks, and placing
  - finding a spot for a copy
  - compacting (removing empty rows and columns) and flipping
  - templates
  - A–Z fill, and random fill with keep-apart (the random function is passed in; up to 40 tries, keeping the deal with the fewest pairs together)
  - `forRoster`, `assignSeat` (swaps), `sameLayout`
- **src/lib/seating.ts** mirrors groups.ts: the API types, `layoutOf` (API → layout; an unknown table type is drawn as a custom table), query options (`SHARED_STALE_MS`), `saveBody`, save, cache, `isSeatingConflict` and `sameChart`.
- **src/lib/roster-prefs.ts**: the tab and Flip per class (see The switch). `RosterView` lives here now; roster-toolbar.tsx re-exports it.
- **mark-source.tsx**: `useSeatingChart` and `canEditSeating` (teacher true, sub false).
- **sub.ts**: `subSeatingQueryOptions` (`[SUB, 'seating-chart', id]`), never persisted.
- **persist.ts**: `'seating-chart'` in `SAVED_QUERIES` (ids and positions only; keep-apart pairs too, as ids).
- **src/components/seating/**:
  - chart-grid.tsx: the shared drawing (`Frame`, `compactFrame`/`fullFrame`, `ChartGrid`, `TableTray`, `TableShape`, `TeacherSpot`, `EmptySeat`, `FrontOfRoom`, `tableName`).
  - seat.tsx: `SeatTile` (the tap view's seat) and `seatNames`.
  - seating-view.tsx: the tab while not editing (loading, error, empty state, chart, Not seated chips).
  - seating-editor.tsx: the editor shell (bar, Room | Students, layouts, save, 409, confirm dialogs).
  - room-step.tsx, students-step.tsx, template-picker.tsx, table-dialogs.tsx (Custom table, Keep apart).
- **groups/group-editor.tsx**: exports `SENSOR_OPTIONS`, `collision`, `DropZone`, `StudentChip`, `Chips`, `PanelHeading`, `chipClass`, `moveClass`, `retryNote` for the seating editor.
- **roster-toolbar.tsx** and **class-roster.tsx**: the third tab and its panel, `selectHidden` (Seats with no chart), the speaker hidden on phones, and `pressStudent` shared by cards, seats and chips.
- **sound-button.tsx** (moved out of the toolbar), **mark-dialog.tsx** and **responsive-dialogue.tsx**: `drawerAction`, a slot in the drawer's top-right corner (drawer only: the dialog has its close button there). The speaker shows there below `sm`.
- **student-card.tsx**: `markSummary`, the card's spoken summary, shared with seats.
- **package.json**: `npm test` runs `node --test 'src/**/*.test.ts'`. Node 24 runs TypeScript directly, so no new packages are needed.

### How it was checked (2026-12-16)

Against the test database, in a production build (a scratch copy served by `vite preview`) with Playwright:

- Phone (375px, touch): toolbar fits on all three tabs; empty state; Pods of 4 → Random → Save; 35 seats ≥ 55px; mark from a seat with Undo, and the seat's count goes up; the speaker in the picker; Flip and the tab remembered after reload (`tff:roster` holds class ids only); Select on seats.
- 360px: a 7 × 5 room of desks has seats 45.1px wide, no sideways scroll, and the toolbar has 10px spare on every tab.
- 8 columns (2026-12-16): a full 8 × 5 room of desks at 360, 375, 390, 412 and 430px has no sideways scroll, in the tap view and both editor steps; seats 39.3, 41.1, 43.0, 45.8 and 48.0px wide. The layout walk-through above passes again with the 8-column templates.
- Desktop: click-place, Turn, Copy, Remove, drag from the palette, a custom table of 5, a keep-apart pair with the warning, a swap, and Save (checked through the API).
- A view-only co-teacher: no Edit or Select, a seat opens the student's page, no `keep_apart` from the API.
- The sub link: Seats with Flip, no Edit, no `keep_apart` in the response, nothing in localStorage, a seat opens the mark picker.
- A layout as a starting point (375px): Pods of 4 opens Room with the note focused; move a pod, remove one, add a kidney table; Next → Students → Random → Save saved 9 tables with 35 seated. Start over → Rows and → Blank open Room too; Blank shows Next only after a table; Cancel leaves the saved chart alone.
- Testing notes: dnd-kit swallows clicks for about 50ms after a drop, and cancels a drag when the window resizes (so no `fullPage` screenshots mid-drag).

## Done when

- A teacher can build a mixed room (pods, a kidney table, pairs and desks) on a phone and on a desktop.
- At 375px and 360px wide, a full 8-column chart has no sideways scroll, and every seat is at least 39px wide and 56px deep. (Planned as 7 columns with seats of at least 44px; widened to 8 at the teacher's request, with the name tweaks above.)
- Tapping a seat and then a mark creates the same mark a card does, offline too (queued and sent on reconnect), with the same Undo.
- On all three tabs, the phone toolbar stays on one line at 360px and 375px. The speaker works from the mark picker.
- These all work:
  - Flip.
  - Tab memory.
  - Last initials for shared first names.
  - The Not seated chips.
  - Select on Seats.
- The sub link and the presenter show Seats, with Flip. A sub can't edit and never receives keep-apart pairs.
- Frontend `node:test` tests cover:
  - placement and collisions
  - rotation limits
  - removing empty rows and columns
  - random fill with keep-apart, and A–Z fill
  - roster changes: removed students' seats and pairs are dropped, and new students are Not seated
- Backend Go tests cover validation, the 409, and the cascades when a student is removed.

## Later (not now)

- "Make groups from tables" in the Groups editor.
- Printing the seating chart, for example with a sub's paper plan.

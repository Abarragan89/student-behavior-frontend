import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { ApiError } from '#/lib/api'
import type { Student } from '#/lib/auth'
import { useOnline } from '#/lib/online'
import {
  cacheSeatingChart,
  isSeatingConflict,
  layoutOf,
  sameChart,
  saveBody,
  saveSeatingChart,
  seatingQueryOptions,
} from '#/lib/seating'
import type { SeatingChart } from '#/lib/seating'
import {
  MAX_ROWS,
  forRoster,
  occupants,
  rowsUsed,
  sameLayout,
  seatCount,
  spotKey,
} from '#/lib/seating-layout'
import type { ChartTable, TemplateKind } from '#/lib/seating-layout'
import { uuidv7 } from '#/lib/uuid'
import { moveClass, retryNote } from '#/components/groups/group-editor'
import { OfflineNote } from '#/components/offline-note'
import { tabClass, tabsListClass } from '#/components/roster-toolbar'
import { FrontOfRoom, fullFrame } from './chart-grid'
import { RoomStep } from './room-step'
import { seatNames } from './seat'
import type { SeatingEditStep } from './seating-view'
import { StudentsStep } from './students-step'
import { TemplatePicker, templateLabel } from './template-picker'

const linkClass = 'h-9 px-2 text-base font-bold'
const alertClass = 'rounded-lg border-2 border-border ring-0'
const destructiveClass =
  'bg-destructive font-bold text-destructive-foreground hover:bg-destructive/90'

/** Rows the editor shows past the last table, for room to add more. */
const SPARE_ROWS = 2
const MIN_ROWS = 5

/**
 * The Seats tab while editing, in place of the chart. Two steps, switched
 * like the roster's tabs: Room (lay out the tables) and Students (who sits
 * where, and who to keep apart). A class without a chart starts by picking
 * a layout (TemplatePicker). Nothing is saved until Save; Cancel asks
 * before throwing changes away. Shows the whole 7-column grid, with the
 * front of the room where this device has it (see Flip).
 */
export function SeatingEditor({
  classroomId,
  data,
  students,
  labelFor,
  startStep,
  flipped,
  onFlip,
  onClose,
}: {
  classroomId: string
  /** The saved chart the edit starts from (with no tables: none yet). */
  data: SeatingChart
  /** The roster, in its order. */
  students: Array<Student>
  /** The name on a student's card ("Sam L." when two share it). */
  labelFor: (student: Student) => string
  startStep: SeatingEditStep
  flipped: boolean
  onFlip: () => void
  /** Saved or cancelled. */
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const online = useOnline()

  // The saved copy the edit is based on: its version is what a save says it
  // was made from.
  const [base, setBase] = useState(data)
  // What the draft started as, to tell whether Cancel throws anything away.
  const [start, setStart] = useState(() => forRoster(layoutOf(data), students))
  const [layout, setLayout] = useState(start)
  const [step, setStep] = useState<SeatingEditStep>(startStep)
  const [choosing, setChoosing] = useState(start.tables.length === 0)
  // The layout just picked, for the note that it's only a starting point.
  // `key` changes on every pick, so picking again moves focus again.
  const [picked, setPicked] = useState<{
    kind: TemplateKind
    key: number
  } | null>(null)
  const noteRef = useRef<HTMLDivElement>(null)
  const stepsRef = useRef<HTMLDivElement>(null)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [startOverOpen, setStartOverOpen] = useState(false)
  const [removeAllOpen, setRemoveAllOpen] = useState(false)
  const [conflict, setConflict] = useState<SeatingChart | null>(null)

  const names = useMemo(() => seatNames(students), [students])
  const changed = !sameLayout(start, layout)
  const rows = Math.min(
    MAX_ROWS,
    Math.max(MIN_ROWS, rowsUsed(layout.tables) + SPARE_ROWS),
  )
  const frame = fullFrame(rows, flipped)
  const sitting = occupants(layout.seats)
  const seats = seatCount(layout.tables)
  const short = students.length - seats

  function occupantName(tableId: string, seat: number) {
    const id = sitting.get(spotKey({ tableId, seat }))
    const name = id ? names.get(id) : undefined
    if (!name) return null
    return name.initial ? `${name.first} ${name.initial}` : name.first
  }

  // A layout is only a starting point, so picking one opens the Room step
  // to make it match the room, with a note saying so.
  function applyTemplate(tables: Array<ChartTable>, kind: TemplateKind) {
    setLayout((prev) => ({
      // The previews' ids are placeholders.
      tables: tables.map((t) => ({ ...t, id: uuidv7() })),
      seats: [],
      keepApart: prev.keepApart,
    }))
    setChoosing(false)
    setStep('room')
    setPicked((prev) => ({ kind, key: (prev?.key ?? 0) + 1 }))
  }

  // The card that was tapped is gone: put focus on the note, so screen
  // readers hear what to do next.
  useEffect(() => {
    if (picked) noteRef.current?.focus()
  }, [picked])

  function seatTheClass() {
    setStep('students')
    stepsRef.current?.scrollIntoView({ block: 'nearest' })
  }

  // ---------- Saving ----------

  const save = useMutation({
    mutationFn: (version: number) =>
      saveSeatingChart(classroomId, saveBody(version, layout)),
    onSuccess: finish,
    onError: async (error) => {
      if (isSeatingConflict(error)) {
        // Saved on another device since this edit began, or this device's
        // own save went through but its answer was lost.
        const fresh = await queryClient
          .fetchQuery({ ...seatingQueryOptions(classroomId), staleTime: 0 })
          .catch(() => null)
        if (fresh && sameChart(fresh, layout)) finish(fresh)
        else if (fresh) setConflict(fresh)
        else
          toast.error('Couldn’t save the seating chart', {
            description: retryNote,
          })
        return
      }
      console.error('Saving the seating chart failed:', error)
      toast.error('Couldn’t save the seating chart', {
        description:
          error instanceof ApiError && error.status === 404
            ? 'This class was removed or archived.'
            : error instanceof ApiError && error.status === 403
              ? 'You can no longer change this class.'
              : retryNote,
      })
    },
  })

  function finish(saved: SeatingChart) {
    cacheSeatingChart(queryClient, classroomId, saved)
    toast.success(
      saved.tables.length > 0 ? 'Seating chart saved' : 'Seating chart removed',
    )
    onClose()
  }

  function requestSave() {
    if (!changed) {
      onClose()
      return
    }
    // Saving with no tables removes the chart: say so first.
    if (layout.tables.length === 0 && base.tables.length > 0) {
      setRemoveAllOpen(true)
      return
    }
    save.mutate(base.version)
  }

  function requestCancel() {
    if (changed) setDiscardOpen(true)
    else onClose()
  }

  const front = (
    <FrontOfRoom
      flipped={flipped}
      onFlip={onFlip}
      className="max-w-[var(--chart-width)]"
    />
  )

  return (
    <section
      aria-label="Edit seating chart"
      className="flex flex-col gap-3"
      style={{ ['--chart-width' as string]: `${frame.cols * 7.5}rem` }}
    >
      {/* The editing bar, in place of the roster's toolbar. */}
      <div className="mb-1 flex min-h-9 items-center justify-between gap-2">
        <h2 className="truncate text-base font-bold sm:text-lg">
          Edit seating chart
        </h2>
        <div className="flex items-center gap-1 sm:gap-2">
          <Button variant="link" onClick={requestCancel} className={linkClass}>
            Cancel
          </Button>
          <Button
            onClick={requestSave}
            disabled={!online || save.isPending || choosing}
            aria-busy={save.isPending}
            className="relative h-9 rounded-lg border-2 border-border px-4 text-base font-bold shadow-md active:scale-95 motion-reduce:transition-none"
          >
            <span className={cn(save.isPending && 'invisible')}>Save</span>
            {save.isPending && (
              <Spinner
                aria-label="Saving the seating chart"
                className="absolute inset-0 m-auto size-4"
              />
            )}
          </Button>
        </div>
      </div>
      <OfflineNote action="save the seating chart" />

      {choosing ? (
        <>
          <TemplatePicker
            studentCount={students.length}
            onPick={applyTemplate}
          />
          {layout.tables.length > 0 && (
            <Button
              variant="link"
              onClick={() => setChoosing(false)}
              className="h-9 self-start px-0 text-sm font-bold"
            >
              Back to the chart
            </Button>
          )}
        </>
      ) : (
        <Tabs
          value={step}
          onValueChange={(next: SeatingEditStep) => setStep(next)}
          className="gap-3"
        >
          <div
            ref={stepsRef}
            className="flex scroll-mt-[calc(4.5rem+env(safe-area-inset-top))] flex-wrap items-center justify-between gap-2"
          >
            <TabsList
              aria-label="Edit"
              activateOnFocus
              className={tabsListClass}
            >
              <TabsTrigger value="room" className={tabClass}>
                Room
              </TabsTrigger>
              <TabsTrigger value="students" className={tabClass}>
                Students
              </TabsTrigger>
            </TabsList>
            {short > 0 && (
              <p
                role="status"
                className="flex items-center gap-1.5 text-sm font-bold"
              >
                <TriangleAlert
                  className="size-4 shrink-0 text-destructive"
                  aria-hidden
                />
                {short === 1
                  ? '1 student won’t have a seat'
                  : `${short} students won’t have a seat`}
              </p>
            )}
          </div>

          <TabsContent
            value="room"
            tabIndex={-1}
            className="flex flex-col gap-3"
          >
            <RoomStep
              layout={layout}
              onChange={setLayout}
              frame={frame}
              occupantName={occupantName}
              front={front}
              intro={
                picked && (
                  <div
                    ref={noteRef}
                    tabIndex={-1}
                    className="flex flex-col gap-0.5 rounded-lg border-2 border-primary bg-primary/10 px-3 py-2.5 text-sm outline-none"
                  >
                    <p className="font-bold">
                      {picked.kind === 'blank'
                        ? 'Add the tables in your room.'
                        : `${templateLabel(picked.kind)} is only a starting point.`}
                    </p>
                    <p className="font-medium">
                      {picked.kind === 'blank'
                        ? 'Tap a table type, then tap where it goes. Tap a table to move, turn, copy or remove it.'
                        : 'Make it match your room: tap a table to move, turn, copy or remove it. To add one, tap a table type, then tap where it goes.'}
                    </p>
                  </div>
                )
              }
            />
            {layout.tables.length > 0 && (
              <div className="flex flex-wrap-reverse items-center justify-between gap-x-4 gap-y-2">
                <Button
                  variant="link"
                  onClick={() => setStartOverOpen(true)}
                  className="h-9 px-0 text-sm font-bold"
                >
                  Start over with a layout
                </Button>
                <button
                  type="button"
                  onClick={seatTheClass}
                  className={moveClass}
                >
                  Next: seat the class
                  <ArrowRight className="size-4" aria-hidden />
                </button>
              </div>
            )}
          </TabsContent>
          <TabsContent
            value="students"
            tabIndex={-1}
            className="flex flex-col gap-3"
          >
            {layout.tables.length === 0 ? (
              <p className="rounded-lg border-2 border-dashed border-border/40 px-3 py-6 text-center text-sm text-muted-foreground">
                Add tables in Room first, then seat the class here.
              </p>
            ) : (
              <StudentsStep
                layout={layout}
                onChange={setLayout}
                frame={frame}
                students={students}
                names={names}
                labelFor={labelFor}
                front={front}
              />
            )}
          </TabsContent>
        </Tabs>
      )}

      {/* Cancel with changes. */}
      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent className={alertClass}>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-bold">
              Discard your changes?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The seating chart stays as it was before you started editing.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={onClose} className={destructiveClass}>
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Start over: pick a layout again. */}
      <AlertDialog open={startOverOpen} onOpenChange={setStartOverOpen}>
        <AlertDialogContent className={alertClass}>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-bold">
              Start over with a layout?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The layout you pick replaces the tables, and everyone goes back to
              Not seated. Keep-apart pairs stay. Nothing is saved until you
              press Save.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Go back</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                // AlertDialogAction doesn't close the dialog by itself.
                setStartOverOpen(false)
                setChoosing(true)
              }}
              className="font-bold"
            >
              Pick a layout
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Saving with every table removed. */}
      <AlertDialog open={removeAllOpen} onOpenChange={setRemoveAllOpen}>
        <AlertDialogContent className={alertClass}>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-bold">
              Remove the seating chart?
            </AlertDialogTitle>
            <AlertDialogDescription>
              There are no tables left, so the class will have no seating chart.
              Its keep-apart pairs are removed too.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Go back</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setRemoveAllOpen(false)
                save.mutate(base.version)
              }}
              className={destructiveClass}
            >
              Remove chart
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Saved on another device while this edit was open. */}
      <AlertDialog
        open={conflict !== null}
        onOpenChange={(open) => !open && setConflict(null)}
      >
        <AlertDialogContent className={alertClass}>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-bold">
              This seating chart was just changed
            </AlertDialogTitle>
            <AlertDialogDescription>
              Someone saved this class’s seating chart on another device while
              you were editing. Load theirs, or save yours in its place.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                if (!conflict) return
                const theirs = forRoster(layoutOf(conflict), students)
                setBase(conflict)
                // Theirs is the new starting point: nothing to discard
                // until the teacher changes it.
                setStart(theirs)
                setLayout(theirs)
                setPicked(null)
                setChoosing(theirs.tables.length === 0)
              }}
            >
              Load theirs
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!conflict) return
                setBase(conflict)
                setConflict(null)
                save.mutate(conflict.version)
              }}
              className="font-bold"
            >
              Save mine
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

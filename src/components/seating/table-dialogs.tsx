import { useId, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Student } from '#/lib/auth'
import { CUSTOM_LIMITS, hasPair, validCustom } from '#/lib/seating-layout'
import type { Pair, Shape } from '#/lib/seating-layout'
import { ResponsiveDialog } from '#/components/responsive-dialogue'
import { TableShape } from './chart-grid'

const primaryClass =
  'h-11 w-full rounded-lg border-2 border-border px-4 text-base font-bold shadow-md active:scale-95 motion-reduce:transition-none'

/**
 * A table of the teacher's own: how many seats (2–8), and how wide and deep
 * (1–4 each, with a cell for every seat). Seats fill it row by row; cells
 * left over are table top.
 */
export function CustomTableDialog({
  open,
  onOpenChange,
  onPlace,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onPlace: (shape: Shape) => void
}) {
  const [shape, setShape] = useState<Shape>({
    width: 3,
    height: 1,
    seatCount: 3,
  })
  const ok = validCustom(shape)
  const { minSeats, maxSeats, maxSide } = CUSTOM_LIMITS

  return (
    <ResponsiveDialog
      isOpen={open}
      setIsOpen={onOpenChange}
      title="Custom table"
      description="Pick its seats and size. Seats fill it row by row."
      showDescription
    >
      <div className="flex flex-col gap-4">
        <Stepper
          label="Seats"
          value={shape.seatCount}
          min={minSeats}
          max={maxSeats}
          onChange={(seatCount) => setShape((s) => grow({ ...s, seatCount }))}
        />
        <Stepper
          label="Wide"
          value={shape.width}
          min={1}
          max={maxSide}
          onChange={(width) => setShape((s) => ({ ...s, width }))}
        />
        <Stepper
          label="Deep"
          value={shape.height}
          min={1}
          max={maxSide}
          onChange={(height) => setShape((s) => ({ ...s, height }))}
        />

        <div className="flex min-h-24 items-center justify-center rounded-lg bg-muted p-3">
          <div
            className="rounded-md bg-foreground/10 p-0.5"
            style={{
              width: `${shape.width * 2.25}rem`,
              height: `${shape.height * 2.25}rem`,
            }}
          >
            <TableShape
              table={{
                id: 'preview',
                kind: 'custom',
                row: 0,
                col: 0,
                rotation: 0,
                ...shape,
                seatCount: Math.min(
                  shape.seatCount,
                  shape.width * shape.height,
                ),
              }}
            />
          </div>
        </div>

        {!ok && (
          <p role="status" className="text-sm font-medium text-destructive">
            {shape.width} × {shape.height} has room for{' '}
            {shape.width * shape.height}{' '}
            {shape.width * shape.height === 1 ? 'seat' : 'seats'}. Make it
            bigger, or take a seat away.
          </p>
        )}

        <Button
          disabled={!ok}
          onClick={() => {
            onOpenChange(false)
            onPlace(shape)
          }}
          className={primaryClass}
        >
          Place it
        </Button>
      </div>
    </ResponsiveDialog>
  )
}

/** More seats than cells: widen it (then deepen it) to fit, if it can. */
function grow(shape: Shape): Shape {
  let { width, height } = shape
  const { maxSide } = CUSTOM_LIMITS
  while (width * height < shape.seatCount && width < maxSide) width++
  while (width * height < shape.seatCount && height < maxSide) height++
  return { ...shape, width, height }
}

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}) {
  const id = useId()
  const stepClass =
    'flex size-11 items-center justify-center rounded-lg border-2 border-border bg-card outline-none hover:bg-muted focus-visible:ring-4 focus-visible:ring-ring disabled:opacity-40'
  return (
    <div className="flex items-center justify-between gap-3">
      <span id={id} className="text-base font-bold">
        {label}
      </span>
      <div
        role="group"
        aria-labelledby={id}
        className="flex items-center gap-2"
      >
        <button
          type="button"
          onClick={() => onChange(value - 1)}
          disabled={value <= min}
          aria-label={`Fewer: ${label.toLowerCase()}`}
          className={stepClass}
        >
          <Minus className="size-5" aria-hidden />
        </button>
        <output
          aria-live="polite"
          className="w-8 text-center text-xl font-bold tabular-nums"
        >
          {value}
        </output>
        <button
          type="button"
          onClick={() => onChange(value + 1)}
          disabled={value >= max}
          aria-label={`More: ${label.toLowerCase()}`}
          className={stepClass}
        >
          <Plus className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  )
}

const selectClass =
  'h-11 w-full appearance-auto rounded-lg border-2 border-border bg-card px-3 text-base font-medium'

/**
 * Two students to keep apart: not at the same table, and not in seats that
 * touch. Filling seats at random keeps them apart; seating them together by
 * hand only warns.
 */
export function KeepApartDialog({
  open,
  onOpenChange,
  students,
  pairs,
  labelFor,
  onAdd,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  students: Array<Student>
  pairs: ReadonlyArray<Pair>
  labelFor: (student: Student) => string
  onAdd: (a: string, b: string) => void
}) {
  const id = useId()
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const already = first && second ? hasPair(pairs, first, second) : false
  const ok = first !== '' && second !== '' && first !== second && !already
  const fullName = (s: Student) => `${s.first_name} ${s.last_name}`.trim()

  return (
    <ResponsiveDialog
      isOpen={open}
      setIsOpen={onOpenChange}
      title="Keep apart"
      description="Random seating won’t put these two at the same table or next to each other."
      showDescription
    >
      <div className="flex flex-col gap-4">
        {[
          { key: 'first', label: 'Student', value: first, set: setFirst },
          {
            key: 'second',
            label: 'Keep apart from',
            value: second,
            set: setSecond,
          },
        ].map((field) => (
          <div key={field.key} className="flex flex-col gap-2">
            <label
              htmlFor={`${id}-${field.key}`}
              className="text-base font-bold"
            >
              {field.label}
            </label>
            <select
              id={`${id}-${field.key}`}
              value={field.value}
              onChange={(e) => field.set(e.target.value)}
              className={selectClass}
            >
              <option value="">Pick a student</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {fullName(s) || labelFor(s)}
                </option>
              ))}
            </select>
          </div>
        ))}

        {first !== '' && first === second && (
          <p role="status" className="text-sm font-medium text-destructive">
            Pick two different students.
          </p>
        )}
        {already && (
          <p
            role="status"
            className="text-sm font-medium text-muted-foreground"
          >
            They’re already kept apart.
          </p>
        )}

        <Button
          disabled={!ok}
          onClick={() => {
            onAdd(first, second)
            setFirst('')
            setSecond('')
            onOpenChange(false)
          }}
          className={primaryClass}
        >
          Keep them apart
        </Button>
      </div>
    </ResponsiveDialog>
  )
}

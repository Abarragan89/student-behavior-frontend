import { useEffect, useId } from 'react'
import type { ComponentProps } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { z } from 'zod'
import { CircleAlert } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'
import { CategoryField } from '#/components/assignments/categories'
import { OfflineNote } from '#/components/offline-note'
import { ResponsiveDialog } from '#/components/responsive-dialogue'
import { ApiError } from '#/lib/api'
import { categoriesQueryOptions } from '#/lib/assignment-categories'
import type { AssignmentCategory } from '#/lib/assignment-categories'
import {
  MAX_TITLE_LENGTH,
  assignmentsQueryOptions,
  cacheAssignment,
  createAssignment,
  updateAssignment,
} from '#/lib/assignments'
import type { Assignment, AssignmentDetails } from '#/lib/assignments'
import { isDateString } from '#/lib/day'
import { useOnline } from '#/lib/online'

const schema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Enter a name for the assignment.')
    .max(
      MAX_TITLE_LENGTH,
      `Assignment names can be up to ${MAX_TITLE_LENGTH} characters.`,
    ),
  category: z.string().min(1, 'Pick a category.'),
  // The date input gives "" when it's cleared.
  due: z
    .string()
    .refine((v) => v === '' || isDateString(v), 'Pick a real date.'),
})

type FormInput = z.input<typeof schema>
type FormOutput = z.output<typeof schema>

function errorMessage(error: unknown, editing: boolean) {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return 'Your session has ended. Sign in again to save assignments.'
    }
    if (error.status === 404) {
      return editing
        ? 'This assignment is gone. It may have been deleted, or its class archived.'
        : 'This class can’t be changed. It may have been archived.'
    }
    if (error.reason === 'category_gone') {
      return 'That category was just deleted, maybe on another device. Pick another one.'
    }
    if (error.status === 409) {
      return 'This class has as many assignments as it can hold. Delete old ones to add more.'
    }
    if (error.status === 400 || error.status === 422) {
      return 'That name can’t be used. Try a different one.'
    }
    return 'Something went wrong saving the assignment. Please try again.'
  }
  // fetch() throws a TypeError when the server can't be reached.
  return 'Couldn’t reach the server. Check your connection and try again.'
}

/**
 * What happens after saving: back to where the dialog was opened ('list'),
 * or on to marking students ('grade', "Create & grade").
 */
export type AfterSave = 'list' | 'grade'

/**
 * The category a new assignment starts in: the one the class's newest
 * assignment is in (teachers often add a few of a kind in a row), else
 * Classwork, else the first. "" until the categories have loaded.
 */
function startingCategory(
  queryClient: QueryClient,
  classroomId: string,
  categories: Array<AssignmentCategory> | undefined,
) {
  if (!categories || categories.length === 0) return ''
  const newest = queryClient.getQueryData(
    assignmentsQueryOptions(classroomId).queryKey,
  )?.[0]
  return (
    categories.find((c) => c.id === newest?.category_id) ??
    categories.find((c) => c.name.toLowerCase() === 'classwork') ??
    categories[0]
  ).id
}

/**
 * "New assignment", or editing one (`assignment` given): a name, its
 * category (the teacher's own: Classwork and Homework to start) and an
 * optional due date. Saved for the class the dialog was opened for. A new
 * one has two buttons: Create, and Create & grade (the main one, and what
 * Enter does).
 */
export function AssignmentDialog({
  open,
  onOpenChange,
  classroomId,
  assignment,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  classroomId: string
  /** The assignment to edit; left out for a new one. */
  assignment?: Assignment
  /**
   * After saving, with the assignment as the server has it and which
   * button saved it. An edit is always 'list'.
   */
  onSaved?: (saved: Assignment, next: AfterSave) => void
}) {
  const editing = !!assignment
  // Loaded with the page, so the form opens with them.
  useQuery(categoriesQueryOptions)
  return (
    <ResponsiveDialog
      isOpen={open}
      setIsOpen={onOpenChange}
      title={editing ? 'Edit assignment' : 'New assignment'}
      description={
        editing
          ? 'Change the name, category or due date. Students’ marks stay the same.'
          : 'Name the assignment, then mark each student complete, half credit or incomplete.'
      }
      keyboardAware
    >
      {/* Keyed so it starts from the assignment's values each time. */}
      <AssignmentForm
        key={`${assignment?.id ?? 'new'}-${open}`}
        classroomId={classroomId}
        assignment={assignment}
        onSaved={(saved, next) => {
          onOpenChange(false)
          onSaved?.(saved, next)
        }}
      />
    </ResponsiveDialog>
  )
}

function AssignmentForm({
  classroomId,
  assignment,
  onSaved,
}: {
  classroomId: string
  assignment?: Assignment
  onSaved: (saved: Assignment, next: AfterSave) => void
}) {
  const titleId = useId()
  const dueId = useId()
  const queryClient = useQueryClient()
  const online = useOnline()
  const editing = !!assignment

  const categories = useQuery(categoriesQueryOptions)
  const form = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: assignment?.title ?? '',
      category:
        assignment?.category_id ??
        startingCategory(queryClient, classroomId, categories.data),
      due: assignment?.due_on ?? '',
    },
  })
  const { errors } = form.formState

  // Opened before the categories had loaded: pick the starting one once
  // they have, unless the teacher has already chosen (or cleared) one.
  useEffect(() => {
    if (form.getValues('category') || form.getFieldState('category').isDirty)
      return
    const start = startingCategory(queryClient, classroomId, categories.data)
    if (start) form.setValue('category', start)
  }, [categories.data, classroomId, form, queryClient])

  const save = useMutation({
    mutationFn: ({
      details,
    }: {
      details: AssignmentDetails
      next: AfterSave
    }) =>
      assignment
        ? updateAssignment(classroomId, assignment.id, details)
        : createAssignment(classroomId, details),
    onSuccess: (saved, { next }) => {
      cacheAssignment(queryClient, classroomId, saved)
      // Create & grade: the assignment's own page says it worked.
      if (next === 'list') {
        toast.success(
          editing ? `Saved “${saved.title}”` : `Added “${saved.title}”`,
        )
      }
      onSaved(saved, next)
    },
    onError: (error) => {
      console.error('Saving the assignment failed:', error)
      if (error instanceof ApiError && error.reason === 'category_gone') {
        // Show the list as it is now, with nothing picked.
        void queryClient.invalidateQueries({
          queryKey: categoriesQueryOptions.queryKey,
        })
        form.setValue('category', '', { shouldDirty: true })
      }
      form.setError('root.server', {
        message: errorMessage(error, editing),
      })
    },
  })
  const saving = save.isPending
  // Which button is saving, for its spinner.
  const savingFor = saving ? save.variables.next : null

  const submit = (next: AfterSave) =>
    form.handleSubmit(({ title, category, due }) =>
      save.mutate({
        details: { title, category_id: category, due_on: due || null },
        next,
      }),
    )

  return (
    <form
      // Enter: Create & grade for a new one, Save for an edit.
      onSubmit={submit(editing ? 'list' : 'grade')}
      noValidate
      className="flex flex-col gap-6"
    >
      <FieldGroup>
        <Controller
          name="title"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={titleId}>Assignment</FieldLabel>
              <Input
                {...field}
                id={titleId}
                aria-invalid={fieldState.invalid}
                readOnly={saving}
                placeholder="e.g. Worksheet p. 42"
                autoComplete="off"
                maxLength={MAX_TITLE_LENGTH}
                className="h-11 rounded-lg border-2 border-border bg-card px-3 text-base"
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <Controller
          name="category"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <CategoryField
                name={field.name}
                value={field.value}
                onChange={field.onChange}
                current={
                  assignment && {
                    id: assignment.category_id,
                    name: assignment.category,
                  }
                }
                disabled={saving}
                invalid={fieldState.invalid}
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <Controller
          name="due"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={dueId}>Due date</FieldLabel>
              <Input
                {...field}
                id={dueId}
                type="date"
                aria-invalid={fieldState.invalid}
                readOnly={saving}
                className="h-11 w-auto self-start rounded-lg border-2 border-border bg-card px-3 text-base font-bold"
              />
              <FieldDescription>Optional.</FieldDescription>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
      </FieldGroup>

      {errors.root?.server && (
        <Alert
          variant="destructive"
          className="*:data-[slot=alert-description]:text-foreground"
        >
          <CircleAlert />
          <AlertTitle>Couldn’t save the assignment</AlertTitle>
          <AlertDescription>{errors.root.server.message}</AlertDescription>
        </Alert>
      )}

      <OfflineNote action="save assignments" />

      {editing ? (
        <SaveButton
          type="submit"
          label="Save"
          busy={saving}
          disabled={saving || !online}
        />
      ) : (
        // Side by side, the main one on the right, under the thumb.
        <div className="grid grid-cols-2 gap-3">
          <SaveButton
            type="button"
            variant="secondary"
            label="Create"
            busy={savingFor === 'list'}
            disabled={saving || !online}
            onClick={(e) => void submit('list')(e)}
          />
          <SaveButton
            type="submit"
            label="Create & grade"
            busy={savingFor === 'grade'}
            disabled={saving || !online}
          />
        </div>
      )}
    </form>
  )
}

/**
 * A save button whose label stays in place (invisible) under the spinner,
 * so it keeps its exact size while saving.
 */
function SaveButton({
  label,
  busy,
  variant = 'default',
  ...props
}: Omit<ComponentProps<typeof Button>, 'children'> & {
  label: string
  busy: boolean
}) {
  return (
    <Button
      {...props}
      variant={variant}
      aria-busy={busy}
      className={cn(
        'relative h-12 rounded-lg border-2 border-border px-3 text-base font-bold shadow-sm',
        busy && 'disabled:opacity-100',
      )}
    >
      <span className={cn('truncate', busy && 'invisible')}>{label}</span>
      {busy && (
        <Spinner
          aria-label="Saving assignment"
          className="absolute inset-0 m-auto size-5"
        />
      )}
    </Button>
  )
}

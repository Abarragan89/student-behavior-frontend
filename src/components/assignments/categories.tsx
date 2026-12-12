import { Fragment, useId, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { UseQueryResult } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CircleAlert, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'
import { ResponsiveDialog } from '#/components/responsive-dialogue'
import { ApiError } from '#/lib/api'
import {
  MAX_CATEGORIES,
  MAX_CATEGORY_NAME,
  cacheCategory,
  categoriesQueryOptions,
  categoryErrorMessage,
  createCategory,
  deleteCategory,
  refreshCategoryNames,
  renameCategory,
  uncacheCategory,
} from '#/lib/assignment-categories'
import type { AssignmentCategory } from '#/lib/assignment-categories'
import { useOnline } from '#/lib/online'

// The teacher's assignment categories: picked in the assignment form, and
// added, renamed and deleted in a list that shows in the form itself (so
// there's never a dialog over a dialog) and in the Assignments page's
// "Edit categories" dialog.

/**
 * A name typed in place: Enter or the button saves, Cancel puts it away.
 * It sits inside the assignment form, so Enter must not save that.
 */
function NameInput({
  initial = '',
  label,
  submitLabel,
  busy,
  onSubmit,
  onCancel,
}: {
  initial?: string
  /** Read out for the text box. */
  label: string
  submitLabel: string
  busy: boolean
  onSubmit: (name: string) => void
  onCancel: () => void
}) {
  const online = useOnline()
  const [name, setName] = useState(initial)
  const valid = name.trim() !== ''
  const submit = () => {
    if (valid && !busy && online) onSubmit(name.trim())
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            submit()
          }
        }}
        aria-label={label}
        maxLength={MAX_CATEGORY_NAME}
        placeholder="e.g. Quiz"
        autoComplete="off"
        readOnly={busy}
        autoFocus
        className="h-11 min-w-0 flex-1 basis-48 rounded-lg border-2 border-border bg-card px-3 text-base"
      />
      <div className="flex gap-2">
        <Button
          type="button"
          onClick={submit}
          disabled={!valid || busy || !online}
          aria-busy={busy}
          className="h-11 rounded-lg border-2 border-border px-4 font-bold"
        >
          {busy && <Spinner aria-hidden className="size-4" />}
          {submitLabel}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onCancel}
          disabled={busy}
          className="h-11 rounded-lg px-3 font-bold"
        >
          Cancel
        </Button>
      </div>
    </div>
  )
}

/** Adds a category; resolves the new one into the cached list. */
function useCreateCategory(onCreated: (c: AssignmentCategory) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: createCategory,
    onSuccess: (c) => {
      cacheCategory(queryClient, c)
      onCreated(c)
    },
    onError: (error, name) => {
      console.error('Adding a category failed:', error)
      toast.error(categoryErrorMessage(error, name))
      // Another device may have changed the list (the limit, a name).
      void queryClient.invalidateQueries({
        queryKey: categoriesQueryOptions.queryKey,
      })
    },
  })
}

/**
 * Every category, each with Rename and Delete, and Add at the bottom. A
 * deleted one's assignments keep it; the last one can't be deleted.
 */
export function CategoryList({
  categories,
  onDeleted,
}: {
  categories: Array<AssignmentCategory>
  /** After one is deleted, e.g. to stop it being the form's choice. */
  onDeleted?: (id: string) => void
}) {
  const online = useOnline()
  const queryClient = useQueryClient()
  // Which row is open: a category's id, "new", or none.
  const [editing, setEditing] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)

  const create = useCreateCategory(() => setEditing(null))
  const rename = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      renameCategory(id, name),
    onSuccess: (c) => {
      cacheCategory(queryClient, c)
      refreshCategoryNames(queryClient)
      setEditing(null)
    },
    onError: (error, { name }) => {
      console.error('Renaming a category failed:', error)
      toast.error(categoryErrorMessage(error, name))
    },
  })
  const remove = useMutation({
    mutationFn: (c: AssignmentCategory) => deleteCategory(c.id),
    onSuccess: (_, c) => {
      uncacheCategory(queryClient, c.id)
      setConfirming(null)
      onDeleted?.(c.id)
      toast.success(`Deleted “${c.name}”`, {
        description: 'Assignments already in it keep it.',
      })
    },
    onError: (error, c) => {
      console.error('Deleting a category failed:', error)
      toast.error(categoryErrorMessage(error))
      if (error instanceof ApiError && error.status === 404) {
        uncacheCategory(queryClient, c.id)
      }
    },
  })
  const onlyOne = categories.length <= 1

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {categories.map((c) =>
          editing === c.id ? (
            <li key={c.id}>
              <NameInput
                initial={c.name}
                label={`New name for ${c.name}`}
                submitLabel="Save"
                busy={rename.isPending}
                onSubmit={(name) =>
                  name === c.name
                    ? setEditing(null)
                    : rename.mutate({ id: c.id, name })
                }
                onCancel={() => setEditing(null)}
              />
            </li>
          ) : (
            <li
              key={c.id}
              className="flex min-h-12 items-center gap-2 rounded-lg border-2 border-border bg-card py-1 pr-1 pl-3"
            >
              {/* Keyed, so the buttons are new ones rather than Rename and
                  Delete restyled (which would fade from one look to the
                  other). */}
              {confirming === c.id ? (
                <Fragment key="confirm">
                  <span className="flex min-w-0 flex-1 flex-col py-1">
                    <span className="font-bold break-words">
                      Delete “{c.name}”?
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Assignments already in it keep it.
                    </span>
                  </span>
                  {/* Solid red, like removing a mark. */}
                  <Button
                    type="button"
                    onClick={() => remove.mutate(c)}
                    disabled={remove.isPending || !online}
                    aria-busy={remove.isPending}
                    className="h-10 rounded-lg border-2 border-border bg-destructive px-3 font-bold text-destructive-foreground hover:bg-destructive/90"
                  >
                    {remove.isPending && (
                      <Spinner aria-hidden className="size-4" />
                    )}
                    Delete
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setConfirming(null)}
                    disabled={remove.isPending}
                    className="h-10 rounded-lg px-3 font-bold"
                  >
                    Keep
                  </Button>
                </Fragment>
              ) : (
                <Fragment key="row">
                  <span className="min-w-0 flex-1 font-bold break-words">
                    {c.name}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Rename ${c.name}`}
                    onClick={() => {
                      setConfirming(null)
                      setEditing(c.id)
                    }}
                    disabled={!online}
                    className="size-10 rounded-lg text-muted-foreground"
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={
                      onlyOne
                        ? `${c.name} can’t be deleted: keep at least one category`
                        : `Delete ${c.name}`
                    }
                    onClick={() => {
                      setEditing(null)
                      setConfirming(c.id)
                    }}
                    disabled={!online || onlyOne}
                    className="size-10 rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </Fragment>
              )}
            </li>
          ),
        )}
      </ul>
      {editing === 'new' ? (
        <NameInput
          label="New category"
          submitLabel="Add"
          busy={create.isPending}
          onSubmit={(name) => create.mutate(name)}
          onCancel={() => setEditing(null)}
        />
      ) : (
        categories.length < MAX_CATEGORIES && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setConfirming(null)
              setEditing('new')
            }}
            disabled={!online}
            className="h-11 self-start rounded-lg border-2 border-border px-4 font-bold"
          >
            <Plus />
            Add a category
          </Button>
        )
      )}
    </div>
  )
}

/** The list while it loads, or when it couldn't be. */
function CategoriesStatus({
  query,
}: {
  query: UseQueryResult<Array<AssignmentCategory>>
}) {
  if (query.isError) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex items-center gap-2 text-sm font-medium">
          <CircleAlert className="size-5 shrink-0 text-destructive" />
          Couldn’t load your categories.
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
          className="h-10 rounded-lg border-2 border-border font-bold"
        >
          <RefreshCw className={cn(query.isFetching && 'animate-spin')} />
          Try again
        </Button>
      </div>
    )
  }
  return (
    <p
      role="status"
      className="flex h-11 items-center gap-2 text-sm font-medium text-muted-foreground"
    >
      <Spinner aria-hidden className="size-4" />
      Loading categories…
    </p>
  )
}

/**
 * The assignment form's Category field: one radio chip per category, and
 * "New" to add one and pick it. Edit swaps the chips for the full list
 * (rename, delete, add) until Done. An assignment being edited may be in a
 * category since deleted (`current`): it's offered too, so it can stay.
 */
export function CategoryField({
  name,
  value,
  onChange,
  current,
  disabled = false,
  invalid = false,
}: {
  /** The radio group's name, unique on the page. */
  name: string
  /** The chosen category's id, or "" for none. */
  value: string
  onChange: (id: string) => void
  current?: AssignmentCategory
  disabled?: boolean
  invalid?: boolean
}) {
  const labelId = useId()
  const categories = useQuery(categoriesQueryOptions)
  const [managing, setManaging] = useState(false)
  const [adding, setAdding] = useState(false)
  const create = useCreateCategory((c) => {
    onChange(c.id)
    setAdding(false)
  })

  const list = categories.data
  const options =
    list && current && !list.some((c) => c.id === current.id)
      ? [...list, current]
      : list

  return (
    <div className="flex flex-col gap-3" data-invalid={invalid || undefined}>
      <div className="flex min-h-6 items-center justify-between gap-3">
        <span id={labelId} className="text-sm leading-snug font-medium">
          Category
        </span>
        {list && (
          <Button
            type="button"
            variant="link"
            onClick={() => {
              setAdding(false)
              setManaging((m) => !m)
            }}
            disabled={disabled}
            className="h-auto px-0 text-sm font-bold"
          >
            {managing ? 'Done' : 'Edit categories'}
          </Button>
        )}
      </div>

      {!options ? (
        <CategoriesStatus query={categories} />
      ) : managing && list ? (
        <CategoryList
          categories={list}
          onDeleted={(id) => {
            if (id === value && id !== current?.id) onChange('')
          }}
        />
      ) : (
        <>
          <div
            role="radiogroup"
            aria-labelledby={labelId}
            aria-invalid={invalid || undefined}
            className="flex flex-wrap gap-2"
          >
            {options.map((c) => (
              <label
                key={c.id}
                className={cn(
                  'flex h-11 max-w-full min-w-24 cursor-pointer items-center justify-center rounded-lg border-2 border-border bg-card px-4 text-base font-bold transition-colors select-none motion-reduce:transition-none',
                  'hover:bg-muted has-checked:bg-primary has-checked:text-primary-foreground',
                  'has-focus-visible:ring-4 has-focus-visible:ring-ring',
                  disabled && 'cursor-default opacity-60',
                )}
              >
                <input
                  type="radio"
                  name={name}
                  value={c.id}
                  checked={value === c.id}
                  onChange={() => onChange(c.id)}
                  disabled={disabled}
                  className="sr-only"
                />
                <span className="truncate">{c.name}</span>
              </label>
            ))}
            {!adding && list && list.length < MAX_CATEGORIES && (
              // Dashed: a chip still to be made.
              <Button
                type="button"
                variant="ghost"
                onClick={() => setAdding(true)}
                disabled={disabled}
                className="h-11 rounded-lg border-2 border-dashed border-border/50 px-3 text-base font-bold text-muted-foreground"
              >
                <Plus className="size-5" />
                New
              </Button>
            )}
          </div>
          {adding && (
            <NameInput
              label="New category"
              submitLabel="Add"
              busy={create.isPending}
              onSubmit={(n) => create.mutate(n)}
              onCancel={() => setAdding(false)}
            />
          )}
        </>
      )}
    </div>
  )
}

/** The Assignments page's "Edit categories": add, rename and delete. */
export function CategoriesDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <ResponsiveDialog
      isOpen={open}
      setIsOpen={onOpenChange}
      title="Categories"
      description="Each assignment is in one. Filter by them here, and printed reports give each one its own grade."
      showDescription
      keyboardAware
    >
      {open && <DialogBody />}
    </ResponsiveDialog>
  )
}

function DialogBody() {
  const categories = useQuery(categoriesQueryOptions)
  return categories.data ? (
    <CategoryList categories={categories.data} />
  ) : (
    <CategoriesStatus query={categories} />
  )
}

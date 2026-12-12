import { useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import {
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  ClipboardCheck,
  Plus,
  RefreshCw,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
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
import { AssignmentDialog } from '#/components/assignments/assignment-dialog'
import { CompletionBar } from '#/components/assignments/completion-bar'
import { CategoriesDialog } from '#/components/assignments/categories'
import {
  CategoryFilter,
  matchesCategory,
  shownCategory,
} from '#/components/assignments/category-filter'
import { OfflineNote } from '#/components/offline-note'
import { SwitchClassDialog } from '#/components/switch-class-dialog'
import { useClassroomSwitch } from '#/hooks/useClassroomSwitch'
import {
  categoriesQueryOptions,
  categoryOptions,
} from '#/lib/assignment-categories'
import {
  assignmentsQueryOptions,
  formatDue,
  tally,
  tallyText,
} from '#/lib/assignments'
import type { Assignment } from '#/lib/assignments'
import type { AssignmentCategory } from '#/lib/assignment-categories'
import { meQueryOptions } from '#/lib/auth'
import type { Me, OpenClassroom, Student } from '#/lib/auth'
import { useOnline } from '#/lib/online'
import { canEdit, mayLoad } from '#/lib/workspace'

// /assignments: the open class's assignments, newest first, each with how
// many students got complete, half credit or incomplete, and a filter by
// category (which editors can add to, rename and delete). Opening one marks
// students down. Reached from "See all" in the Classes page's Assignments
// section.
export const Route = createFileRoute('/_authed/assignments/')({
  // A co-teacher needs at least View on Assignments (_authed.tsx checks).
  staticData: { feature: { key: 'assignments', level: 'view' } },
  loader: ({ context: { queryClient } }) => {
    if (!mayLoad(queryClient, 'assignments')) return
    const classroomId = queryClient.getQueryData(meQueryOptions.queryKey)
      ?.classroom?.id
    if (!classroomId) return
    void queryClient
      .query(assignmentsQueryOptions(classroomId))
      .catch(() => null)
    void queryClient.query(categoriesQueryOptions).catch(() => null)
  },
  component: AssignmentsPage,
})

function AssignmentsPage() {
  // The open class and its roster come with GET /users/me, which the layout
  // has already loaded.
  const { data: me } = useSuspenseQuery(meQueryOptions)
  // Logged out: the layout is already sending the teacher to /login.
  if (!me) return null
  if (!me.classroom) {
    return (
      <main className="mx-auto flex w-full max-w-3xl min-w-0 flex-1 flex-col gap-6 px-4 py-6 sm:py-8">
        <BackLink />
        <Empty className="rounded-xl border-2 border-dashed border-border px-4 py-10">
          <EmptyHeader>
            <EmptyTitle className="text-xl font-bold">No class open</EmptyTitle>
            <EmptyDescription className="text-base">
              Assignments belong to a class. There’s no class to show here.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </main>
    )
  }
  return <AssignmentsContent me={me} classroom={me.classroom} />
}

function AssignmentsContent({
  me,
  classroom,
}: {
  me: Me
  classroom: OpenClassroom
}) {
  const online = useOnline()
  // A co-teacher with View only, or a school administrator: see who
  // did what, change nothing.
  const editable = canEdit(me, 'assignments')
  const navigate = Route.useNavigate()
  const [creating, setCreating] = useState(false)
  const [category, setCategory] = useState('all')
  const [editingCategories, setEditingCategories] = useState(false)
  const categories = useQuery(categoriesQueryOptions)

  // The same class switching as the Classes page: picking another class
  // makes it the open one there too.
  const { shownId, isLoading, error, select } = useClassroomSwitch(classroom.id)
  const [switchOpen, setSwitchOpen] = useState(false)
  const shownName =
    me.classrooms.find((c) => c.id === shownId)?.name ?? classroom.name

  const list = useQuery({
    ...assignmentsQueryOptions(classroom.id),
    enabled: !isLoading,
  })
  const hasAssignments = !!list.data && list.data.length > 0

  return (
    <main
      aria-busy={isLoading || undefined}
      className="mx-auto flex w-full max-w-3xl min-w-0 flex-1 flex-col gap-6 px-4 py-6 sm:py-8"
    >
      <BackLink />

      {/* Phones: New goes under the title, which shares its row with the
          avatar (see _authed.tsx). */}
      <header className="flex flex-col items-start gap-3 max-md:pr-12 md:flex-row md:items-end md:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl font-bold">Assignments</h1>
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
            <p className="min-w-0 font-medium wrap-break-word text-muted-foreground">
              {shownName}
            </p>
            {me.classrooms.length > 1 && (
              <Button
                variant="link"
                onClick={() => setSwitchOpen(true)}
                aria-label="Switch class"
                className="h-auto px-0 text-sm font-bold"
              >
                Switch
              </Button>
            )}
          </div>
        </div>
        {hasAssignments && editable && !isLoading && (
          <Button
            onClick={() => setCreating(true)}
            disabled={!online}
            className="h-11 rounded-lg border-2 border-border font-bold shadow-sm"
          >
            <Plus className="size-5" />
            New assignment
          </Button>
        )}
      </header>

      {/* Red icon, black text: small red text on white is hard to read. */}
      {error && (
        <p role="alert" className="flex items-center gap-2 text-sm font-medium">
          <CircleAlert className="size-5 shrink-0 text-destructive" />
          {error}
        </p>
      )}

      {isLoading ? (
        <p
          role="status"
          className="flex items-center justify-center gap-2 py-16 font-medium text-muted-foreground"
        >
          <Spinner aria-hidden className="size-5" />
          Opening {shownName}…
        </p>
      ) : list.data ? (
        list.data.length === 0 ? (
          <Empty className="rounded-xl border-2 border-dashed border-border px-4 py-10">
            <EmptyHeader>
              <EmptyMedia
                variant="icon"
                className="size-14 rounded-lg border-2 border-border bg-chart-5 text-foreground"
              >
                <ClipboardCheck className="size-7" />
              </EmptyMedia>
              <EmptyTitle className="text-xl font-bold">
                No assignments yet
              </EmptyTitle>
              <EmptyDescription className="text-base">
                {editable
                  ? 'Add an assignment, then mark each student complete, half credit or incomplete.'
                  : 'Assignments show here once they’re added to this class.'}
              </EmptyDescription>
            </EmptyHeader>
            {editable && (
              <EmptyContent>
                <OfflineNote action="add assignments" />
                <Button
                  onClick={() => setCreating(true)}
                  disabled={!online}
                  className="h-12 rounded-lg border-2 border-border px-6 text-base font-bold shadow-sm"
                >
                  <Plus className="size-5" />
                  New assignment
                </Button>
              </EmptyContent>
            )}
          </Empty>
        ) : (
          <FilteredList
            assignments={list.data}
            categories={categories.data}
            value={category}
            onChange={setCategory}
            onEditCategories={
              editable ? () => setEditingCategories(true) : undefined
            }
            roster={classroom.students}
          />
        )
      ) : list.isError ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <p className="flex items-center gap-2 font-medium">
            <CircleAlert className="size-5 shrink-0 text-destructive" />
            {online
              ? 'Couldn’t load the assignments.'
              : 'You’re offline. Connect to the internet to see assignments.'}
          </p>
          <Button
            variant="outline"
            onClick={() => void list.refetch()}
            disabled={list.isFetching}
            className="h-11 rounded-lg border-2 border-border font-bold"
          >
            <RefreshCw className={cn(list.isFetching && 'animate-spin')} />
            Try again
          </Button>
        </div>
      ) : (
        <p
          role="status"
          className="flex items-center justify-center gap-2 py-16 font-medium text-muted-foreground"
        >
          <Spinner aria-hidden className="size-5" />
          Loading…
        </p>
      )}

      {editable && (
        <AssignmentDialog
          open={creating}
          onOpenChange={setCreating}
          classroomId={classroom.id}
          // Create & grade: on to marking students. Create stays here,
          // where the new one is now first.
          onSaved={(saved, next) => {
            if (next !== 'grade') return
            void navigate({
              to: '/assignments/$assignmentId',
              params: { assignmentId: saved.id },
            })
          }}
        />
      )}

      {editable && (
        <CategoriesDialog
          open={editingCategories}
          onOpenChange={setEditingCategories}
        />
      )}

      <SwitchClassDialog
        classrooms={me.classrooms}
        openId={shownId}
        open={switchOpen}
        onOpenChange={setSwitchOpen}
        onPick={select}
      />
    </main>
  )
}

/** The category chips, and the assignments in the one picked. */
function FilteredList({
  assignments,
  categories,
  value,
  onChange,
  onEditCategories,
  roster,
}: {
  assignments: Array<Assignment>
  /** The teacher's categories; undefined while they load. */
  categories: Array<AssignmentCategory> | undefined
  value: string
  onChange: (value: string) => void
  onEditCategories?: () => void
  roster: Array<Student>
}) {
  const options = categoryOptions(categories, assignments)
  const shown = shownCategory(value, options)
  return (
    <div className="flex flex-col gap-4">
      <CategoryFilter
        value={shown}
        onChange={onChange}
        options={options}
        onEdit={onEditCategories}
      />
      <AssignmentList
        assignments={assignments.filter((a) =>
          matchesCategory(a.category_id, shown),
        )}
        roster={roster}
      />
    </div>
  )
}

function AssignmentList({
  assignments,
  roster,
}: {
  assignments: Array<Assignment>
  roster: Array<Student>
}) {
  if (assignments.length === 0) {
    return (
      <p className="py-8 text-center font-medium text-muted-foreground">
        No assignments in this category yet.
      </p>
    )
  }
  return (
    <ul className="flex flex-col gap-3">
      {assignments.map((a) => (
        <li key={a.id}>
          <AssignmentCard assignment={a} roster={roster} />
        </li>
      ))}
    </ul>
  )
}

function AssignmentCard({
  assignment: a,
  roster,
}: {
  assignment: Assignment
  roster: Array<Student>
}) {
  const t = tally(a, roster)
  const allDone = t.total > 0 && t.complete === t.total
  return (
    <Link
      to="/assignments/$assignmentId"
      params={{ assignmentId: a.id }}
      className="flex items-center gap-3 rounded-xl border-2 border-border bg-card p-4 shadow-md transition-colors hover:bg-muted focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="min-w-0 text-lg font-bold wrap-break-word">
            {a.title}
          </h2>
          <span className="text-sm text-muted-foreground">
            {a.category}
            {a.due_on && ` · ${formatDue(a.due_on)}`}
          </span>
        </div>
        <CompletionBar tally={t} />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">{tallyText(t)}</span>
          {allDone && <Badge variant="secondary">Everyone complete</Badge>}
        </div>
      </div>
      <ChevronRight aria-hidden className="size-5 shrink-0" />
    </Link>
  )
}

function BackLink() {
  return (
    <Link
      to="/classes"
      className={cn(
        buttonVariants({ variant: 'link' }),
        'h-auto self-start px-0 text-base font-bold',
      )}
    >
      <ChevronLeft className="size-5" />
      Classes
    </Link>
  )
}

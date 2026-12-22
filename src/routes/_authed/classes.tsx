import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import {
  Archive,
  ArrowRight,
  Building2,
  CircleAlert,
  Plus,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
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
import { ArchiveClassDialog } from '#/components/archive-class-dialog'
import type { ArchiveTarget } from '#/components/archive-class-dialog'
import { ClassAssignments } from '#/components/assignments/class-assignments'
import { ClassHeader } from '#/components/class-header'
import { ClassRoster } from '#/components/class-roster'
import { connectNotice } from '#/components/classroom-connect-notice'
import { useCreateDialogs } from '#/components/create-dialogs'
import { PrintReportsDialog } from '#/components/print-reports-dialog'
import type { ReportsToPrint } from '#/components/print-reports-dialog'
import { PrintedReports } from '#/components/printed-reports'
import { SchoolPermissionPrompt } from '#/components/school-permission'
import { AdminClassNote } from '#/components/school/admin-class-note'
import { SwitchClassDialog } from '#/components/switch-class-dialog'
import { useClassroomSwitch } from '#/hooks/useClassroomSwitch'
import { assignmentsQueryOptions } from '#/lib/assignments'
import {
  classroomStatusQueryOptions,
  validateClassroomResult,
} from '#/lib/classroom'
import { canImportFromGoogle, meQueryOptions } from '#/lib/auth'
import type { Me, OpenClassroom, Student } from '#/lib/auth'
import { markTypesQueryOptions } from '#/lib/marks'
import {
  canEdit,
  canView,
  currentSpace,
  mayLoad,
  viewingAsAdmin,
} from '#/lib/workspace'

export const Route = createFileRoute('/_authed/classes')({
  // ?classroom=connected or ?classroom_error=…, from the backend after
  // "Connect Google Classroom".
  validateSearch: validateClassroomResult,
  // A co-teacher needs at least View on Classes (_authed.tsx checks).
  staticData: { feature: { key: 'classes', level: 'view' } },
  // Started early but not waited for, so the page shows at once (and
  // offline): the mark types, so the buttons are ready when a student is
  // tapped, the open class's assignments, for the list under the students,
  // and whether Google Classroom is connected, for Add Students.
  loader: ({ context }) => {
    if (!mayLoad(context.queryClient, 'classes')) return
    void context.queryClient.query(markTypesQueryOptions).catch(() => null)
    const me = context.queryClient.getQueryData(meQueryOptions.queryKey)
    const classroomId = me?.classroom?.id
    // Assignments are shared on their own: a co-teacher may have Classes
    // but not them.
    if (classroomId && mayLoad(context.queryClient, 'assignments')) {
      void context.queryClient
        .query(assignmentsQueryOptions(classroomId))
        .catch(() => null)
    }
    // Google Classroom is the owner's own account: not in someone's space,
    // and only for an account that signs in with Google.
    if (currentSpace() || (me && !canImportFromGoogle(me))) return
    void context.queryClient
      .query({ ...classroomStatusQueryOptions, retry: false })
      .catch(() => null)
  },
  component: ClassesPage,
})

function ClassesPage() {
  // GET /users/me (sends the login cookies): the teacher, their classes, and
  // the open (default) class's roster. The login check in _authed.tsx makes
  // this same request, so it has already loaded and isn't fetched twice.
  // Refetching 'me', or switching classes, updates this page.
  const { data: me } = useSuspenseQuery(meQueryOptions)

  // Logged out: the layout is already sending the teacher to /login. No
  // class: a co-teacher without Classes, whom the layout sends elsewhere, or
  // an administrator viewing a teacher with no school classes.
  if (!me?.classroom) {
    return me?.acting_for && viewingAsAdmin(me) ? (
      <NoSchoolClasses teacherName={me.acting_for.name} />
    ) : null
  }
  return <ClassesContent me={me} classroom={me.classroom} />
}

/** An administrator viewing a teacher who has no school classes. */
function NoSchoolClasses({ teacherName }: { teacherName: string }) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-10">
      <Empty className="max-w-md self-center px-0">
        <EmptyHeader>
          <EmptyMedia
            variant="icon"
            className="size-14 rounded-lg border-2 border-border bg-secondary text-foreground"
          >
            <Building2 className="size-7" />
          </EmptyMedia>
          <EmptyTitle className="text-2xl font-bold">
            No school classes yet
          </EmptyTitle>
          <EmptyDescription className="text-base">
            {teacherName} hasn’t added any classes to your school. You see only
            their school classes, never their own.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </main>
  )
}

/**
 * Until a teacher answers which of their classes are part of their school:
 * one line, to the School page where they answer.
 */
function SchoolClassesPrompt({ schoolName }: { schoolName: string }) {
  return (
    <Link
      to="/account/school"
      className="flex items-center gap-3 rounded-lg border-2 border-primary bg-primary/10 px-4 py-3 text-sm font-bold outline-none hover:bg-primary/15 focus-visible:ring-4 focus-visible:ring-ring"
    >
      <Building2 className="size-5 shrink-0" />
      <span className="min-w-0 flex-1">
        Which of your classes are part of {schoolName}? Choose once, on your
        School page.
      </span>
      <ArrowRight className="size-4 shrink-0" />
    </Link>
  )
}

function ClassesContent({
  me,
  classroom,
}: {
  me: Me
  classroom: OpenClassroom
}) {
  const { teacher } = me
  // A co-teacher with View only: see the class, change nothing.
  const editable = canEdit(me, 'classes')
  // Adding students (typed, or from Google Classroom) is in the + menu.
  const { openAddStudents, openCreateClass } = useCreateDialogs()

  // "Archive class" at the bottom. The dialog keeps the class it was opened
  // for, since another class opens as soon as archiving works.
  const [archiveTarget, setArchiveTarget] = useState<ArchiveTarget | null>(null)
  const [archiveOpen, setArchiveOpen] = useState(false)
  // After archiving, focus moves to the newly opened class's name, not back
  // to the Archive button at the bottom of the page.
  const headingRef = useRef<HTMLHeadingElement>(null)
  const justArchived = useRef(false)

  // The open class is the teacher's default on the server. Picking another
  // in the Switch dialog makes it the default and shows it here.
  const { shownId, isLoading, error, select } = useClassroomSwitch(classroom.id)
  const [switchOpen, setSwitchOpen] = useState(false)
  // While a switch loads, the header already names the picked class.
  const shownName =
    me.classrooms.find((c) => c.id === shownId)?.name ?? classroom.name

  // Print, while picking students: the dialog is for the students picked
  // then, and what it last printed stays on the page for the paper. Both
  // belong to one class, and are dropped when another class is open.
  const [printPick, setPrintPick] = useState<{
    classroomId: string
    students: Array<Student>
  } | null>(null)
  const [printOpen, setPrintOpen] = useState(false)
  const [printed, setPrinted] = useState<ReportsToPrint | null>(null)
  const pickedForPrint =
    printPick?.classroomId === classroom.id ? printPick : null
  const shownPrinted = printed?.classroomId === classroom.id ? printed : null

  function printReports(reports: ReportsToPrint) {
    // On the page before the print dialog opens; the dialog is hidden on
    // paper while it closes (styles.css).
    flushSync(() => {
      setPrintOpen(false)
      setPrinted(reports)
    })
    window.print()
  }

  // Signing in took back a request to delete the account.
  const { account } = Route.useSearch()
  const navigateHere = Route.useNavigate()
  useEffect(() => {
    if (!account) return
    toast.success('Welcome back', {
      description: 'Your account won’t be deleted. Everything is still here.',
    })
    void navigateHere({ to: '.', search: {}, replace: true })
  }, [account, navigateHere])

  // Back from "Connect Google Classroom": reopen Add Students, where the
  // Connect button and the class cards are, with how it went. Then take it
  // out of the address bar, so a reload doesn't do it again.
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const { classroom: connected, classroom_error: connectError } = search
  useEffect(() => {
    if (!connected && !connectError) return
    openAddStudents(
      connectNotice({ classroom_error: connectError }, teacher.email),
    )
    void navigate({ to: '.', search: {}, replace: true })
  }, [connected, connectError, openAddStudents, navigate, teacher.email])

  return (
    <>
      <main
        aria-busy={isLoading || undefined}
        className={cn(
          'mx-auto flex w-full max-w-5xl min-w-0 flex-1 flex-col gap-2 px-4 py-6 sm:py-8',
          // Reports to print: they're the paper, not the class grid.
          shownPrinted && 'print:hidden',
        )}
      >
        {!me.acting_for && me.school?.ask_classes && (
          <SchoolClassesPrompt schoolName={me.school.name} />
        )}

        <ClassHeader
          classroom={classroom}
          name={shownName}
          loading={isLoading}
          onSwitch={() => setSwitchOpen(true)}
          headingRef={headingRef}
          // Long names stop before the phone avatar (see _authed.tsx).
          className="max-md:pr-12"
        />

        {/* Red icon, black text: small red text on white is hard to read. */}
        {error && (
          <p
            role="alert"
            className="flex items-center gap-2 text-sm font-medium"
          >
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
        ) : classroom.students.length > 0 ? (
          // Keyed by class, so switching classes starts fresh (no picks carried
          // over).
          <ClassRoster
            key={classroom.id}
            classroom={classroom}
            readOnly={!editable}
            onPrintReports={(students) => {
              setPrintPick({ classroomId: classroom.id, students })
              setPrintOpen(true)
            }}
          />
        ) : (
          <NoStudents
            firstName={teacher.name.split(' ')[0]}
            onAdd={editable ? () => openAddStudents() : undefined}
          />
        )}

        {/* The class's newest assignments, right under the students. Not
          while there are no students: adding them comes first. Not for a
          co-teacher who wasn't given Assignments. */}
        {!isLoading &&
          classroom.students.length > 0 &&
          canView(me, 'assignments') && (
            <ClassAssignments
              // Not the roster's key: they're siblings. Starts fresh per class.
              key={`assignments-${classroom.id}`}
              classroom={classroom}
              editable={canEdit(me, 'assignments')}
              className="mt-8"
            />
          )}

        {/* At the very bottom (mt-auto), set apart by a line: it's for the
          end of the year, not everyday use. Archiving is only for your own
          classes: a co-teacher never archives the owner's. A school
          administrator has their own note here instead. */}
        {!isLoading && editable && !me.acting_for && (
          <div className="mt-auto pt-10">
            <div className="border-t-2 border-border pt-6">
              <Button
                variant="outline"
                onClick={() => {
                  setArchiveTarget({
                    id: classroom.id,
                    name: classroom.name,
                    onlyClass: me.classrooms.length <= 1,
                  })
                  setArchiveOpen(true)
                }}
                className="h-11 rounded-lg border-2 px-4 font-bold"
              >
                <Archive />
                Archive class
              </Button>
            </div>
          </div>
        )}

        {!isLoading && me.acting_for && viewingAsAdmin(me) && (
          <AdminClassNote
            classroom={classroom}
            teacherName={me.acting_for.name}
          />
        )}

        {archiveTarget && (
          <ArchiveClassDialog
            target={archiveTarget}
            open={archiveOpen}
            onOpenChange={setArchiveOpen}
            onArchived={() => {
              justArchived.current = true
              window.scrollTo({ top: 0 })
            }}
            onCreateClass={openCreateClass}
            finalFocus={() => {
              if (!justArchived.current) return true
              justArchived.current = false
              return headingRef.current
            }}
          />
        )}

        <SchoolPermissionPrompt me={me} />

        <SwitchClassDialog
          classrooms={me.classrooms}
          openId={shownId}
          open={switchOpen}
          onOpenChange={setSwitchOpen}
          onPick={select}
        />

        {pickedForPrint && (
          <PrintReportsDialog
            open={printOpen}
            onOpenChange={setPrintOpen}
            classroomId={pickedForPrint.classroomId}
            students={pickedForPrint.students}
            onPrint={printReports}
          />
        )}
      </main>

      {/* Only on paper, outside <main>, which is hidden there meanwhile. */}
      {shownPrinted && (
        <PrintedReports
          reports={shownPrinted}
          className={classroom.name}
          classrooms={me.classrooms}
          // Whose class it is, which for a co-teacher is the teacher who
          // shared it.
          teacherName={me.acting_for?.name ?? teacher.name}
        />
      )}
    </>
  )
}

function NoStudents({
  firstName,
  onAdd,
}: {
  firstName: string
  /** Left out for a co-teacher who can't add students. */
  onAdd?: () => void
}) {
  if (!onAdd) {
    return (
      <Empty className="max-w-md self-center px-0">
        <EmptyHeader>
          <EmptyMedia
            variant="icon"
            className="size-14 rounded-lg border-2 border-border bg-secondary text-foreground"
          >
            <Users className="size-7" />
          </EmptyMedia>
          <EmptyTitle className="text-2xl font-bold">
            No students yet
          </EmptyTitle>
          <EmptyDescription className="text-base">
            Students show here once they’re added to this class.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return (
    <Empty className="max-w-md self-center px-0">
      <EmptyHeader>
        <EmptyMedia
          variant="icon"
          className="size-14 rounded-lg border-2 border-border bg-secondary text-foreground"
        >
          <Users className="size-7" />
        </EmptyMedia>
        <EmptyTitle className="text-2xl font-bold">
          Welcome, {firstName}
        </EmptyTitle>
        <EmptyDescription className="text-base">
          Add your class roster to start giving students positive and negative
          marks.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {/* The same dialog as + → Add students. */}
        <Button onClick={onAdd} size="lg">
          <Plus className="size-5" strokeWidth={3} />
          Add Students
        </Button>
      </EmptyContent>
    </Empty>
  )
}

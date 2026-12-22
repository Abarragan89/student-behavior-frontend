import {
  Suspense,
  createContext,
  lazy,
  useContext,
  useMemo,
  useState,
} from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { canImportFromGoogle } from '#/lib/auth'
import type { Me } from '#/lib/auth'
import CreateClassForm from '#/components/forms/create-class-form'
import { AddStudentsPanel } from '#/components/add-students-panel'
import type { ConnectNotice } from '#/components/classroom-connect-notice'
import { ResponsiveDialog } from '#/components/responsive-dialogue'

// Loaded the first time it opens: it carries the QR code library.
const LazyAddCoteacherDialog = lazy(
  () => import('#/components/coteachers/add-coteacher-dialog'),
)

type CreateDialogs = {
  openCreateClass: () => void
  /** notice: how "Connect Google Classroom" went, shown above the Google part. */
  openAddStudents: (notice?: ConnectNotice | null) => void
  /** Your own space only: invites into someone else's are never offered. */
  openAddCoteacher: () => void
}

const CreateDialogsContext = createContext<CreateDialogs | null>(null)

/** Opens the + menu's dialogs from anywhere inside the signed-in pages. */
export function useCreateDialogs() {
  const dialogs = useContext(CreateDialogsContext)
  if (!dialogs) {
    throw new Error(
      'useCreateDialogs must be used inside CreateDialogsProvider',
    )
  }
  return dialogs
}

/**
 * The + menu's dialogs: Add Students, Create class and Add co-teacher. They
 * live here, in the signed-in layout, so they work from every page and from
 * both + buttons (top bar, and the phone bottom bar). Keyed by space in
 * _authed.tsx, so switching spaces closes them.
 */
export function CreateDialogsProvider({
  me,
  children,
}: {
  me: Me
  children: ReactNode
}) {
  const navigate = useNavigate()
  const [createClassOpen, setCreateClassOpen] = useState(false)
  const [addStudentsOpen, setAddStudentsOpen] = useState(false)
  const [notice, setNotice] = useState<ConnectNotice | null>(null)
  const [addCoteacherOpen, setAddCoteacherOpen] = useState(false)
  const [coteacherLoaded, setCoteacherLoaded] = useState(false)

  const dialogs = useMemo<CreateDialogs>(
    () => ({
      openCreateClass: () => setCreateClassOpen(true),
      openAddStudents: (next = null) => {
        setNotice(next)
        setAddStudentsOpen(true)
      },
      openAddCoteacher: () => {
        setCoteacherLoaded(true)
        setAddCoteacherOpen(true)
      },
    }),
    [],
  )
  const { classroom } = me
  // Typed names only in someone else's space: Google Classroom is theirs.
  const acting = !!me.acting_for

  // Show the class the students went into (no-op when already there).
  const goToClasses = () => void navigate({ to: '/classes' })

  return (
    <CreateDialogsContext.Provider value={dialogs}>
      {children}

      {classroom && (
        <ResponsiveDialog
          isOpen={addStudentsOpen}
          setIsOpen={(open: boolean) => {
            setAddStudentsOpen(open)
            // A connect result is only news the first time.
            if (!open) setNotice(null)
          }}
          title="Add Students"
          // Visible: the + works from any page, so say which class it's for.
          description={`To ${classroom.name}`}
          showDescription
          // Wider for the two columns of class cards. ResponsiveDialog keeps it
          // within the screen and scrolls the body.
          className="sm:max-w-2xl"
        >
          <AddStudentsPanel
            me={me}
            classroom={classroom}
            google={!acting && canImportFromGoogle(me)}
            notice={notice}
            onDismissNotice={() => setNotice(null)}
            onAdded={() => {
              // The new students are on the page by now, and a toast says how
              // many were added.
              setAddStudentsOpen(false)
              goToClasses()
            }}
            // Stays open: the cards say what was imported, and the teacher may
            // want to bring in another class.
            onImported={goToClasses}
          />
        </ResponsiveDialog>
      )}

      <ResponsiveDialog
        isOpen={createClassOpen}
        setIsOpen={setCreateClassOpen}
        title="Create class"
        description="Name your new class"
      >
        <CreateClassForm
          onSuccess={() => setCreateClassOpen(false)}
          // Only in their own space: in a co-teacher's, the server decides
          // (the owner's school class if they share that school).
          schoolName={
            !acting && me.school?.role === 'teacher'
              ? me.school.name
              : undefined
          }
        />
      </ResponsiveDialog>

      {coteacherLoaded && !acting && (
        <Suspense fallback={null}>
          <LazyAddCoteacherDialog
            open={addCoteacherOpen}
            onOpenChange={setAddCoteacherOpen}
            ownerName={me.teacher.name}
          />
        </Suspense>
      )}
    </CreateDialogsContext.Provider>
  )
}

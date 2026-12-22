import { useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FieldSeparator } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { canImportFromGoogle } from '#/lib/auth'
import type { Me, OpenClassroom } from '#/lib/auth'
import { classroomStatusQueryOptions } from '#/lib/classroom'
import { needsSchoolPermission } from '#/lib/school-permission'
import AddStudentsForm from '#/components/forms/add-students-form'
import { ConnectClassroomButton } from '#/components/connect-classroom-button'
import { ConnectNoticeAlert } from '#/components/classroom-connect-notice'
import type { ConnectNotice } from '#/components/classroom-connect-notice'
import { GoogleClassCards } from '#/components/google-class-cards'
import {
  SchoolPermissionForm,
  SchoolPermissionOwnerNote,
} from '#/components/school-permission'

/**
 * The Add Students dialog's content: type names in, or bring a class in from
 * Google Classroom underneath (or connect it first). A co-teacher in another
 * teacher's space types names only: Google Classroom is the owner's account.
 * So does a teacher who signs in with Microsoft: import checks the Google
 * account is the one they sign in with, and they have none.
 * Before the first student in a class of their own, the teacher confirms
 * their school allows it.
 */
export function AddStudentsPanel({
  me,
  classroom,
  google = true,
  notice,
  onDismissNotice,
  onAdded,
  onImported,
}: {
  me: Me
  /** The open class: typed names are added to it. */
  classroom: OpenClassroom
  /** Offer Google Classroom import. */
  google?: boolean
  /** How "Connect Google Classroom" went, when it just sent them back. */
  notice: ConnectNotice | null
  onDismissNotice: () => void
  /** After typed names are saved and on the Classes page. */
  onAdded: () => void
  /** After a Google class is imported and open. */
  onImported: () => void
}) {
  const connectHeadingId = useId()
  // Loaded ahead by the Classes page; on other pages this is its first load.
  const status = useQuery({ ...classroomStatusQueryOptions, enabled: google })

  // Set when the server asks for it anyway (importing into a class of their
  // own while a school's class is open).
  const [asked, setAsked] = useState(false)
  if (
    needsSchoolPermission(me) ||
    (asked && me.school_permission?.confirmed === false)
  ) {
    return me.acting_for ? (
      <SchoolPermissionOwnerNote ownerName={me.acting_for.name} />
    ) : (
      <SchoolPermissionForm />
    )
  }
  const onNeedPermission = () => setAsked(true)

  if (!google) {
    return (
      <div className="flex flex-col gap-4">
        <AddStudentsForm classroomId={classroom.id} onSuccess={onAdded} />
        {!me.acting_for && !canImportFromGoogle(me) && (
          <p className="text-sm text-muted-foreground">
            Importing from Google Classroom needs an account that signs in with
            Google. You can paste a class list above instead.
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8">
      <AddStudentsForm classroomId={classroom.id} onSuccess={onAdded} />

      {/* The "or" sits on the dialog's own white, not the page background. */}
      <FieldSeparator className="*:data-[slot=field-separator-content]:bg-popover">
        or
      </FieldSeparator>

      <div className="flex flex-col gap-4">
        {notice && (
          <ConnectNoticeAlert notice={notice} onDismiss={onDismissNotice} />
        )}

        {status.data?.connected ? (
          <GoogleClassCards
            openCourseId={classroom.google_course_id}
            onNeedPermission={onNeedPermission}
            onImported={onImported}
          />
        ) : status.isPending ? (
          <p
            role="status"
            className="flex items-center gap-2 text-sm font-medium text-muted-foreground"
          >
            <Spinner aria-hidden className="size-4" />
            Checking Google Classroom…
          </p>
        ) : (
          // Not connected (or the check failed): offer to connect.
          <section
            aria-labelledby={connectHeadingId}
            className="flex flex-col items-start gap-4"
          >
            <div className="flex flex-col gap-1">
              <h2 id={connectHeadingId} className="text-lg font-bold">
                Import from Google Classroom
              </h2>
              <p className="text-sm text-muted-foreground">
                Connect Google Classroom to bring in your classes and their
                students.
              </p>
            </div>
            <ConnectClassroomButton />
          </section>
        )}
      </div>
    </div>
  )
}

import { useId, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CircleAlert } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'
import { OfflineNote } from '#/components/offline-note'
import { ApiError } from '#/lib/api'
import { endSessionHere, requestAccountDeletion } from '#/lib/auth'
import type { Me } from '#/lib/auth'
import { useOnline } from '#/lib/online'

/**
 * Deletes the account, confirmed by typing its email address. It's deleted 7
 * days later, and signing in before then cancels it.
 */
export function DeleteAccountDialog({
  me,
  open,
  onOpenChange,
}: {
  me: Me
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const fieldId = useId()
  const online = useOnline()
  const queryClient = useQueryClient()
  const [typed, setTyped] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Set once it's done: there's no session any more, so closing leaves.
  const [deleteOn, setDeleteOn] = useState<Date | null>(null)
  const matches =
    typed.trim().toLowerCase() === me.teacher.email.trim().toLowerCase()
  const inSchool = !!me.school

  async function submit() {
    if (!matches || deleting || !online) return
    setDeleting(true)
    setError(null)
    try {
      const { delete_on } = await requestAccountDeletion(typed.trim())
      setDeleteOn(new Date(delete_on))
    } catch (err) {
      console.error('Deleting the account failed:', err)
      setError(errorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  function close(next: boolean) {
    if (deleting) return
    if (deleteOn) {
      void endSessionHere(queryClient)
      return
    }
    onOpenChange(next)
    if (!next) {
      setTyped('')
      setError(null)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={close}>
      <AlertDialogContent className="rounded-lg border-2 border-border ring-0">
        {deleteOn ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle className="font-bold">
                Your account will be deleted on{' '}
                {deleteOn.toLocaleDateString(undefined, {
                  month: 'long',
                  day: 'numeric',
                })}
              </AlertDialogTitle>
              <AlertDialogDescription>
                You’re signed out everywhere. Changed your mind? Sign in before
                then and it’s cancelled.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button
                onClick={() => close(false)}
                className="h-10 rounded-lg font-bold"
              >
                Done
              </Button>
            </AlertDialogFooter>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void submit()
            }}
            className="contents"
          >
            <AlertDialogHeader>
              <AlertDialogTitle className="font-bold">
                Delete your account?
              </AlertDialogTitle>
              <AlertDialogDescription>
                In 7 days this deletes your classes, students, marks, notes,
                lesson plans and conferences for good. You’re signed out
                everywhere now, and links you shared stop working. Signing in
                within the 7 days cancels it.
                {inSchool &&
                  ' Your school’s classes stay with your school for 30 days after that.'}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="flex flex-col gap-2">
              <label htmlFor={fieldId} className="text-sm font-bold">
                Type {me.teacher.email} to confirm
              </label>
              <Input
                id={fieldId}
                type="email"
                value={typed}
                onChange={(e) => {
                  setTyped(e.target.value)
                  setError(null)
                }}
                readOnly={deleting}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-11 rounded-lg border-2 border-border bg-card"
              />
            </div>
            {error && (
              <p
                role="alert"
                className="flex items-center gap-2 text-sm font-medium"
              >
                <CircleAlert className="size-4 shrink-0 text-destructive" />
                {error}
              </p>
            )}
            <OfflineNote action="delete your account" />
            <AlertDialogFooter>
              <AlertDialogCancel type="button" disabled={deleting}>
                Cancel
              </AlertDialogCancel>
              <Button
                type="submit"
                disabled={!matches || deleting || !online}
                aria-busy={deleting}
                className={cn(
                  'relative bg-destructive font-bold text-destructive-foreground hover:bg-destructive/90',
                  deleting && 'disabled:opacity-100',
                )}
              >
                <span className={cn(deleting && 'invisible')}>
                  Delete account
                </span>
                {deleting && (
                  <Spinner
                    aria-label="Deleting"
                    className="absolute inset-0 m-auto size-4"
                  />
                )}
              </Button>
            </AlertDialogFooter>
          </form>
        )}
      </AlertDialogContent>
    </AlertDialog>
  )
}

function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.reason === 'only_admin') {
      return 'You’re your school’s only administrator. Make someone else an administrator first.'
    }
    if (error.status === 400) return 'That isn’t your account’s email address.'
    if (error.status === 429) {
      return 'Too many tries for now. Try again in an hour.'
    }
    if (error.status === 401) {
      return 'Your session has ended. Sign in again first.'
    }
    return 'Something went wrong. Your account wasn’t deleted. Please try again.'
  }
  return 'Couldn’t reach the server. Check your connection and try again.'
}

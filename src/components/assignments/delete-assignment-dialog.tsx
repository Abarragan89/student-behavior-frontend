import { useMutation, useQueryClient } from '@tanstack/react-query'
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
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'
import { OfflineNote } from '#/components/offline-note'
import { ApiError } from '#/lib/api'
import { deleteAssignment, forgetAssignment } from '#/lib/assignments'
import type { Assignment } from '#/lib/assignments'
import { useOnline } from '#/lib/online'

function deleteErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return 'Your session has ended. Sign in again to delete it.'
    }
    return 'Couldn’t delete the assignment. Please try again.'
  }
  return 'Couldn’t reach the server. Check your connection and try again.'
}

/**
 * "Delete assignment?": takes the assignment away with every student’s mark
 * on it. It can't be undone, so it asks first.
 */
export function DeleteAssignmentDialog({
  open,
  onOpenChange,
  classroomId,
  assignment,
  onDeleted,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  classroomId: string
  assignment: Assignment
  /** After it's gone (deleted here, or already gone on the server). */
  onDeleted: () => void
}) {
  const queryClient = useQueryClient()
  const online = useOnline()

  const remove = useMutation({
    mutationFn: (a: Assignment) => deleteAssignment(classroomId, a.id),
    onSuccess: (_, a) => {
      onOpenChange(false)
      onDeleted()
      forgetAssignment(queryClient, classroomId, a.id)
      toast.success(`Deleted “${a.title}”`)
    },
    onError: (error, a) => {
      console.error('Deleting the assignment failed:', error)
      if (error instanceof ApiError && error.status === 404) {
        // Already deleted (in another tab, or on another device).
        onOpenChange(false)
        onDeleted()
        forgetAssignment(queryClient, classroomId, a.id)
        return
      }
      // Stays open, so it's easy to try again.
      toast.error(deleteErrorMessage(error))
    },
  })
  const deleting = remove.isPending

  return (
    <AlertDialog
      open={open}
      // Stay open while deleting, so it can't be dismissed halfway.
      onOpenChange={(next) => {
        if (!deleting) onOpenChange(next)
      }}
    >
      <AlertDialogContent className="rounded-lg border-2 border-border ring-0">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-bold wrap-break-word">
            Delete “{assignment.title}”?
          </AlertDialogTitle>
          <AlertDialogDescription>
            This removes the assignment and every student’s mark on it. It can’t
            be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <OfflineNote action="delete assignments" />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => remove.mutate(assignment)}
            disabled={deleting || !online}
            aria-busy={deleting}
            className={cn(
              'relative bg-destructive font-bold text-destructive-foreground hover:bg-destructive/90',
              deleting && 'disabled:opacity-100',
            )}
          >
            <span className={cn(deleting && 'invisible')}>
              Delete assignment
            </span>
            {deleting && (
              <Spinner
                aria-label="Deleting assignment"
                className="absolute inset-0 m-auto size-4"
              />
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

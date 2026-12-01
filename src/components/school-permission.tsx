import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'
import { OfflineNote } from '#/components/offline-note'
import { ResponsiveDialog } from '#/components/responsive-dialogue'
import { meQueryOptions } from '#/lib/auth'
import type { Me } from '#/lib/auth'
import { useOnline } from '#/lib/online'
import { confirmSchoolPermission } from '#/lib/school-permission'

/**
 * "My school allows me to use TeachForFree with my students": a checkbox,
 * never ticked for them, and Continue. Asked before the first student, and
 * of teachers who already have some.
 */
export function SchoolPermissionForm({
  onConfirmed,
  secondary,
}: {
  onConfirmed?: () => void
  /** Next to Continue, e.g. Not now. */
  secondary?: ReactNode
}) {
  const id = useId()
  const online = useOnline()
  const queryClient = useQueryClient()
  const [agreed, setAgreed] = useState(false)

  const save = useMutation({
    mutationFn: confirmSchoolPermission,
    onSuccess: () => {
      queryClient.setQueryData<Me | null>(meQueryOptions.queryKey, (me) =>
        me ? { ...me, school_permission: { confirmed: true, ask: false } } : me,
      )
      onConfirmed?.()
    },
    onError: (error) =>
      console.error('Confirming school permission failed:', error),
  })
  const saving = save.isPending

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (agreed && !saving && online) save.mutate()
      }}
      className="flex flex-col gap-4"
    >
      <p className="text-sm">
        TeachForFree keeps your students’ names, encrypted, and the marks and
        notes you give them. Schools decide which apps may hold student
        information. A first name and last initial is enough here.
      </p>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border-2 border-border bg-card px-3 py-2.5 font-bold transition-colors has-checked:border-primary has-checked:bg-primary/10 motion-reduce:transition-none">
        <input
          type="checkbox"
          checked={agreed}
          disabled={saving}
          onChange={(e) => setAgreed(e.target.checked)}
          aria-describedby={id}
          className="mt-0.5 size-5 shrink-0 accent-primary"
        />
        <span className="min-w-0 flex-1">
          My school allows me to use TeachForFree with my students.
        </span>
      </label>
      <p id={id} className="text-sm text-muted-foreground">
        Not sure? Ask your principal or school office first.
      </p>
      {save.isError && (
        <p role="alert" className="flex items-center gap-2 text-sm font-medium">
          <CircleAlert className="size-4 shrink-0 text-destructive" />
          Couldn’t save your answer. Please try again.
        </p>
      )}
      <OfflineNote action="answer" />
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button
          type="submit"
          disabled={!agreed || saving || !online}
          aria-busy={saving}
          className={cn(
            'relative h-11 rounded-lg px-6 font-bold',
            saving && 'disabled:opacity-100',
          )}
        >
          <span className={cn(saving && 'invisible')}>Continue</span>
          {saving && (
            <Spinner
              aria-label="Saving"
              className="absolute inset-0 m-auto size-5"
            />
          )}
        </Button>
        {secondary}
      </div>
    </form>
  )
}

/** What a co-teacher sees instead: only the class's teacher can answer. */
export function SchoolPermissionOwnerNote({
  ownerName,
}: {
  ownerName: string
}) {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm">
      <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>
        {ownerName} needs to confirm their school allows TeachForFree before
        students can be added. Ask them to open Add Students.
      </span>
    </p>
  )
}

// "Not now" lasts until the app is opened again.
let putOff = false

/**
 * Asks a teacher who already has students of their own. "Not now" closes it
 * until the next visit, so nobody is locked out of a class they're teaching.
 */
export function SchoolPermissionPrompt({ me }: { me: Me }) {
  const online = useOnline()
  const [open, setOpen] = useState(!putOff)
  const ask = !me.acting_for && me.school_permission?.ask === true

  function close() {
    putOff = true
    setOpen(false)
  }

  return (
    <ResponsiveDialog
      isOpen={ask && open && online}
      setIsOpen={(next: boolean) => {
        if (!next) close()
      }}
      title="Does your school allow TeachForFree?"
      description="We ask every teacher once. Your classes keep working either way."
      showDescription
    >
      <SchoolPermissionForm
        onConfirmed={close}
        secondary={
          <Button
            type="button"
            variant="outline"
            onClick={close}
            className="h-11 rounded-lg border-2 px-6 font-bold"
          >
            Not now
          </Button>
        }
      />
    </ResponsiveDialog>
  )
}

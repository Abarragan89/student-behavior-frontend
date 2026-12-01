import { useMutation } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'
import { downloadErrorMessage } from '#/lib/export'
import { useOnline } from '#/lib/online'

/** Makes a copy and saves it as a file. */
export function DownloadButton({
  label,
  done,
  doneDescription,
  download,
  className,
}: {
  label: string
  /** The toast once it's saved. */
  done: string
  doneDescription: string
  download: () => Promise<void>
  className?: string
}) {
  const online = useOnline()
  const copy = useMutation({
    mutationFn: download,
    onSuccess: () => toast.success(done, { description: doneDescription }),
    onError: (error) => {
      console.error('Download failed:', error)
      toast.error(downloadErrorMessage(error))
    },
  })
  const busy = copy.isPending

  return (
    <Button
      variant="outline"
      onClick={() => copy.mutate()}
      disabled={busy || !online}
      aria-busy={busy}
      className={cn(busy && 'disabled:opacity-100', className)}
    >
      {busy ? (
        <Spinner aria-label="Making a copy" className="size-5" />
      ) : (
        <Download className="size-5" />
      )}
      {label}
    </Button>
  )
}

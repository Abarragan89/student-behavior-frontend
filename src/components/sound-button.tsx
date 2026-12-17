import { Volume2, VolumeX } from 'lucide-react'
import { cn } from '@/lib/utils'
import { setMarkSoundsMuted, useMarkSoundsMuted } from '#/lib/sounds'

/**
 * Turns the sound marks make on or off (see src/lib/sounds.ts), on this
 * device. Pressed means on. In the roster's toolbar from `sm` up; on phones
 * it's in the mark picker instead, leaving the toolbar room for its tabs.
 */
export function SoundButton({ className }: { className?: string }) {
  const muted = useMarkSoundsMuted()

  return (
    <button
      type="button"
      aria-label="Mark sounds"
      aria-pressed={!muted}
      title={muted ? 'Sounds off' : 'Sounds on'}
      onClick={() => setMarkSoundsMuted(!muted)}
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-lg text-primary outline-none hover:bg-muted focus-visible:ring-4 focus-visible:ring-ring',
        className,
      )}
    >
      {muted ? (
        <VolumeX className="size-5" aria-hidden />
      ) : (
        <Volume2 className="size-5" aria-hidden />
      )}
    </button>
  )
}

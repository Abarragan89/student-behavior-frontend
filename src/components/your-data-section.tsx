import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { DownloadButton } from '#/components/download-button'
import { OfflineNote } from '#/components/offline-note'
import { downloadMyData } from '#/lib/export'

/** Account page: a copy of everything, for the teacher to keep. */
export function YourDataSection() {
  return (
    <Card className="gap-4 rounded-lg border-2 border-border shadow-md ring-0 [--card-spacing:--spacing(6)]">
      <CardHeader>
        <CardTitle className="text-lg font-bold">Your data</CardTitle>
        <CardDescription>
          Download a copy of everything in your account, as a ZIP of spreadsheet
          files. It holds students’ names and notes and isn’t encrypted, so keep
          it somewhere your school allows.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-start gap-3">
        <DownloadButton
          label="Download your data"
          done="Your copy is ready"
          doneDescription="It holds students’ names and notes. Keep it somewhere safe."
          download={downloadMyData}
          className="h-11 rounded-lg border-2 px-4 font-bold"
        />
        <OfflineNote action="download your data" />
      </CardContent>
    </Card>
  )
}

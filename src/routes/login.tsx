import { createFileRoute, redirect } from '@tanstack/react-router'
import { ArrowLeft, CircleAlert, Download } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { SignInButtons } from '#/components/link-page'
import { Wordmark } from '#/components/Wordmark'
import { signedInTeacher } from '#/lib/auth'
import { acceptAfterSignIn, pendingInvite } from '#/lib/invite'
import { joinAfterSignIn, pendingJoin, pendingSchoolDraft } from '#/lib/school'
import { SCHOOL_SIGNUPS_OPEN } from '#/lib/school-signups'
import { usePwaInstall } from '#/lib/pwa-install'
import {
  InstallAppDialog,
  useInstallApp,
} from '#/components/install/install-app'

// Codes the Go backend puts in /login?error=… when signing in fails.
const errorMessages: Record<string, string> = {
  google_denied: 'Google sign-in was cancelled. Try again when you’re ready.',
  microsoft_denied:
    'Microsoft sign-in was cancelled. Try again when you’re ready. If Microsoft said your school has to approve TeachForFree first, ask your school’s IT team, or continue with Google.',
  microsoft_unavailable:
    'Signing in with Microsoft isn’t available yet. Please continue with Google.',
  // The email belongs to an account that signs in the other way.
  use_google:
    'Your email address already has a TeachForFree account, and it signs in with Google. Continue with Google instead.',
  use_microsoft:
    'Your email address already has a TeachForFree account, and it signs in with Microsoft. Continue with Microsoft instead.',
  no_verified_email:
    'That account didn’t give us an email address we could confirm. Try another account. If it’s your school’s Microsoft account, your school’s IT team may need to confirm its email domain with Microsoft.',
  login_failed: 'Something went wrong signing in. Please try again.',
  account_conflict:
    'That email is already linked to a different account. Try another account.',
  server_error: 'Something went wrong on our side. Please try again.',
  rate_limited:
    'Too many sign-ins from your network just now. Wait a minute, then try again.',
  account_disabled:
    'This account has been turned off. If you think that’s a mistake, email a.barragan.89@gmail.com.',
}

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { error?: string } => ({
    error: typeof search.error === 'string' ? search.error : undefined,
  }),
  // Already signed in: go to Classes, or back to what this tab is holding (a
  // co-teacher invite, a school's join link, a school being started). The
  // page still shows right away if the backend is down or offline.
  beforeLoad: async ({ context }) => {
    const user = await signedInTeacher(context.queryClient)
    if (user) throw redirect({ to: pending()?.page ?? '/classes' })
  },
  component: LoginPage,
})

/**
 * What this tab is holding while signing in, if anything: where to come back
 * to, the backend's name for it (?next=), and what to say.
 */
function pending() {
  if (pendingInvite()) {
    return {
      page: '/invite',
      next: 'invite',
      onClick: acceptAfterSignIn,
      text: 'Signing in brings you back to your co-teacher invite.',
    } as const
  }
  if (pendingJoin()) {
    return {
      page: '/join',
      next: 'join',
      onClick: joinAfterSignIn,
      text: 'Signing in brings you back to your school’s join link.',
    } as const
  }
  if (SCHOOL_SIGNUPS_OPEN && pendingSchoolDraft()) {
    return {
      page: '/school/start',
      next: 'school-start',
      onClick: undefined,
      text: 'Signing in brings you back to starting your school.',
    } as const
  }
  return null
}

function LoginPage() {
  const { error } = Route.useSearch()
  // In the installed app, home is this page, so there's nowhere to go back to.
  const { standalone } = usePwaInstall()
  // Signing in failed on the way to an invite, a join link or a new school:
  // trying again still comes back to it.
  const held = pending()

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-background px-4 py-12 text-foreground">
      {/* A full page load: the homepage is a separate page (site/). */}
      <a href="/" aria-label="TeachForFree home">
        <Wordmark className="h-24" />
      </a>

      <Card className="w-full max-w-sm rounded-lg border-2 border-border shadow-md ring-0 [--card-spacing:--spacing(6)]">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold">Sign in</CardTitle>
          <CardDescription className="text-base">
            New to TeachForFree? Signing in creates your free account.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {error && (
            <Alert
              variant="destructive"
              // Red title and icon; the explanation stays black, since small
              // red text on white is hard to read.
              className="rounded-lg border-2 *:data-[slot=alert-description]:text-foreground"
            >
              <CircleAlert />
              <AlertTitle>Couldn’t sign you in</AlertTitle>
              <AlertDescription>
                {errorMessages[error] ?? errorMessages.login_failed}
              </AlertDescription>
            </Alert>
          )}

          {held && (
            <p className="text-center text-sm font-medium">{held.text}</p>
          )}
          <SignInButtons
            next={held?.next}
            onClick={held?.onClick}
            note={null}
          />
        </CardContent>
      </Card>

      {!standalone && (
        <>
          <InstallAppPrompt />
          <a
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Back to home
          </a>
        </>
      )}
    </main>
  )
}

/** "Download the app" under the sign-in card, for teachers on the website. */
function InstallAppPrompt() {
  const { visible, start, dialogProps } = useInstallApp()
  if (!visible) return null

  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-2 text-center">
      <p className="text-sm font-medium text-muted-foreground">
        Using your phone in class?
      </p>
      <Button
        variant="outline"
        onClick={start}
        className="h-12 w-full rounded-lg border-2 border-border bg-card text-base font-bold text-card-foreground shadow-md"
      >
        <Download />
        Download the app
      </Button>
      <InstallAppDialog {...dialogProps} />
    </div>
  )
}

import { isIos, isStandalone } from '#/lib/pwa-install'

// A workaround for a WebKit bug that Apple hasn't fixed (reported on iOS 17,
// 18 and 26). Remove it once iOS fixes the bug.
//
// The installed iPhone app can come back from the background, or out from
// under the keyboard, with a stale viewport: too short (innerHeight,
// visualViewport.height and 100dvh all about 59px shy) or still shifted up
// (visualViewport.offsetTop above 0). The phone bottom bar (BottomNav,
// position: fixed; bottom: 0) is placed against that viewport, so it floats
// partway up the page once the page is scrolled. Hiding the page and showing
// it again, in one go, makes WebKit measure the screen again.
//
// Reported NOT to work, so don't swap this for: scrollTo(0, 0),
// visualViewport listeners alone, interactive-widget=resizes-visual in the
// viewport tag, position: fixed on html and body, or height: 100% all the
// way up.

/** The keyboard takes a moment to go, and the app to come back. */
const SETTLE_MS = 150
/** A smaller loss is rounding. */
const TOLERANCE_PX = 4

/** Inputs that never bring up the keyboard, or a picker in its place. */
const UNTYPED_INPUTS = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
])

/** The keyboard (or a picker) is up: it shrinks the screen on purpose. */
function isTyping(): boolean {
  const field = document.activeElement
  if (field instanceof HTMLInputElement) return !UNTYPED_INPUTS.has(field.type)
  return (
    field instanceof HTMLTextAreaElement ||
    field instanceof HTMLSelectElement ||
    (field instanceof HTMLElement && field.isContentEditable)
  )
}

/**
 * In the installed iPhone or iPad app, checks for the stale viewport after
 * the keyboard closes and after the app comes back, and when it finds it,
 * makes WebKit measure the screen again. Does nothing anywhere else.
 *
 * `getPage` gives the element that wraps the whole page and the bottom bar.
 * This sets its style directly, so React must not manage that element's
 * style (no style prop), or the two would fight. Returns the cleanup, for
 * useEffect.
 *
 * Side effect: a scrolling box inside the page (overflow: auto) goes back to
 * its top whenever this runs. Dialogs and drawers are portals outside the
 * page, so they're left alone.
 */
export function healViewportOnIos(
  getPage: () => HTMLElement | null,
): () => void {
  if (!isIos() || !isStandalone()) return () => {}

  // The tallest the screen has been at each width: turning the phone changes
  // both.
  const tallest = new Map<number, number>()
  const remember = () => {
    const { innerWidth, innerHeight } = window
    tallest.set(innerWidth, Math.max(tallest.get(innerWidth) ?? 0, innerHeight))
  }
  const isOff = () => {
    const viewport = window.visualViewport
    // Only at normal zoom: zooming in moves it on purpose.
    const shifted =
      viewport !== null && viewport.scale === 1 && viewport.offsetTop > 1
    const lost = (tallest.get(window.innerWidth) ?? 0) - window.innerHeight
    return shifted || lost > TOLERANCE_PX
  }

  // Runs after every keyboard close and every return to the app, not just
  // the first: the bug can come back any time.
  const heal = () => {
    remember()
    const page = getPage()
    if (!page || isTyping() || !isOff()) return
    const { scrollX, scrollY } = window
    const display = page.style.display
    page.style.display = 'none'
    void page.offsetHeight // lays the screen out with the page gone
    page.style.display = display
    // With the page gone the scroll fell to the top: put it back. 'instant',
    // or the scroll-smooth on <html> (app.html) would animate it. All before
    // the next paint, so nothing blinks.
    window.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' })
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  const healSoon = () => {
    clearTimeout(timer)
    timer = setTimeout(heal, SETTLE_MS)
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible') healSoon()
  }

  remember()
  window.addEventListener('resize', remember)
  document.addEventListener('focusout', healSoon)
  document.addEventListener('visibilitychange', onVisible)
  return () => {
    clearTimeout(timer)
    window.removeEventListener('resize', remember)
    document.removeEventListener('focusout', healSoon)
    document.removeEventListener('visibilitychange', onVisible)
  }
}

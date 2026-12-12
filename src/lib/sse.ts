// Live updates as Server-Sent Events, read with fetch() (EventSource can't
// send headers: a family's code, or a co-teacher's X-Acting-For). Shared by
// the families' conference page (conference-stream.ts) and the grading page
// (assignment-stream.ts): the parser, the status a page shows, and the
// timing for reconnecting.

export type StreamStatus =
  | 'connecting'
  | 'live'
  | 'reconnecting'
  /** The stream keeps failing; the page is asking every 30 seconds. */
  | 'polling'
  /** The tab is in the background. */
  | 'paused'
  /**
   * What the page watches is gone: a family's code replaced (or the student
   * or conference removed), or a deleted assignment.
   */
  | 'gone'
  /** Every time is over: nothing left to watch. */
  | 'ended'

/** Read through a function, so TypeScript doesn't assume it stays the same. */
export const isHidden = () => document.visibilityState === 'hidden'

/** No bytes for this long (heartbeats come every 20s): the stream is stuck. */
export const WATCHDOG_MS = 45_000
/** Failures in a row before the page starts asking on its own. */
export const POLL_AFTER = 3

/** 1s, 2s, 4s… up to 30s, spread out so a school's phones don't retry at once. */
export function backoff(failures: number) {
  const cap = Math.min(30_000, 1000 * 2 ** Math.max(0, failures - 1))
  return 500 + Math.random() * cap
}

export type SseEvent = { event: string; data: string }

/**
 * Splits a Server-Sent Events stream into events. Text arrives in arbitrary
 * pieces; push each piece and get back the events it completed. Comment
 * lines (heartbeats) produce nothing.
 */
export class SseParser {
  private buffer = ''
  private event = ''
  private data: Array<string> = []

  push(chunk: string): Array<SseEvent> {
    this.buffer += chunk
    const lines = this.buffer.split(/\r\n|\r|\n/)
    // The last piece may be half a line.
    this.buffer = lines.pop() ?? ''
    const out: Array<SseEvent> = []
    for (const line of lines) {
      if (line === '') {
        if (this.data.length > 0 || this.event) {
          out.push({
            event: this.event || 'message',
            data: this.data.join('\n'),
          })
        }
        this.event = ''
        this.data = []
        continue
      }
      if (line.startsWith(':')) continue
      const colon = line.indexOf(':')
      const field = colon === -1 ? line : line.slice(0, colon)
      const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '')
      if (field === 'event') this.event = value
      else if (field === 'data') this.data.push(value)
    }
    return out
  }
}

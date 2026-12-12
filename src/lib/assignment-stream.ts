import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { apiErrorFrom, apiStream } from './api'
import { STATUS_MUTATION_KEY, assignmentsQueryOptions } from './assignments'
import type { Assignment } from './assignments'
import { POLL_AFTER, SseParser, WATCHDOG_MS, backoff, isHidden } from './sse'
import type { StreamStatus } from './sse'

// Live grading: while a teacher has an assignment open, the server sends it
// again whenever anyone marks a student (a co-teacher, or the teacher on
// another device), so two people can grade one stack at once. See
// docs/live-grading.md.
//
// Server-Sent Events read with fetch() (sse.ts), like the families'
// conference page: EventSource can't send a co-teacher's X-Acting-For. If
// the stream can't get through, the page asks every 30 seconds instead
// (assignments.$assignmentId.tsx). Taps never depend on it: each is saved
// on its own, and one made from an out-of-date screen is skipped by the
// server, not saved over someone else's.

/** Keeps one assignment of the class's list current while it's on screen. */
export function useAssignmentStream(
  classroomId: string,
  assignmentId: string,
): StreamStatus {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<StreamStatus>('connecting')

  useEffect(() => {
    let stopped = false
    let running = false
    let controller: AbortController | null = null
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    let failures = 0
    // Through a function: gone() changes it from inside callbacks, which
    // TypeScript's narrowing doesn't see.
    const isStopped = () => stopped
    const { queryKey } = assignmentsQueryOptions(classroomId)
    const path = `/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/stream`
    const refetchList = () =>
      void queryClient.invalidateQueries({ queryKey, exact: true })

    // The assignment as the server has it now, into the class's list.
    const accept = (fresh: Assignment) => {
      // This device's own taps are still saving, so the screen is ahead of
      // the event. The refetch once the last one is in (useSetStatuses)
      // brings in whatever this skips.
      if (queryClient.isMutating({ mutationKey: STATUS_MUTATION_KEY }) > 0) {
        return
      }
      queryClient.setQueryData<Array<Assignment>>(queryKey, (list) =>
        list?.map((a) => (a.id === fresh.id ? fresh : a)),
      )
    }
    // Deleted (or no longer this teacher's to see): the refetch takes it
    // off the list, and the page says it isn't here.
    const gone = () => {
      stopped = true
      setStatus('gone')
      refetchList()
    }

    async function connect() {
      if (stopped || running) return
      if (isHidden()) {
        setStatus('paused')
        return
      }
      running = true
      const ctrl = new AbortController()
      controller = ctrl
      let watchdog: ReturnType<typeof setTimeout> | undefined
      const feed = () => {
        clearTimeout(watchdog)
        watchdog = setTimeout(() => ctrl.abort(), WATCHDOG_MS)
      }
      // When to try again, in ms; null: don't.
      let next: number | null = null
      try {
        feed()
        const res = await apiStream(path, ctrl.signal)
        if (res.status === 404 || res.status === 403) {
          gone()
          return
        }
        if (!res.ok || !res.body) {
          failures++
          next = apiErrorFrom(res).retryAfterMs ?? backoff(failures)
          return
        }
        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        const parser = new SseParser()
        let delivered = false
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          feed()
          for (const ev of parser.push(
            decoder.decode(value, { stream: true }),
          )) {
            if (ev.event === 'statuses') {
              accept(JSON.parse(ev.data) as Assignment)
              delivered = true
              failures = 0
              setStatus('live')
            } else if (ev.event === 'gone') {
              gone()
              ctrl.abort()
              return
            } else if (ev.event === 'bye') {
              // The server is ending the stream (a restart, or its regular
              // limit): come straight back.
              next = 0
            }
          }
        }
        // Ended without a bye: a proxy cut it.
        if (next === null) {
          if (delivered) next = 1000
          else next = backoff(++failures)
        }
      } catch {
        if (isStopped()) return
        next = backoff(++failures)
      } finally {
        clearTimeout(watchdog)
        running = false
        controller = null
        if (!isStopped() && next !== null && !isHidden()) {
          setStatus(failures >= POLL_AFTER ? 'polling' : 'reconnecting')
          clearTimeout(retryTimer)
          retryTimer = setTimeout(() => void connect(), next)
        }
      }
    }

    // In the background, phones cut connections anyway: let go, and catch
    // up on the way back.
    const onVisibility = () => {
      if (stopped) return
      if (isHidden()) {
        clearTimeout(retryTimer)
        controller?.abort()
        setStatus('paused')
      } else {
        failures = 0
        refetchList()
        if (!running) void connect()
      }
    }
    const onOnline = () => {
      if (stopped || running) return
      clearTimeout(retryTimer)
      void connect()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('online', onOnline)
    void connect()

    return () => {
      stopped = true
      clearTimeout(retryTimer)
      controller?.abort()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('online', onOnline)
    }
  }, [classroomId, assignmentId, queryClient])

  return status
}

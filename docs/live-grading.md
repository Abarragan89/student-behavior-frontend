# Live grading: two teachers on one assignment

**Status: built** (2026-12-11). Written first as the design, then built as described here. It explains how the grading page (`/assignments/<id>`) updates live, so a teacher and a co-teacher can grade the same assignment at once. It explains the ideas, shows the code, and ends with whether this is the right way to do it ([Is this the right choice?](#10-is-this-the-right-choice)).

**Short answer:** yes. Postgres tells the servers something changed (LISTEN/NOTIFY), and the servers tell the browsers (Server-Sent Events). The app already works this way for families on the conference sign-up page, so most of this is copying a pattern that is already running in production.

---

## 1. First, the words

"Postgres server actions" isn't a Postgres feature, but it's close to two real things:

| Term                                 | What it is                                                                                                                       | Used here?                                                                                                   |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **LISTEN / NOTIFY**                  | Postgres's built-in way to say "something changed" to any program connected to the database. Usually sent by a **trigger**.      | **Yes.** This is the "Postgres" part.                                                                        |
| **Trigger**                          | A function Postgres runs by itself whenever a row is inserted, updated or deleted.                                               | **Yes.** It sends the NOTIFY, so no Go code can forget to.                                                   |
| **Server Actions**                   | A React/Next.js feature: a form calls a function that runs on the server. It's a request and an answer, nothing more.            | **No.** This app is a Vite single-page app talking to a Go API, and Server Actions don't push anything live. |
| **Server-Sent Events (SSE)**         | An HTTP response that never finishes: the server writes a new message into it whenever it wants. One way only, server → browser. | **Yes.** This is how the browser hears about changes.                                                        |
| **WebSockets**                       | A two-way connection: browser and server can both send messages at any time.                                                     | No (see [section 10](#10-is-this-the-right-choice)).                                                         |
| **Polling**                          | The browser asks "anything new?" every few seconds.                                                                              | Only as a backup when the live connection can't get through.                                                 |
| **Logical replication** ("realtime") | Postgres streams every row change to a subscriber. This is what Supabase Realtime is built on.                                   | No. It's far more setup, and NOTIFY is enough here.                                                          |

> The key idea: **LISTEN/NOTIFY and SSE aren't alternatives to each other.** They do two different jobs. NOTIFY tells _the servers_ that something changed. SSE (or WebSockets, or polling) tells _the browsers_.

## 2. The two problems, kept apart

"Two teachers grading at once without overwriting each other" is really two problems.

### Problem 1: not overwriting each other (about writes)

**This is already mostly solved.** A tap doesn't send the whole class's statuses. It sends only the student who was tapped:

```json
PUT /classrooms/{id}/assignments/{assignmentID}/statuses
{ "statuses": [{ "student_id": "…ava…", "status": "complete" }] }
```

The server saves each named student on its own row (`INSERT … ON CONFLICT DO UPDATE` in `SetStatuses`). So when you mark Ava while your co-teacher marks Ben, both are saved, even today, with no live updates.

What's left:

- **The same student, at the same moment.** You mark Ava _complete_, your co-teacher marks her _incomplete_ a second later. The last one to arrive wins, without either of you being told.
- **"Mark the rest complete" from an out-of-date screen.** It marks everyone _your_ screen shows as not marked. If your co-teacher marked Ben _incomplete_ ten seconds ago and your screen hasn't caught up, Ben is overwritten.

Live updates make both much rarer: your screen is never more than a fraction of a second behind. The [same-student guard](#87-the-same-student-guard-recommended) closes them completely.

### Problem 2: seeing each other's taps (about reads)

**This is the new part.** Today your co-teacher's taps reach your screen only when the page refetches: when the data is older than 15 seconds (`SHARED_STALE_MS`) and you come back to the tab, or after your own taps. Live updates bring them over within about a fifth of a second.

## 3. The big picture

```
 Teacher B's phone                    API server 1                         Postgres
 ─────────────────                    ────────────                         ────────
 taps "Complete" for Ava
   │  (shows at once: optimistic)
   └── PUT …/statuses ──────────────▶ SetStatuses ── INSERT … ─────────▶ assignment_statuses
                                                                            │
                                                                            │ trigger runs:
                                                                            │ pg_notify('assignment_changed', '<assignment id>')
                                                                            │
                                                                       COMMIT: the notification goes out
                                                                            │
                         ┌──────────────────────────────────────────────────┤ to every connection
                         ▼                                                  ▼ that ran LISTEN
                  API server 1: hub                                  API server 2: hub
                  (its own LISTEN connection)                        (its own LISTEN connection)
                         │ is anyone here watching this assignment?        │
                         │ yes → read it once                              │
                         ▼                                                  ▼
                  each open grading page's stream                    each open grading page's stream
                         │
                         │  event: statuses
                         │  data: {"id":"…","complete":["…ava…"],…}
                         ▼
                  Teacher A's laptop
                  setQueryData → Ava's row turns green
```

From the tap to the other screen takes about **150–300 ms**: the PUT, the commit, a 100 ms pause that gathers a burst of taps into one read, the read itself, and the event's trip to the browser.

**Why every server listens:** production may run more than one copy of the API. Teacher B's PUT might reach server 1 while teacher A's stream is connected to server 2. Postgres sends the notification to every listener, so whichever server has the page open hears it.

## 4. Postgres LISTEN/NOTIFY, explained

### The syntax

```sql
LISTEN assignment_changed;                       -- this connection wants these
NOTIFY assignment_changed, 'some text';          -- tell every listener
SELECT pg_notify('assignment_changed', 'text');  -- the same, as a function (usable in triggers and with variables)
UNLISTEN assignment_changed;                     -- stop
```

A **channel** (`assignment_changed`) is just a name. Nothing has to be created first. The **payload** is a short piece of text.

### The rules that matter

1. **Sent only on COMMIT.** A NOTIFY inside a transaction waits until the transaction commits, and is thrown away if it rolls back. So a page never hears about a change that didn't happen.
2. **Repeats are merged.** The same channel and payload sent several times in one transaction go out once. "Mark the rest complete" changes 25 rows but sends **one** notification.
3. **Nothing is stored.** A program that wasn't listening at that moment never gets it. So after reconnecting, the hub re-reads every assignment it has pages for, in case it missed something.
4. **Payloads are small and public.** Under 8000 bytes, not encrypted, and readable by any program on the database that listens. **Send IDs only, never names, titles or statuses.** The hub reads the real data itself, through the normal code that decrypts it.
5. **A listener needs its own connection.** LISTEN belongs to one connection, and the pool hands connections back and forth. So the hub opens one connection of its own, outside the pool. (This is also why LISTEN doesn't work through PgBouncer in transaction mode.)
6. **Triggers catch everything.** Including changes Postgres makes by itself: removing a student from the class deletes their statuses (`ON DELETE CASCADE`), and the trigger still fires.

### Try it yourself

Open two terminals on your **dev** database:

```sh
psql "$DATABASE_URL"
```

In the first:

```sql
LISTEN assignment_changed;
```

In the second:

```sql
NOTIFY assignment_changed, 'hello';
```

Back in the first, press Enter (psql only checks for notifications after a command):

```
Asynchronous notification "assignment_changed" with payload "hello" received from server process with PID 51234.
```

Now try it in a transaction in the second terminal. Nothing arrives until `COMMIT`, and nothing at all after `ROLLBACK`:

```sql
BEGIN;
NOTIFY assignment_changed, 'only if I commit';
ROLLBACK;
```

## 5. Server-Sent Events, explained

An SSE response is an ordinary `GET` whose response is never finished. The server keeps the connection open and writes messages into it:

```
HTTP/1.1 200 OK
Content-Type: text/event-stream
Cache-Control: no-store, no-transform

event: statuses
data: {"id":"0193…","title":"Worksheet p. 42","complete":["0192…"],"half_credit":[],"incomplete":[]}

: ping

event: statuses
data: {"id":"0193…","title":"Worksheet p. 42","complete":["0192…","0194…"],"half_credit":[],"incomplete":[]}

event: bye
data: {}
```

- `event:` names the message, `data:` carries it (here, JSON), and **a blank line ends it**.
- A line starting with `:` is a comment. The server sends `: ping` every 20 seconds as a **heartbeat**, because proxies like Cloudflare close connections that stay quiet for 100 seconds.
- It's plain HTTP, so cookies, CORS, Traefik and Cloudflare all work as they do for any other request.

**Why `fetch()` and not `EventSource`:** browsers have a built-in `EventSource` for SSE, but it can't send custom headers. A co-teacher's requests carry `X-Acting-For` (whose classes they're working in), so the stream is read with `fetch()` and the app's own `SseParser` in [src/lib/sse.ts](../src/lib/sse.ts), the way the conference page already does.

## 6. Where this already runs: conference sign-ups

Families moving their conference time see other families' moves live. That feature already has every piece:

| Piece                           | Conference code (copy from here)                                                                                                              |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Triggers that NOTIFY            | `student-behavior-go-backend/internal/database/migrations/000016_parent_conferences.up.sql` (end of file)                                     |
| Hub: LISTEN, reconnect, fan-out | `student-behavior-go-backend/internal/conference/hub.go`                                                                                      |
| SSE handler                     | `student-behavior-go-backend/internal/conference/stream.go`                                                                                   |
| Tests                           | `student-behavior-go-backend/internal/conference/stream_test.go` (incl. two servers, a killed listener)                                       |
| Browser side                    | [src/lib/conference-stream.ts](../src/lib/conference-stream.ts), used in [family-page.tsx](../src/components/conference-link/family-page.tsx) |

Live grading is the same design with "conference" swapped for "assignment".

## 7. The workflow, step by step

**Opening the page**

1. The page loads the class's assignments as it does today (`GET /classrooms/{id}/assignments`) and shows them.
2. It opens the stream: `GET /classrooms/{id}/assignments/{assignmentID}/stream`.
3. The server **subscribes first, then reads** the assignment and sends it as the first `statuses` event. In that order, a tap made between the two still arrives (at worst as one extra, identical event). In the other order it could slip through the gap.

**Your co-teacher taps**

4. Their screen changes at once (the optimistic update in `useSetStatuses`), and their PUT is saved.
5. The trigger's NOTIFY goes out on commit. Every server's hub hears `assignment_changed` with the assignment's ID.
6. Your server's hub has a page watching it. It waits 100 ms (in case more taps are coming), reads the assignment once, and hands it to every page on that server watching it.
7. Your stream writes `event: statuses`. Your browser puts it in the cache (`setQueryData`) and the row changes.
8. Their own stream gets the same event. It matches what their screen already shows.

**While your own taps are saving,** incoming events are skipped. Your screen is ahead of the server for those few hundred milliseconds, and an event could briefly undo your tap. Once your last tap is saved, the page refetches anyway (as it does today), which brings in anything skipped.

**Other moments**

| Moment                            | What happens                                                                                                                                                         |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| You switch tabs or lock the phone | The page lets the stream go (phones cut it anyway). Coming back, it refetches and reconnects.                                                                        |
| Wi-Fi drops                       | Nothing arrives, so after 45 s the page's watchdog gives up and retries: 1 s, 2 s, 4 s… up to 30 s.                                                                  |
| Three failures in a row           | The page shows "Reconnecting…" and refetches every 30 seconds until the stream is back.                                                                              |
| The server restarts (a deploy)    | Before stopping, it sends `bye`. The page reconnects at once, to whichever server is up.                                                                             |
| Someone deletes the assignment    | Its row's trigger fires. The hub finds it gone and sends `gone`. The page shows "This assignment isn't here."                                                        |
| 15 minutes pass                   | The server ends the stream with `bye` (±2 minutes, so a school's pages don't all reconnect together). Reconnecting re-checks the login, which only lasts 15 minutes. |

## 8. The code, layer by layer

What follows is the code as it would be written in this codebase. Names match the real files.

### 8.1 The trigger (migration `000046_assignment_notify`)

Two functions, because an `assignments` row has no `assignment_id` column. The conference migration splits them the same way.

`internal/database/migrations/000046_assignment_notify.up.sql`:

```sql
-- Wakes live grading pages (internal/assignment/hub.go) whenever a status or
-- an assignment changes, including changes Postgres makes by itself, like a
-- removed student's statuses going with them. NOTIFY is delivered only when
-- the transaction commits, and repeats within one transaction are sent once,
-- so "Mark the rest complete" is one notification. The payload is only the
-- assignment ID: never a title or a status.
CREATE OR REPLACE FUNCTION assignment_notify_status() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        PERFORM pg_notify('assignment_changed', OLD.assignment_id::text);
    ELSE
        PERFORM pg_notify('assignment_changed', NEW.assignment_id::text);
    END IF;
    RETURN NULL;
END
$$;

CREATE OR REPLACE FUNCTION assignment_notify_self() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        PERFORM pg_notify('assignment_changed', OLD.id::text);
    ELSE
        PERFORM pg_notify('assignment_changed', NEW.id::text);
    END IF;
    RETURN NULL;
END
$$;

CREATE OR REPLACE TRIGGER assignment_statuses_notify
    AFTER INSERT OR UPDATE OR DELETE ON assignment_statuses
    FOR EACH ROW EXECUTE FUNCTION assignment_notify_status();

-- A new assignment has no page open yet; an edited one updates its pages,
-- and a deleted one ends them.
CREATE OR REPLACE TRIGGER assignments_notify
    AFTER UPDATE OR DELETE ON assignments
    FOR EACH ROW EXECUTE FUNCTION assignment_notify_self();
```

`000046_assignment_notify.down.sql`:

```sql
DROP TRIGGER IF EXISTS assignments_notify ON assignments;
DROP TRIGGER IF EXISTS assignment_statuses_notify ON assignment_statuses;
DROP FUNCTION IF EXISTS assignment_notify_self();
DROP FUNCTION IF EXISTS assignment_notify_status();
```

- **`AFTER`, not `BEFORE`:** the change has happened. The trigger only reports it.
- **`RETURN NULL`:** an AFTER trigger's return value is ignored.
- **`FOR EACH ROW`:** runs once per changed row. Because repeats are merged, 25 rows still make one notification.

### 8.2 The hub (`internal/assignment/hub.go`)

The hub is the part people find hardest, so here is a **short teaching version** first: the whole idea in about 90 lines. The real one should copy `internal/conference/hub.go`, which adds the safety features listed after it.

```go
package assignment

// notifyChannel is what the 000046 triggers NOTIFY on, with an assignment ID.
const notifyChannel = "assignment_changed"

// Hub tells live grading pages on this server when their assignment
// changes. It listens on its own Postgres connection, so it hears changes
// made through any server. For each change it reads the assignment once and
// hands it to every page watching it here.
type Hub struct {
	cfg  *pgx.ConnConfig // a copy of the pool's settings: its own connection
	repo Repository
	log  *slog.Logger

	mu    sync.Mutex
	rooms map[uuid.UUID]*room // by assignment ID
}

// room is the pages on this server watching one assignment.
type room struct {
	teacherID, classroomID uuid.UUID // what repo.Get needs
	subs                   map[*Subscriber]struct{}
}

// Subscriber is one open grading page.
type Subscriber struct {
	assignmentID uuid.UUID
	c            chan *Assignment // holds at most the newest; nil: deleted
}

func (s *Subscriber) Updates() <-chan *Assignment { return s.c }

func (h *Hub) Subscribe(teacherID, classroomID, assignmentID uuid.UUID) *Subscriber {
	h.mu.Lock()
	defer h.mu.Unlock()
	rm := h.rooms[assignmentID]
	if rm == nil {
		rm = &room{teacherID: teacherID, classroomID: classroomID, subs: map[*Subscriber]struct{}{}}
		h.rooms[assignmentID] = rm
	}
	s := &Subscriber{assignmentID: assignmentID, c: make(chan *Assignment, 1)}
	rm.subs[s] = struct{}{}
	return s
}

func (h *Hub) Unsubscribe(s *Subscriber) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if rm := h.rooms[s.assignmentID]; rm != nil {
		delete(rm.subs, s)
		if len(rm.subs) == 0 {
			delete(h.rooms, s.assignmentID) // nobody here watches it any more
		}
	}
}

// listen is the heart of it: LISTEN once, then wait for notifications.
func (h *Hub) listen(ctx context.Context) error {
	conn, err := pgx.ConnectConfig(ctx, h.cfg.Copy()) // not from the pool
	if err != nil {
		return err
	}
	defer conn.Close(context.Background())

	if _, err := conn.Exec(ctx, "LISTEN "+notifyChannel); err != nil {
		return err
	}
	for {
		n, err := conn.WaitForNotification(ctx) // blocks until one arrives
		if err != nil {
			return err // the caller reconnects
		}
		if id, err := uuid.Parse(n.Payload); err == nil {
			h.refresh(ctx, id)
		}
	}
}

// refresh reads the assignment once and hands it to every page watching it.
func (h *Hub) refresh(ctx context.Context, id uuid.UUID) {
	h.mu.Lock()
	rm := h.rooms[id]
	h.mu.Unlock()
	if rm == nil {
		return // a change to an assignment nobody here is looking at
	}
	a, err := h.repo.Get(ctx, rm.teacherID, rm.classroomID, id)
	if errors.Is(err, apperr.ErrNotFound) {
		a = nil // deleted: pages get "gone"
	} else if err != nil {
		h.log.Error("assignment live updates: read assignment", "assignment_id", id, "error", err)
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	for s := range rm.subs {
		// Newest wins: throw away an older update the page hasn't taken yet.
		// Only the hub sends, under mu, so the send never blocks.
		select {
		case <-s.c:
		default:
		}
		s.c <- a
	}
}
```

**Channels, if they're new to you:** `chan *Assignment` is a pipe between goroutines. The hub puts updates in (`s.c <- a`), and the page's stream handler takes them out (`<-sub.Updates()`). The `1` in `make(chan *Assignment, 1)` lets it hold one update without waiting. The `select` with `default` empties it first, so a slow page only ever gets the newest state, never a backlog.

**What the real hub adds** (copy these from `internal/conference/hub.go`):

| Feature                                                    | Why                                                                                                                                                                                         |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `run`: reconnect with backoff (1 s → 30 s, jittered)       | A database restart or network blip mustn't end live updates for good.                                                                                                                       |
| `pokeAll` after (re)connecting                             | Notifications sent while it was disconnected are lost (rule 3), so it re-reads every watched assignment.                                                                                    |
| `poke` + `refresh` in a goroutine, with `fetching`/`dirty` | The teaching version reads inside the listen loop, which holds up every other notification. The real one reads in the background and, if more taps arrive meanwhile, reads once more after. |
| 100 ms `debounce`                                          | Gathers a burst of taps into one read.                                                                                                                                                      |
| `SELECT 1` after 30 s of quiet, safety re-read every 5 min | Notices a dead connection that hasn't reported an error yet, and any notification that was somehow lost.                                                                                    |
| Caps (`ErrTooManyStreams`) and `ErrHubDown`                | A limit on open pages per server, and a clear answer while starting up or shutting down.                                                                                                    |
| `Start(ctx)` / `Done()`                                    | The server cancels `ctx` before it shuts down, and pages get `bye` instead of being cut off.                                                                                                |

`Get` is a new, thin method on the repository (and the service, for the stream handler): the existing `load(ctx, q, teacherID, classroomID, &id)` in `repository.go` already reads one assignment with its statuses. `Get` wraps it and turns "no rows" into `apperr.ErrNotFound`.

### 8.3 The stream handler

In `internal/assignment/handler.go`, modelled line for line on `internal/conference/stream.go`:

```go
// Stream timing. Variables so tests can shorten them.
var (
	streamHeartbeat      = 20 * time.Second // Cloudflare drops connections quiet for 100 s
	streamLifetime       = 15 * time.Minute // then "bye"; reconnecting re-checks the login
	streamLifetimeJitter = 2 * time.Minute
	streamWriteTimeout   = 10 * time.Second
)

// stream is GET /classrooms/{id}/assignments/{assignmentID}/stream: the
// assignment as Server-Sent Events, sent again whenever it changes.
// Events: "statuses" (the same JSON as one item of GET …/assignments),
// "gone" (deleted: stop) and "bye" (reconnect now). Comments are heartbeats.
func (h *Handler) stream(w http.ResponseWriter, r *http.Request) {
	teacher, classroom, assignmentID, ok := h.ids(w, r, true)
	if !ok {
		return
	}
	// The server's WriteTimeout (10 s) would end the stream at its first
	// write after that, so every write sets its own deadline.
	rc := http.NewResponseController(w)

	// Subscribe before reading, so a change between the two isn't missed.
	sub, err := h.hub.Subscribe(teacher, classroom, assignmentID)
	if err != nil {
		w.Header().Set("Retry-After", "5")
		httpx.WriteError(w, r, h.log, err)
		return
	}
	defer h.hub.Unsubscribe(sub)

	a, err := h.service.Get(r.Context(), teacher, classroom, assignmentID)
	if err != nil {
		httpx.WriteError(w, r, h.log, err) // 404: the page shows "not here"
		return
	}

	hd := w.Header()
	hd.Set("Content-Type", "text/event-stream")
	hd.Set("Cache-Control", "no-store, no-transform") // proxies mustn't buffer or compress it
	hd.Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)

	write := func(s string) bool {
		if err := rc.SetWriteDeadline(time.Now().Add(streamWriteTimeout)); err != nil {
			return false
		}
		if _, err := io.WriteString(w, s); err != nil {
			return false // the page went away
		}
		return rc.Flush() == nil // send it now, not when a buffer fills
	}
	send := func(a *Assignment) bool {
		data, err := json.Marshal(toAssignmentResponse(a))
		if err != nil {
			return false
		}
		return write("event: statuses\ndata: " + string(data) + "\n\n")
	}

	if !send(a) {
		return
	}
	heartbeat := time.NewTicker(streamHeartbeat)
	defer heartbeat.Stop()
	lifetime := time.NewTimer(streamLifetime + rand.N(streamLifetimeJitter+1))
	defer lifetime.Stop()

	for {
		select {
		case <-r.Context().Done(): // the page closed or lost its connection
			return
		case <-h.hub.Done(): // the server is shutting down
			write("event: bye\ndata: {}\n\n")
			return
		case <-lifetime.C:
			write("event: bye\ndata: {}\n\n")
			return
		case <-heartbeat.C:
			if !write(": ping\n\n") {
				return
			}
		case a := <-sub.Updates():
			if a == nil {
				write("event: gone\ndata: {}\n\n")
				return
			}
			if !send(a) {
				return
			}
		}
	}
}
```

This uses the real hub's API: its `Subscribe` also returns an error (too many open pages, or the hub not running yet), and `Done()` closes when the server shuts down. `service.Get` is the new read from 8.2, passed through the service.

`select` waits on several channels at once and runs whichever is ready first. That one loop _is_ the stream: page gone, server stopping, time's up, heartbeat due, or new statuses.

### 8.4 Wiring it up

**Register the route** in `RegisterRoutes`:

```go
mux.Handle("GET /classrooms/{id}/assignments/{assignmentID}/stream", requireAuth(http.HandlerFunc(h.stream)))
```

**Start the hub** in `cmd/server/api.go`, the way the conference hub is set up. The hub reads through anything with a `Get` method (the `Reader` interface in `hub.go`). The service has one, so the hub reads an assignment the same way the page does:

```go
assignmentHub := assignment.NewHub(pool.Config().ConnConfig.Copy(), assignmentSvc, logger)
assignmentHub.Start(ctx) // ctx is cancelled before shutdown, so pages get "bye"
assignment.NewHandler(assignmentSvc, assignmentHub, logger).RegisterRoutes(mux, requireAuth)
```

The teaching hub in 8.2 calls `h.repo.Get`; in the built one it's `h.reader.Get`.

**Add a row to each route table** (their tests fail without one):

| File                             | Row                                                                                            |
| -------------------------------- | ---------------------------------------------------------------------------------------------- |
| `cmd/server/coteacher_access.go` | `"GET /classrooms/{id}/assignments/{assignmentID}/stream": classesView`                        |
| `cmd/server/ratelimits.go`       | `perMinute("assignment-stream", 10, 10)`: reconnects after tab switches, `bye`s, network blips |
| `cmd/server/access_log.go`       | in `accessLogExempt`: `"live updates to a page already logged"`                                |

**Nothing else is needed:**

- **Sign-in and the class guard:** the route sits under `/classrooms/{id}`, so the guard checks the class once, when the stream connects, like any other request.
- **CORS:** it already allows `X-Acting-For` and exposes `Retry-After` (`internal/httpx/cors.go`).
- **The browser's CSP:** it already allows connections to the API (`connect-src` in [scripts/security-headers.mjs](../scripts/security-headers.mjs)).

### 8.5 The browser side: a stream helper and a hook

**A stream-friendly `apiFetch`.** `apiFetch` in [src/lib/api.ts](../src/lib/api.ts) gives up after 15 seconds, and that limit covers reading the response too, so it would cut every stream. Add a sibling with no time limit. It keeps the cookies, the co-teacher header and the one retry after refreshing the login:

```ts
/**
 * A live stream (Server-Sent Events): like apiFetch, with the login cookies,
 * the space header and one refresh on a 401, but no time limit. The caller's
 * watchdog decides when it's stuck.
 */
export async function apiStream(
  path: string,
  signal: AbortSignal,
  space: string | null = currentSpace(),
): Promise<Response> {
  const headers = new Headers({ Accept: 'text/event-stream' })
  if (space) headers.set(ACTING_FOR_HEADER, space)
  const send = () =>
    fetch(`${API_URL}${path}`, {
      headers,
      credentials: 'include',
      cache: 'no-store',
      signal,
    })
  const res = await send()
  if (res.status !== 401) return res
  return (await refreshSession()) === 'refreshed' ? send() : res
}
```

**Share the stream pieces.** Move `backoff`, `WATCHDOG_MS`, `POLL_AFTER` and `isHidden` out of [src/lib/conference-stream.ts](../src/lib/conference-stream.ts) into a new `src/lib/sse.ts` next to `SseParser` and `StreamStatus`, so both pages use one copy.

**The hook,** `src/lib/assignment-stream.ts`. It has the same shape as `useConferenceStream`; the parts that differ are commented:

```ts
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
    const isStopped = () => stopped
    const { queryKey } = assignmentsQueryOptions(classroomId)
    const path = `/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/stream`

    // One assignment's new statuses, into the class's list.
    const accept = (fresh: Assignment) => {
      // Your own taps are still saving: your screen is ahead of this event.
      // The refetch after your last tap (useSetStatuses) catches up instead.
      if (queryClient.isMutating({ mutationKey: STATUS_MUTATION_KEY }) > 0) {
        return
      }
      queryClient.setQueryData<Array<Assignment>>(queryKey, (list) =>
        list?.map((a) => (a.id === fresh.id ? fresh : a)),
      )
    }
    const gone = () => {
      stopped = true
      setStatus('gone')
      // The list no longer has it, and the page shows "not here".
      void queryClient.invalidateQueries({ queryKey, exact: true })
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
      let next: number | null = null // when to try again, in ms
      try {
        feed()
        const res = await apiStream(path, ctrl.signal)
        if (res.status === 404 || res.status === 403) return gone()
        if (!res.ok || !res.body) {
          failures++
          next = apiErrorFrom(res).retryAfterMs ?? backoff(failures)
          return
        }
        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        const parser = new SseParser()
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          feed()
          for (const ev of parser.push(
            decoder.decode(value, { stream: true }),
          )) {
            if (ev.event === 'statuses') {
              accept(JSON.parse(ev.data) as Assignment)
              failures = 0
              setStatus('live')
            } else if (ev.event === 'gone') {
              gone()
              ctrl.abort()
              return
            } else if (ev.event === 'bye') {
              next = 0 // the server asked: come straight back
            }
          }
        }
        if (next === null) next = backoff(++failures) // a proxy cut it
      } catch {
        if (!isStopped()) next = backoff(++failures)
      } finally {
        clearTimeout(watchdog)
        running = false
        controller = null
        if (!isStopped() && next !== null && !isHidden()) {
          setStatus(failures >= POLL_AFTER ? 'polling' : 'reconnecting')
          retryTimer = setTimeout(() => void connect(), next)
        }
      }
    }

    // In the background, let go; coming back, catch up and reconnect.
    const onVisibility = () => {
      if (stopped) return
      if (isHidden()) {
        clearTimeout(retryTimer)
        controller?.abort()
        setStatus('paused')
      } else {
        failures = 0
        void queryClient.invalidateQueries({ queryKey, exact: true })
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
```

The event carries the whole assignment (title and due date too), so if your co-teacher fixes a typo in the title, your heading changes as well.

### 8.6 On the page

In `AssignmentMarking` in [assignments.$assignmentId.tsx](../src/routes/_authed/assignments.$assignmentId.tsx), the part that only renders once the assignment is found, so a deleted one doesn't keep a stream open. This mirrors [family-page.tsx](../src/components/conference-link/family-page.tsx), which falls back to asking every 30 seconds while the stream can't get through:

```tsx
const live = useAssignmentStream(classroom.id, assignment.id)
// Asks on its own only while live updates can't get through.
useQuery({
  ...assignmentsQueryOptions(classroom.id),
  refetchInterval:
    live === 'polling' || live === 'reconnecting' ? LIVE_REFRESH_MS : false,
})
```

Then a small line under the class name, so teachers know they can trust what they see. `LiveStatus` copies the family page's: a pulsing dot and **Live**, or a gray dot and **Connecting…**, **Reconnecting…** or **Offline**. Nothing shows while the tab is in the background.

```tsx
<LiveStatus status={online ? live : 'offline'} />
```

### 8.7 The same-student guard (recommended)

Live updates shrink the "both tapped Ava at once" window to a fraction of a second. This guard makes sure the second tap can't silently replace the first, and it makes "Mark the rest complete" safe even from a screen that's behind.

**The idea:** each change also says what the teacher's screen showed for that student (`expected`). The server only applies it if that's still what's saved. Otherwise it skips that student and says what's there now.

```json
{
  "statuses": [
    { "student_id": "…ava…", "status": "complete", "expected": "unmarked" }
  ]
}
```

**Server** (`SetStatuses` in `repository.go`):

1. Lock the assignment's row instead of only checking it. Change `FOR KEY SHARE` to `FOR NO KEY UPDATE`, so status changes to one assignment take turns. Each takes a few milliseconds, so nobody notices the wait. `FOR NO KEY UPDATE` still lets the status rows' foreign-key checks through.
2. Read the named students' current statuses and compare:

```go
current := map[uuid.UUID]Status{}
rows, err := tx.Query(ctx, `
	SELECT student_id, status FROM assignment_statuses
	 WHERE assignment_id = $1 AND student_id = ANY($2::uuid[])`,
	assignmentID, ids)
// … scan each row into current …

var kept []StatusChange
var skipped []Skipped
for _, c := range changes {
	now, ok := current[c.StudentID]
	if !ok {
		now = Unmarked
	}
	// No expected (an older app): no check, as today.
	if c.Expected != nil && *c.Expected != now {
		skipped = append(skipped, Skipped{StudentID: c.StudentID, Status: now})
		continue
	}
	kept = append(kept, c)
}
// … then the existing DELETE and INSERT, for kept only.
```

3. Answer `200` with `{"skipped": [{"student_id": "…", "status": "complete"}]}` instead of `204`.

**Browser:** send what the screen showed, and tell the teacher when a tap was skipped.

```ts
// In toggle(): what this screen showed, including this device's own taps
// still saving, so two quick taps on one student still work.
changes: [{ student_id: student.id, status: next, expected: current ?? 'unmarked' }]

// In useSetStatuses: show the other teacher's mark at once, and say why.
onSuccess: ({ skipped }, { assignmentId, quiet }) => {
  if (skipped.length === 0) return
  queryClient.setQueryData<Array<Assignment>>(queryKey, (list) =>
    list?.map((a) =>
      a.id === assignmentId
        ? withStatuses(a, skipped.map((s) => ({ student_id: s.student_id, status: s.status ?? 'unmarked' })))
        : a,
    ),
  )
  // "Ava Chen was just marked Incomplete on another device, so your change
  // wasn't saved." (or "3 students were just marked…")
  if (!quiet) toast.info(skippedMessage(skipped, roster), { id: 'assignment-skipped' })
},
```

"Mark the rest complete" sends `expected: 'unmarked'` for each student, and its Undo sends `expected: 'complete'` with `quiet: true`. If someone else marked a student in between, the Undo leaves that mark alone and says nothing. The refetch after the last tap (already in `onSettled`) then shows what was actually saved.

## 9. Testing it

**By hand:**

1. Open the grading page in two windows: you in one, and in a private window a co-teacher you've shared Classes with (Edit), working in your space.
2. Tap in one, watch the other. It should follow within a fraction of a second.
3. Fake a change from psql on your **dev** database: `NOTIFY assignment_changed, '<assignment id>';` makes every open page re-read it.
4. Stop and start your database: the "Live" dot turns to "Reconnecting…", then comes back.

**Automated** (Go, against `student_behavior_test` only), copying `internal/conference/stream_test.go`:

| Test                           | Checks                                                                                                                   |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| delivers another tap           | A stream gets `statuses` after a `SetStatuses` call, and survives past the server's (shortened) timeouts and heartbeats. |
| `gone` on delete               | Deleting the assignment, or its class, sends `gone`.                                                                     |
| `bye` on lifetime and shutdown | With a shortened `streamLifetime`, and when the hub's context is cancelled.                                              |
| reconnects                     | `pg_terminate_backend` on the hub's LISTEN connection, then a tap still arrives.                                         |
| two servers                    | Two hubs: a tap through one reaches a stream on the other.                                                               |
| caps                           | Too many streams answer 429 with `Retry-After`.                                                                          |
| guard (8.7)                    | A stale `expected` is skipped and reported; a matching one is saved; two quick taps from one device both apply.          |

## 10. Is this the right choice?

Compare the ways a browser could hear about changes:

|                                                                                             | Polling every 3 s                                                                                     | **SSE + LISTEN/NOTIFY**                  | WebSockets + LISTEN/NOTIFY                                                     | SSE + in-memory hub (no Postgres)                         |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Delay before the other teacher sees a tap                                                   | up to 3 s                                                                                             | ~0.2 s                                   | ~0.2 s                                                                         | ~0.2 s, **only if both are on the same server**           |
| Traffic while nobody taps                                                                   | 20 requests a minute per page, each the whole class's list (up to 1000 assignments, titles decrypted) | one heartbeat line every 20 s            | a ping every ~20 s                                                             | one heartbeat line every 20 s                             |
| Works with more than one API server                                                         | yes                                                                                                   | yes: every server listens                | yes, but only because of NOTIFY (or Redis) behind it                           | **no**: a tap on server 1 never reaches pages on server 2 |
| New backend code                                                                            | none                                                                                                  | a trigger, a hub, one handler            | the same, plus a WebSocket library, a message format, sign-in on connect       | a hub, one handler, a "publish" call after every write    |
| Fits the existing checks (sign-in, co-teacher access, class guard, rate limits, access log) | yes                                                                                                   | **yes: it's an ordinary GET**            | partly: the connection is taken over, and messages skip the per-request checks | yes                                                       |
| Through Traefik and Cloudflare                                                              | yes                                                                                                   | yes (the 20 s heartbeat; already proven) | yes, with upgrade support and its own keep-alive                               | yes                                                       |
| Already in this codebase                                                                    | yes (the fallback)                                                                                    | **yes: conference sign-ups**             | no                                                                             | no                                                        |
| Same-student race                                                                           | more likely (3 s behind)                                                                              | rare (plus the guard: none)              | rare (plus the guard: none)                                                    | rare, on one server                                       |

**Verdict: SSE + LISTEN/NOTIFY, with the same-student guard, and polling only as the fallback.**

- **It's the pattern the app already runs.** The conference stream has the hard parts solved and tested: reconnecting, heartbeats through Cloudflare, restarts, more than one server, phones in pockets. Grading copies it.
- **The page only needs one direction.** Taps already go up as PUTs, with sign-in, co-teacher checks, rate limits and the access log. Only updates need to come down, and that's what SSE is for. WebSockets would mean rebuilding those checks for messages, adding a library, and still running LISTEN/NOTIFY (or Redis) behind them.
- **NOTIFY is tied to the transaction.** It goes out only if the change is saved, and the trigger catches every change, including cascades and code written later. Redis pub/sub (Redis is already running, for rate limits) would need a "publish" call after each commit. A missed call, or a crash between the commit and the publish, would lose an update without anyone noticing.
- **Polling would work, but worse.** For two teachers, a 3-second poll is about ten lines of code. But it's up to 3 seconds behind (more same-student collisions), it pulls the whole class's list every time, and every open tab spends a third of the list's rate limit (60 a minute) just asking.

**When the answer would change:**

| If…                                                                     | Then                                                                        |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| The page needed real two-way traffic (live cursors, "who's here", chat) | WebSockets start to pay for themselves.                                     |
| The API will only ever run as one server                                | An in-memory hub would do, but NOTIFY costs little and keeps the door open. |
| A few seconds' delay is fine and simplicity matters most                | Polling, with the same-student guard.                                       |

## 11. Costs and limits

- **One more Postgres connection per server** for the hub's LISTEN, on top of the pool's 25.
- **One open HTTP connection per grading tab.** Go handles thousands. The hub's cap (2000 per server for conferences) bounds it.
- **Postgres's notification queue** is shared by the whole database. It only fills if listeners stop reading, at volumes far beyond a school's.
- **A removed co-teacher keeps their open stream until it ends** (at most about 17 minutes). Their next reconnect is refused. Their taps were refused from the moment they were removed, since every PUT is checked.
- **Not offline.** Live updates need a connection, as does saving a tap today.

## 12. Where the code is

**Existing code to copy from:**

| What                       | Where                                                                                                |
| -------------------------- | ---------------------------------------------------------------------------------------------------- |
| NOTIFY triggers            | `student-behavior-go-backend/internal/database/migrations/000016_parent_conferences.up.sql`          |
| Hub                        | `student-behavior-go-backend/internal/conference/hub.go`                                             |
| SSE handler                | `student-behavior-go-backend/internal/conference/stream.go`                                          |
| Stream tests               | `student-behavior-go-backend/internal/conference/stream_test.go`                                     |
| Hub wiring                 | `student-behavior-go-backend/cmd/server/api.go` (`conference.NewHub`)                                |
| Browser stream reader      | [src/lib/conference-stream.ts](../src/lib/conference-stream.ts) (`SseParser`, `useConferenceStream`) |
| Polling fallback on a page | [src/components/conference-link/family-page.tsx](../src/components/conference-link/family-page.tsx)  |

**What was added or changed:**

| Repo     | File                                                                         | Change                                                                |
| -------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| backend  | `internal/database/migrations/000046_assignment_notify.{up,down}.sql`        | new: the triggers                                                     |
| backend  | `internal/assignment/hub.go`                                                 | new: the hub (from `conference/hub.go`)                               |
| backend  | `internal/assignment/handler.go`, `repository.go`, `service.go`, `dto.go`    | the stream route, `Get`, and the guard's `expected` / `skipped`       |
| backend  | `cmd/server/api.go`, `coteacher_access.go`, `ratelimits.go`, `access_log.go` | start the hub; one row in each table                                  |
| backend  | `internal/assignment/stream_test.go`                                         | new: the tests in section 9                                           |
| frontend | `src/lib/api.ts`                                                             | `apiStream`                                                           |
| frontend | `src/lib/sse.ts`, `src/lib/conference-stream.ts`                             | shared stream pieces moved out                                        |
| frontend | `src/lib/assignment-stream.ts`                                               | new: `useAssignmentStream`                                            |
| frontend | `src/lib/assignments.ts`, `src/routes/_authed/assignments.$assignmentId.tsx` | `expected` on each change, the skipped toast, the hook and "Live" dot |

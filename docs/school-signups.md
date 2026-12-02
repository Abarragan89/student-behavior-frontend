# School sign-ups: the on/off switch

**Right now: OFF** (since 2026-11-30). Only the teacher side of TeachForFree is open, because the school side and its calendar aren't finished. Nobody can start a school or join one. Anyone already in a school keeps it.

To turn it back on, see [Turning it on](#turning-it-on).

---

## The two halves

| Half         | Where                                                                              | Off                       | On                |
| ------------ | ---------------------------------------------------------------------------------- | ------------------------- | ----------------- |
| **Server**   | `SCHOOL_SIGNUPS_OPEN` in the backend's environment (Coolify)                       | not set, empty or `false` | `true`            |
| **Frontend** | `SCHOOL_SIGNUPS_OPEN` in [src/lib/school-signups.ts](../src/lib/school-signups.ts) | `false as boolean`        | `true as boolean` |

**The server is what actually stops it.** The frontend only hides the ways in. It's a value in the code, not a setting in Coolify, because the marketing pages are built ahead of time and can't ask the server.

Any other server value, such as `yes`, stops the server from starting, with an error naming the variable. While sign-ups are off, the server logs `school sign-ups are closed` when it starts.

## What "off" does

| Who                       | What happens                                                                                                                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Anyone not in a school    | No School section on Account. `/school/start` goes to Classes (or sign-in). Join links say "School accounts aren't open yet". The server refuses both, with reason `signups_closed`. |
| Website visitors          | No "For schools" link, page or sitemap entry, and no Schools questions on the FAQ.                                                                                                   |
| A school's administrators | Keep the dashboard, calendar, staff list and everything else. The join link is replaced by a note that new teachers can't join.                                                      |
| A school's teachers       | Keep the school's calendar, their school classes and everything else.                                                                                                                |

**Not affected by the switch:**

- A school that already exists keeps running, including its **event emails and reminders**.
- Its administrators can still **make a teacher who's already in the school an administrator**.
- Someone who **leaves or is removed can't come back** until it's on again. The Leave and Remove messages say so. Their school classes are still deleted after 30 days.
- The privacy page and terms still describe school accounts, because some may exist.

To see how many schools exist, run this on the production database. It returns counts only:

```sql
SELECT (SELECT count(*) FROM schools) AS schools,
       (SELECT count(*) FROM school_members WHERE role = 'admin') AS admins,
       (SELECT count(*) FROM school_members WHERE role = 'teacher') AS teachers;
```

## Turning it on

**Before you do,** finish what's marked **[Blocks charter]** in [remaining-checklist.md](compliance/remaining-checklist.md) (the school export and "delete school" among them), and make the calendar privacy decision there (F3). Check that the [For schools page](../site/src/pages/_for-schools.astro) and the FAQ's Schools answers are still true, dates and pricing included ("free through June 2027").

Do the server first, so nobody sees a button that doesn't work:

1. **Server.** In Coolify, set `SCHOOL_SIGNUPS_OPEN=true` on the backend and redeploy it. The `school sign-ups are closed` line should be gone from its log.
2. **Frontend.** In [src/lib/school-signups.ts](../src/lib/school-signups.ts), change the last line, then commit and deploy:

   ```ts
   export const SCHOOL_SIGNUPS_OPEN = true as boolean
   ```

   Keep `as boolean`: without it, the linter complains that every check of it is always true.

3. **Update this file's "Right now" line.**
4. **Check it:**
   - `/for-schools` opens, and "For schools" is in the header and footer
   - `/faq` has a Schools section
   - Account shows "Start a school" for a teacher who isn't in one
   - a join link shows "Join <school>"

There's nothing to uncomment or rename. `_for-schools.astro` keeps its underscore: [site/astro.config.ts](../site/astro.config.ts) adds the page when the switch is on.

## Turning it off again

1. Set `SCHOOL_SIGNUPS_OPEN=false` on the backend (or remove it) and redeploy. New schools and joins stop at once.
2. Set the frontend's value to `false as boolean`, commit and deploy.

## Working on the school side locally

- Add `SCHOOL_SIGNUPS_OPEN=true` to the backend's `.env`.
- Set the frontend's value to `true as boolean`. **Don't commit it by accident.**

The backend's school tests run with sign-ups open. `internal/school/signups_test.go` covers them closed, and `cmd/server/main_test.go` covers reading the setting.

## Where the code is

| Part                          | File                                                                                                                                                                                                 |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reads the setting             | backend: `cmd/server/main.go` (`parseSwitch`), `cmd/server/api.go`                                                                                                                                   |
| Refuses new schools and joins | backend: `internal/school/service.go` (`CloseSignups`, `Create`, `Accept`, `Preview`)                                                                                                                |
| Account page                  | `src/routes/_authed/account.tsx`, `src/routes/_authed/account_.school.tsx`                                                                                                                           |
| Start and join pages          | `src/routes/school.start.tsx`, `src/routes/join.tsx`, `src/routes/login.tsx`                                                                                                                         |
| An existing school's pages    | `src/routes/_authed/dashboard.tsx`, `src/components/school/` (`school-admin-hub`, `school-member-view`, `school-members-list`, `school-behavior-grid`), `src/components/calendar/editors-dialog.tsx` |
| Website                       | `site/astro.config.ts`, `site/src/nav.ts`, `site/src/content/faq.ts`                                                                                                                                 |

To find every place in the frontend: `grep -rn SCHOOL_SIGNUPS_OPEN src site/src site/astro.config.ts`

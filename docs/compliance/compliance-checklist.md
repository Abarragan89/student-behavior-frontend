# Compliance checklist (short version)

As of 2026-11-30. This is the big picture. The details, evidence and smaller items are in [remaining-checklist.md](remaining-checklist.md).

There's no official "compliant" certification. It means doing what the law and the privacy page say, and being able to show it. This isn't legal advice.

## 1. To offer it to individual teachers

No signed contract with each teacher: the terms cover that.

- [ ] **Review and commit** the work from 2026-11-29 (both repos).
- [ ] **Deploy it.** Until then, the live site doesn't have these protections. Follow the steps in [remaining-checklist.md, section 0](remaining-checklist.md#0-ship-whats-built), starting with the one-off database snapshot.
- [ ] **Check the server setup:**
  - [ ] Cloudflare set to "Full (strict)"
  - [ ] Database not reachable from the internet
  - [ ] SSH by key only
  - [ ] Firewall: only Cloudflare reaches ports 80 and 443
  - [ ] Two-step sign-in on Hetzner, Coolify, Cloudflare, GitHub and Google Cloud
- [ ] **Back up the encryption keys offline** (`STUDENT_DATA_ENCRYPTION_KEY` and `GOOGLE_TOKEN_ENCRYPTION_KEY`). Losing the student data key loses every student name for good.
- [ ] **Accept the data processing terms** and save PDF copies:
  - [ ] Hetzner
  - [ ] Cloudflare
  - [ ] Resend
  - [ ] Google
- [ ] **Lawyer review** of the privacy page and terms. Ask:
  - [ ] Does COPPA apply, since students never sign in?
  - [ ] What deadline should there be for teachers who never confirm their school allows the app?
  - [ ] Which states' rules affect us? Some require a signed agreement with the school before holding student data (Illinois does, except for private schools). There, a teacher ticking the box isn't enough.
- [ ] **Google's approval** for the Classroom permissions (OAuth verification).
- [ ] **Security program and incident plan.** Planned for later: see section 2.

## 2. Security program and incident plan (later)

Not started. **It has to be done before signing a school:** the agreement says a written incident response plan exists (§8, item 5) and the school can ask for it. The lawyer should also say whether COPPA requires it for individual teachers. Until it's written, there's no plan to follow if something goes wrong.

Save it as `docs/compliance/information-security-program.md`. A few pages, signed by you. The outline comes from [the playbook, section 6](district-readiness-playbook.md#6-documents-produced).

**Security program**

- [ ] Who's responsible (agreement §7.2)
- [ ] What's protected: student data, staff data, keys, servers, accounts (agreement Exhibit A)
- [ ] The risks, and what's done about each ([audit.md](audit.md), findings F1–F18)
- [ ] Safeguards in place (agreement Exhibit B). List only what's built and confirmed on the server
- [ ] Monitoring and testing
- [ ] Vendors and their terms (agreement §11)
- [ ] Training: what, and the date completed
- [ ] How long data is kept (agreement Exhibit A.4)
- [ ] Review log and signature

**Incident plan (one page)**

- [ ] How you'd find out, and who does what
- [ ] First steps: save the logs and access log before they're lost (a deploy erases container logs), then contain it: `useradmin sign-out` or `disable`, and new passwords, API keys and sign-in secrets
- [ ] **What to do if an encryption key leaks. Never just replace `STUDENT_DATA_ENCRYPTION_KEY`:** there's no tool to re-encrypt with a new key, so every student name would become unreadable. See the key-change tool in section 3
- [ ] Who to notify and when. The agreement says the school within **72 hours**; ask the lawyer what state law adds
- [ ] **72-hour notice template** (agreement §8, item 2):
  - what happened and when
  - when it was discovered
  - which data, and which students or staff
  - what was done to contain it
  - what will prevent it happening again
  - a contact for questions
- [ ] A log for incidents and what was decided

## 3. To sign a school or district

Everything above, plus:

- [ ] **Turn school sign-ups back on** when the rest of this section is done. They've been off since 2026-11-30: [school-signups.md](../school-signups.md).
- [ ] **The signed agreement** ([draft](../legal/student-data-privacy-agreement.md)), reviewed by the lawyer. Blanks only you can fill:
  - [ ] Who signs: you or an LLC
  - [ ] Server location (Ashburn or Hillsboro)
  - [ ] Backups or no backups
  - [ ] Year-end deletion
  - [ ] What emails contain (Resend)
- [ ] **Insurance,** if the school requires it.
- [ ] **FERPA and IDEA confidentiality training,** with the date recorded.
- [ ] **The school's security questionnaire.**
- [ ] **Remaining code:**
  - [ ] Export a whole school's classes
  - [ ] Safely delete a school
  - [ ] A tool to change the encryption key safely (recommended; not a school requirement by itself)
  - [ ] Calendar privacy
- [ ] **Catholic school:** may need less. The principal's written approval, and a check of diocese policy.

## 4. Ongoing

- [ ] Answer deletion and records requests on time, and log each one.
- [ ] Report breaches (72 hours in the draft agreement).
- [ ] Install updates monthly.
- [ ] Review who has access every quarter.
- [ ] Review vendors, training and the security program yearly.

The full table of deadlines is in [remaining-checklist.md, section 5](remaining-checklist.md#5-recurring-duties-once-an-agreement-is-signed).

**Never advertise "FERPA compliant" or "COPPA compliant."** Say what the app actually does, such as "student names are encrypted."

## Suggested order

1. Review and commit
2. Deploy
3. Server checks and key backup
4. Vendor terms
5. Lawyer and Google's approval
6. Security program and incident plan (before any school signs)
7. The school's agreement, insurance, training and questionnaire

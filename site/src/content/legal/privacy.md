---
title: Privacy Policy
description: 'How TeachForFree handles teacher and student information: what we collect, how we protect it, Google Classroom data, and how to delete it.'
updated: 2026-12-22
# Open items. YAML comments never reach the page, and they don't trip the
# "[TODO" draft guard in LegalLayout.astro, so the site still deploys.
# Full list: docs/compliance/remaining-checklist.md.
#
# TODO (after the LLC is formed), section "Who we are": replace "a personal
#   project ... It isn't a company" with the LLC's legal name and state, say
#   that "we" means the LLC, and move the contact email to a business address
#   if it changes. Match the agreement's Parties section.
#
# TODO (region), "Who we share information with", Hetzner bullet: the code and
#   config don't say which Hetzner location this is. Check the Hetzner console
#   and, if you want, name it (Ashburn, Virginia or Hillsboro, Oregon). Use the
#   same wording in docs/legal/student-data-privacy-agreement.md.
#
# TODO (decision: Resend), "Who we share information with", Resend bullet. It
#   is accurate for today's code: internal/schoolevent/reminders.go and
#   notices.go put the event's title, location and notes in the subject, the
#   body and the attached event.ics. Pick one before signing an agreement:
#   A. Keep the content and disclose it. Leave the bullet as it is, and list
#      Resend in the agreement's subprocessor table as receiving staff names
#      and emails plus event titles, locations and notes, which may name
#      students.
#   B. Strip it. Change the emails to say only that there's an event on a
#      date, with a link to open TeachForFree (no title, location, notes or
#      .ics details). Then shorten the bullet to "the person's email address,
#      their first name, the school's name, and the event's date and time",
#      and fix "With the staff your school invites to an event" to match.
#
# TODO (decision: backups), section "No backups". Nothing in the code makes
#   backups, so this section must match what the server actually does.
#   A. Add backups (what you lean toward): daily, encrypted, kept in the US
#      for 30 days, with the encryption key backed up separately. Then rename
#      the heading to "Backups" and replace the text with something like: "We
#      back up the database every day. Backups are encrypted, kept in the
#      United States, and deleted after 30 days, so something you delete is
#      gone from backups within 30 days." Update the agreement's Retention
#      section and Exhibit B to match.
#   B. Keep no backups. Leave this section as it is, and take the backup
#      promise out of the agreement (Retention section and Exhibit B).
---

## Who we are

TeachForFree (teachforfree.com) is a free web app for K–12 teachers. You can tap a student to give a positive or negative behavior mark, keep short lesson notes, share a day with a substitute through a link, schedule parent conferences, and, if you want, import class rosters from Google Classroom. A school's administrator can also keep a staff list and a school calendar that sends staff email reminders.

TeachForFree is a personal project made and run by Anthony Barragan, an independent developer in Ventura, California. It isn't a company. When this policy says "we" or "us," it means Anthony.

This policy covers the TeachForFree website, the installed app (the version you add to your phone's home screen), and the servers behind them. If you have a question, email [a.barragan.89@gmail.com](mailto:a.barragan.89@gmail.com).

## The short version

- TeachForFree is for teachers. Students never sign in, and we don't collect anything directly from students.
- Student information you add belongs to you and your school. We use it only to run TeachForFree for you.
- We never sell data, show ads, build profiles of students, or use your data to train AI models.
- There are no analytics tools, ad trackers, or third-party tracking scripts.
- Student names, notes, lesson plan text, group names, and school calendar text are encrypted in our database.
- A mark records which student, which class, which kind of mark, and when. You can add a short note to any mark to say what happened.
- Families can choose or change their parent conference time with a code on a printed notice. Other families never see which student has which time, and we don't collect anything about parents.
- Google Classroom is optional. We only read your classes and rosters, and only when you ask. We never store student email addresses.
- You can delete marks, students, classes, and your whole account yourself, and download a copy of everything in it. An account nobody uses for 24 months is deleted.

## What we collect

### Your teacher account

You sign in with your Google account or your Microsoft account. We ask only for basic sign-in information (the "openid," "email," and "profile" permissions), and we store:

- your name and email address, which we update from Google or Microsoft each time you sign in
- Google's ID for your account, or for a Microsoft account, Microsoft's IDs for your account and for the school or organization it belongs to, so we recognize you next time
- your account type (teacher or administrator) and when you joined
- the last day you used TeachForFree, so we know which accounts aren't used any more
- when you told us your school allows you to use TeachForFree with your students, if you did
- when you asked to delete your account, if you did, and when we last warned you it would be deleted for not being used

For a school or work Microsoft account, Microsoft also tells us whether your school or organization owns your email address's domain. We use that only to check the address is really yours, and don't store it.

An account signs in one way: the way it was made. If your email address already has an account that signs in with Google, signing in with Microsoft doesn't open it, and the other way round.

We never see your Google or Microsoft password, and we don't store your profile photo.

### Your classes and students

- Class names. For a class imported from Google Classroom, also its Google Classroom ID and section (for example, "Period 3").
- Students' first and last names, which you type, paste, or import. Names are encrypted before they're saved.
- Which students are in which of your classes.

We don't ask for student email addresses, birthdays, grades, photos, or ID numbers. Class names and your mark labels are not encrypted the way student names are, so please keep student information out of them.

### Behavior marks

- **Your mark types:** the labels you choose, like "Helping others" or "Off task," and whether each one is positive or negative.
- **Each mark:** which student, which class, which mark type, the time on your device when you tapped, and the time our server received it. When you mark several students with one tap, those marks share a group ID so Undo can take them all back together. Marks a substitute gives are labeled as theirs.
- **Notes on marks:** an optional short note (up to 280 characters) you or your substitute add to a mark to say what happened. Notes are encrypted before they're saved. A note shows on that student's page and prints on their behavior report, which may go home to their family, so leave out other students' names.

### Student groups

If you split a class into groups ("Table 1," "Sharks"), we store each group's name and color, which students are in it, and a point on its team score each time you give the group a mark (which group, which mark type, and when). Teachers sometimes name a group after a student, so group names are encrypted before they're saved.

### Lesson plans

The sections and lines you write for each day, any start and end times you add, their order, and when a line or section was checked off. If you save a day as a template, we store the template's name and its sections, times, and lines. Teachers often write students' names in their plans, so section titles, lines, and templates are encrypted before they're saved.

### Notifications (optional)

If you turn on notifications in the installed app, we store, for each device you turn them on for: the address the browser gave us for sending to that device, the keys that encrypt what we send, the device's time zone (so 9:00 means 9:00 where you are), how long before a subject you want the alert (5, 10, 30 or 60 minutes), when it was set up, and when the app was last opened on it. We also keep a note of which reminders we sent, so none goes out twice. Each reminder is one subject's title and time from your own lesson plan: "Alert: Math starts in 10 minutes."

### Substitute links

When you share a day with a substitute, we store the date, your time zone (so we know when that day starts and ends), the classes you picked, when you made the link, when it was last opened, and whether you turned it off. See [Substitute links](#substitute-links) below.

### Parent conferences

When you set up parent conferences, we store the conference's name, the name you sign notices with, the location you type, your time zone, the classes you picked, the conference times, which student has which time, when you printed each student's notice, which meetings you marked as complete, an optional short note you add to a student's meeting (encrypted, and never shown to families), and each change a family makes (which student, from which time, to which time, and when). Conference names and locations are not encrypted, so keep student information out of them. We don't collect anything about parents: no names, email addresses, or phone numbers. See [Conference sign-ups](#conference-sign-ups) below.

### Co-teachers

If you invite a co-teacher, we store the invite: what it lets them do (view or edit your classes, lesson plans, or conferences), when it expires, and an encrypted copy of its link so you can show it again until it's used, cancelled, or expires. Once they accept, we store that they co-teach with you, what they can see or change, and which of your classes they have open. A co-teacher sees your school's classes only if they're in your school too.

### Schools (optional)

If you start a school, we store its name, about how many teachers it has (if you tell us), who its administrators are, its time zone, and its join link (kept encrypted, so an administrator can copy it again). When a teacher joins, we store that they're in the school, when they joined, and whether the administrators let them edit the school calendar.

**School classes.** Each class is either the school's or the teacher's own. When a teacher joins, they choose which of their classes are part of the school, and classes they make while they're a member are the school's unless they mark one as their own. We store which school each class belongs to and, if its teacher leaves, when. A teacher can't take a class out of the school; an administrator can give one back to the teacher. If a school's account is deleted, such as when its agreement with us ends, its classes are deleted with it, with all of their marks and any of their students who aren't also in one of the teacher's own classes. Teachers' own classes aren't affected.

**Staff list.** The administrator can add the school's staff, typed in, pasted, or imported from a Google Admin user list (the file is read on the administrator's device, and only these fields are sent to us): each person's email address, name, and, if the file has them, job title, department, and Google organizational unit. We also store the groups the administrator puts people in, whether each person uses TeachForFree, and whether they stopped the school's reminder emails. People on a staff list don't need a TeachForFree account. Staff lists are for adults on staff; the import unchecks anything that looks like a student account, so it's left out unless the administrator checks it, and administrators must not add students.

**School calendar.** For each event: its title, location, and notes (encrypted, like lesson plans, because they may name students), its date or dates and times, how it repeats, its category, whether it's private, who's invited, and which reminders to send. We also store a message for any week the administrator writes one (encrypted, like event notes); the school's event categories (a name and a color) and breaks; for each reminder email, who it went to, for which event and date, and when it was sent; and, for the few minutes before it goes out, each email about an event being made, changed, or cancelled (encrypted, with who it's for). Category names, staff group names, and break names are not encrypted, so keep student information out of them. The administrator can also import events from a calendar file, such as a Google Calendar export or a spreadsheet calendar. The file is read on their device, and only the events they choose are sent to us, with the calendar app's ID for each one (so importing the same file again doesn't make copies). Guests' email addresses in the file are only used, on the device, to match people already on the staff list; we don't receive or store them.

### Google Classroom (optional)

See [Google user data](#google-user-data) below.

### Technical information

- **Sign-in cookies.** See [Cookies](#cookies).
- **Your time zone,** which the app sends so marks are counted on the right days.
- **IP addresses.** To stop abuse, our server keeps short-lived counters of how many requests come in. Sign-in pages, substitute links, and conference codes are counted by IP address. Everything else is counted by account. The counters delete themselves once they're no longer needed: within about a minute for IP addresses, and within an hour at most for accounts. If a request is refused for going over a limit, our server log records the IP address or account it came from. If a sign-in doesn't go through, the log records the reason and the IP address, not who was signing in.
- **Server logs.** Our server logs events like sign-ins, sign-outs, and errors, along with your account's internal ID. We don't write student names or lesson plan text to our logs.
- **A record of access.** We keep a record of who opens or changes student records: which account (or which substitute link or family code), which class or student, what they did (including downloading a copy), and when. It holds IDs, not names or text, and it's kept for one year. A teacher, and their school's administrators, can see it on each student's page, so they can answer a family who asks who has seen their child's records.
- **Our providers.** Like any website, Cloudflare and our hosting provider handle IP addresses and basic request details (such as browser type) to deliver and protect the site.

We don't use analytics tools, advertising networks, tracking pixels, or session recording.

## How we use information

We use information only to provide and protect TeachForFree:

- to sign you in and keep you signed in
- to show your classes, students, marks, charts, and lesson plans on your devices
- to import the Google Classroom classes you choose
- to let a substitute you shared a day with use that day
- to keep the service secure, prevent abuse, and fix problems
- to answer you when you contact us, and to tell you about important changes to the service or this policy

We don't use your information or your students' information for advertising or marketing. We don't sell or rent it, and we don't build profiles of students or teachers. We don't use any of it to train AI or machine-learning models.

## Google user data

### What we get from Google

**Signing in.** If you sign in with Google, Google gives us your name, email address, and Google account ID, as described above.

**Connecting Google Classroom.** This is a separate, optional step with its own Google consent screen. We ask for two read-only permissions:

- `classroom.courses.readonly`: to see the list of classes you teach
- `classroom.rosters.readonly`: to see the students in those classes

This step also uses basic sign-in permission so we can confirm it's the same Google account you sign in with. If a different Google account grants access, we cancel that access right away and keep nothing from it. So it's only offered if you sign in with Google.

We don't ask for student email addresses, coursework, grades, or anything else in Google Classroom, and TeachForFree can't change anything in your Google Classroom.

### How we use it

- When you open the import screen, we fetch the active classes you teach (name, section, and number of students) so you can pick one. This list isn't saved.
- When you import a class, we ask Google only for each student's name and Google ID. We save the class's name and section, its Google Classroom ID, and those. Student names are encrypted. Google student IDs are saved only as a keyed hash, a scrambled fingerprint that lets us recognize the same student if you import again, without keeping the real ID.
- We contact Google Classroom only when you open the import screen or import a class. Importing again adds new students. It doesn't change or remove the students you already have.

### How we store it

So that imports work when you ask for them, Google gives us a long-lived access key (a "refresh token"). We store it encrypted (AES-256-GCM), along with the list of permissions you granted. The short-lived keys made from it stay in memory and are never saved.

### Who we share it with

We don't share Google user data with anyone, except the service providers that host TeachForFree (listed under [Who we share information with](#who-we-share-information-with)), or when it's needed for security or required by law. One exception you choose: when a school's administrator makes or changes an event, the emails about it show the administrator's name, and replies go to their email address, so staff can answer them.

### Limited Use

TeachForFree's use and transfer to any other app of information received from Google APIs will adhere to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.

In plain words, information we receive from Google:

- is used only to provide the TeachForFree features you see
- is never used for advertising, including targeted ads, and is never sold
- is never used to develop, improve, or train AI or machine-learning models
- is not read by people, unless you ask us to look at something specific (for example, to help with a problem), it's needed for security (such as investigating abuse), it's required by law, or it has been combined and made anonymous for internal operations, as that policy allows

### Disconnecting

You can disconnect Google Classroom on your TeachForFree Account page at any time. This cancels TeachForFree's access at Google and deletes the stored key. You can also remove TeachForFree's access from your Google account at [myaccount.google.com/permissions](https://myaccount.google.com/permissions). Either way, Google cancels all of TeachForFree's access to that account, so the next time you sign in, Google may ask you to allow your name and email again.

Disconnecting doesn't delete the classes and students you already imported. You can delete those in the app, or ask us to.

## Student data, FERPA, and COPPA

TeachForFree is a tool for teachers. Students don't sign in or have accounts, and we don't knowingly collect any information directly from children. If we learn that a student has created an account, we'll delete it.

Student information in TeachForFree comes from teachers, either typed in or imported from the school's Google Classroom. It belongs to the teacher and the school, and the school decides how it can be used.

- **FERPA.** When student information comes from a student's education records, we handle it as a "school official" acting for the school. We use it only to provide TeachForFree for the school's educational purposes, and we don't share it except as this policy describes, as the school directs, or as the law requires.
- **COPPA.** TeachForFree isn't directed to children. Where COPPA applies to students under 13, we rely on the school, or the teacher acting for the school, to authorize this educational use on parents' behalf. We use that information only for the school's purposes, never for any commercial purpose.
- **Teachers:** please check your school's or district's rules before adding student information, and add only what you need. Before the first student in a class of your own, we ask you to confirm that your school allows you to use TeachForFree with your students, and we keep when you did. Teachers who already have students are asked when they open their class. A school's classes are covered by the school.

Our commitments for student information:

- We use it only to provide TeachForFree to you and your school.
- We never sell or rent it.
- We never use it for advertising, including targeted ads.
- We never build profiles of students beyond the marks and charts you see in your own account.
- We never use it to train AI models.
- We delete it when the teacher or the school asks.

**Parents and guardians:** please contact your child's teacher or school first. They control the information and can view, correct, or delete it in TeachForFree. If the school asks us for help, we'll help. You can also email us at [a.barragan.89@gmail.com](mailto:a.barragan.89@gmail.com). Because we can't verify who a student is on our own, we may need to check with the school before acting.

If your school or district needs a student data privacy agreement, please contact us.

## Substitute links

A teacher can share one day with a substitute using a link. The substitute doesn't need an account. Anyone who has the link can, on that day only (midnight to midnight in the teacher's time zone):

- see the teacher's name and that day's lesson plan, and check lines off
- see the names of the students in the classes the teacher picked, and that day's mark counts for them
- give marks, undo marks they gave, and add a short note to a mark they gave

The link doesn't show other days, past marks, or student charts. Marks given through a link are labeled as the substitute's. The teacher can see when the link was last opened, and can turn it off at any time. It stops working right away.

The link's secret key comes after the "#" in the web address. Browsers don't send that part of an address to servers, and the app moves the key out of the address bar as soon as the page opens. We look links up by a scrambled (hashed) copy of the key. We also keep an encrypted copy so the teacher can copy the same link again, and we erase it within an hour after the day ends.

## Conference sign-ups

A teacher can schedule parent conferences and print a notice for each student's family, in English and Spanish, with the student's conference time (or, if the student doesn't have one yet, an invitation to choose one) and a QR code. The family doesn't need an account. Anyone who has a student's code can:

- see the student's first name, the name the teacher signs notices with, the location, and the student's conference time
- see the conference's other times as open or unavailable, but never who has them
- choose an open time for the student, or move them to one, if the teacher allows changes online, until 24 hours before the time

A code works for one student only, and a student has one time, so a code can hold only one time. The page updates live while it's open, so families see right away when a time is taken. The teacher sees every change a family makes, can turn online changes off, and can replace a student's code at any time. The old code stops working right away.

The code's secret key comes after the "#" in the web address, like a substitute link's, and the app moves it out of the address bar as soon as the page opens. We look codes up by a scrambled (hashed) copy of the key. We also keep an encrypted copy so the teacher can print the same notice again, and we erase it within an hour after the conference's last time. Conferences are deleted 30 days after their last time.

## What's stored on your device

This depends on how you use TeachForFree.

### On the website (any browser, including shared school computers)

TeachForFree doesn't save student information on the device. While a tab is open, your data is held in that tab's memory. Our server tells the browser not to keep copies of its answers. Browser storage holds only a few small settings:

- whether you chose light or dark mode
- whether you closed the "get the app" banner
- whether you answered the offer to turn on notifications
- a yes/no note that someone is signed in on this browser (nothing about who), so the homepage can send you straight to your classes
- for a school's administrator, whether they hid the join link on their dashboard

Marks you give while the connection is down wait in the tab's memory and are sent when it's back. They're lost if you close the tab first.

On a shared computer, please sign out when you're done. Otherwise the sign-in cookies keep you signed in on that browser for up to 30 days.

### In the installed app (added to your home screen)

So it opens instantly and works on spotty Wi-Fi, the installed app saves a copy of what the class page needs in the phone's app storage:

- your name and email, your class names, and the roster of the class you have open
- your mark types and recent mark counts
- your classes' groups (their names and who's in them)
- the names and classes of students whose pages you've opened (not their marks or notes)
- lesson plans for today and the next school day, any others you've opened from yesterday through 7 days ahead, and the dots on this month's calendar

This copy is deleted when you sign out, when your session ends, and when a different teacher signs in on the same device. If you don't open the app for 7 days, the saved copy expires and is deleted the next time the app starts.

Marks and checkmarks you give while offline wait in a queue until they can be sent. The queue holds only IDs, times, and done/not-done, never names. It's kept for up to 30 days, the longest our server accepts a late mark. Signing out deletes the queue too, and the app warns you first if anything hasn't been sent.

### For substitutes

The link's key moves into that browser tab's session storage, which the browser clears when the tab is closed. Nothing else is saved on the substitute's device, even in the installed app.

### For families

A conference code's key, and whether the family chose English or Spanish, move into that browser tab's session storage, which the browser clears when the tab is closed. Nothing else is saved on the family's device, and the app's offline files aren't installed for them.

### The app's own files

Like most installable web apps, TeachForFree uses a service worker to keep a copy of the app's code, styles, fonts, and logo, so it loads quickly and works offline. If you turn on notifications, it also shows the reminders we send. It never stores student information or answers from our server. Our fonts come from TeachForFree itself, not from Google Fonts or any other font service.

Notifications show on your device's lock screen and in its notification list, so anyone who can see your device can read a subject's title there. If you write students' names in your subject titles, keep that in mind, or leave notifications off.

## Cookies

We use only the cookies needed to sign you in. We don't use advertising or analytics cookies.

| Cookie                                         | What it's for                                          | How long it lasts                                                                     |
| ---------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| `access_token`                                 | Shows our server you're signed in                      | 15 minutes, renewed automatically                                                     |
| `refresh_token`                                | Renews your sign-in                                    | 30 days from when you last used TeachForFree. Any sign-in ends after 90 days at most. |
| `oauth_state`, `oauth_nonce`, `oauth_verifier` | Protect the sign-in and Connect Google Classroom steps | 10 minutes                                                                            |

Our server sets these cookies. Scripts on the page can't read them, and browsers send them only over secure (HTTPS) connections. We store only a scrambled (hashed) copy of your refresh token. Each one works only once, and signing out ends the session on our side too.

Cloudflare, which protects our site, may set its own security cookies, such as `__cf_bm` or `cf_clearance`, to tell people apart from bots. Google and Microsoft set their own cookies on their sign-in pages, under their own privacy policies.

## Who we share information with

We share information only with service providers that help us run TeachForFree. They may use it only to provide their service to us.

- **Cloudflare** delivers the site and protects it from attacks. All traffic between your device and TeachForFree passes through Cloudflare.
- **Google** provides sign-in, and Google Classroom if you connect it.
- **Microsoft** provides sign-in, if you sign in with a Microsoft account.
- **Hetzner** runs the server for the app, our database, and the rate-limit counters, on servers in the United States. Encrypted information stays encrypted there.
- **Resend** sends school calendar emails: invites, changes, cancellations, and reminders. For each email it gets the person's email address, their first name, the school's name, and the event's title, date, time, location, and notes, and it keeps delivery records under its own policy. It also sends emails about your own account: that it will be deleted because it hasn't been used, or because you asked. For those it gets your email address and first name.
- **Apple, Google, Mozilla, and Microsoft** deliver notifications to devices that have them turned on, through the push service of that device's browser. Each reminder is encrypted for your device before it leaves our server, so they can't read it. They see only that a message is going to that device.

We may also share information:

- **With the substitute you choose.** Whoever has a substitute link sees what that link opens (see [Substitute links](#substitute-links)).
- **With the families you give notices to.** Whoever has a conference notice's code sees what that code opens (see [Conference sign-ups](#conference-sign-ups)).
- **With the co-teachers you invite.** They see, and if you allow it change, the parts of your account you share with them: your classes (students, marks, and notes on marks), your lesson plans, or your conferences. A co-teacher who isn't in your school sees only your own classes, not your school's. You can change what they can do, or remove them, at any time.
- **With the teachers in your school, through the school calendar.** Teachers in the school who use TeachForFree see its events, with their titles, times, locations, notes, and who's invited. A private event is shown only to the people invited to it, the school's administrators, and teachers allowed to edit the calendar.
- **With the staff your school invites to an event.** Each person invited gets emails with the event's title, date, time, location, and notes: when they're invited, when the event changes or is cancelled, and as reminders. Replies go to the administrator who made the change. Anyone can stop a school's event emails with the link at the bottom of one, and turn them back on from the same page.
- **With your school's administrators, if you join a school.** They see your name and email, and can view, but not change, your school classes, with their students, marks, and notes on marks. They never see your own classes, lesson plans, or conferences. If you leave the school, its classes stay with the school: they leave your account right away, the administrators can still view them for 30 days, and then they're deleted.
- **When the law requires it,** such as a valid subpoena or court order. Where we're allowed to, we'll tell the teacher, and the school for student information, first.
- **To protect people,** if we believe it's needed to prevent serious harm, or to protect TeachForFree from fraud or abuse.
- **If TeachForFree changes hands.** Anyone who takes over TeachForFree must keep the promises in this policy for information we already have. If they won't, we'll tell you ahead of time so you can delete your data first.

We never sell or rent personal information, and we never share it with advertisers or data brokers.

## Security

- Connections to TeachForFree use HTTPS.
- Student names, notes on marks and conferences, lesson plan text and templates, group names, school calendar event text and week messages, emails waiting to be sent, Google Classroom access keys, and the copies of substitute links, conference codes, co-teacher invites, and school join links are encrypted in our database with AES-256-GCM. The encryption keys are kept separate from the database, so a copy of the database on its own doesn't reveal them. Our server holds the keys so it can show your information to you.
- Google student IDs are stored only as a keyed hash. Sign-in tokens are stored only as hashes, and substitute links and conference codes are looked up by a hash of their key.
- Each teacher's information is kept separate. The database itself refuses to mix one teacher's students, classes, or marks with another's.
- Our server tells browsers and proxies not to cache its answers, so student names don't end up in a shared computer's browser cache.
- Sessions are short and limited, and request limits slow down anyone trying to guess or flood.

No system is perfectly secure. If we learn of a breach that affects your information, we'll tell you promptly, as the law requires. If student information is involved, we'll tell the school too.

You can help: turn on 2-step verification for your Google or Microsoft account, sign out on shared computers (or sign out everywhere from your Account page if you forget), share a substitute link only with the substitute, and send conference notices home with each family.

If an account is misused, we can turn it off: it can't sign in, every session ends at once, and its substitute links and conference codes stop working.

## Keeping and deleting data

We keep your account and everything you've added until you delete it, or until nobody has used the account for 24 months (see [Accounts nobody uses](#accounts-nobody-uses)). Parent conferences are deleted sooner, automatically (see [Automatic cleanup](#automatic-cleanup)).

### Deleting things yourself

- **A mark** disappears right away. We keep a copy for 10 minutes so Undo can bring it back, then erase it for good (within about 20 minutes at most).
- **A student:** removing a student from their last class deletes the student and all of their marks.
- **A class:** archive it first, then delete it. Deleting a class removes all of its marks, plus any of its students who aren't in another of your classes.
- **Lesson plan sections, lines, and templates** are deleted when you delete them.
- **A group** is deleted, with its team points, when you remove it.
- **A substitute link** can be turned off at any time, and it stops working right away. We keep the record of the link (its date and classes) so marks given through it stay labeled as the substitute's.
- **A parent conference** can be deleted with all its times, codes, and families' changes, and its codes stop working right away. A single time, or a whole day of times, can be removed, and a student's code replaced, at any time.
- **A person on a school's staff list** can be removed by the administrator at any time. Their entry, their place in groups and events, and the record of event emails sent to them are deleted.
- **School events, groups, and breaks** are deleted when the administrator deletes them. Dates of a repeating event that have already passed stay on the calendar as a record; email us if your school needs them removed.
- **Google Classroom** can be disconnected at any time (see [Disconnecting](#disconnecting)).

### Automatic cleanup

- Expired sign-in sessions are deleted every hour.
- The encrypted copy of a substitute link is erased within an hour after its day ends.
- The encrypted copies of a conference's codes are erased within an hour after its last time.
- A co-teacher invite works for 7 days. Its encrypted copy is erased when it's used or cancelled, or within an hour after it expires, and the invite is deleted 30 days after it was made.
- The encrypted copy of a school's join link is erased when the link is turned off, or within an hour after it expires.
- A school's classes are deleted 30 days after their teacher leaves the school, with every mark and note in them and any of their students who aren't in another of the teacher's classes. An administrator can delete them sooner, or give one back to the teacher.
- Parent conferences are deleted 30 days after their last time, with every time, code, and family change in them. A conference that never gets a time is deleted after 90 days.
- Records of which reminder emails a school sent are deleted 2 weeks after the event's date. Emails about an event being made, changed, or cancelled are deleted 3 days after they're queued.
- Rate-limit counters delete themselves within an hour at most.
- The record of who opened which student records is deleted after one year.
- A device's notification setup is deleted when you turn notifications off or sign out on it, when the device tells us it no longer takes them, and after 30 days without the app being opened on it. Notes of which reminders were sent are deleted after 2 days.

### Deleting your account

Choose **Delete account** on your Account page. You're signed out everywhere right away, your substitute links, conference codes, and co-teachers stop working, and we email you in case it wasn't you. For 7 days nothing is deleted, and signing in again cancels it. (We keep no backups, so this is the only way back.) After 7 days, we delete your account and everything in it: classes, students, marks, mark types, groups, lesson plans and templates, substitute links, parent conferences, co-teacher connections, notification setups, your school membership, and your Google Classroom connection. A school's staff list and calendar belong to the school, so they stay. If you're in a school, your school's classes stay with the school for 30 days, as when you leave, and then they're deleted; until then the school sees your name on them, but your email is removed and the account can't be signed in to. We also cancel TeachForFree's access to your Google Classroom at Google.

Can't sign in? Email [a.barragan.89@gmail.com](mailto:a.barragan.89@gmail.com) from the address you sign in with, and we'll delete it for you and tell you when it's done.

### Accounts nobody uses

So that student information isn't kept longer than it's needed, we delete a teacher's account that nobody has used for 24 months. At least 30 days before, we email the address you sign in with. Signing in once keeps the account, and starts the 24 months again. We don't do this to accounts in a school, to accounts we've turned off, or while a co-teacher still uses your classes.

### No backups

We don't keep backups of the database. When you delete something, it's gone for good. It also means that if our database is ever lost, what's in it can't be recovered, so keep your own copy of anything you need, like printed student reports.

Our server also keeps logs of events like sign-ins and errors. They never contain student names or lesson plan text, and we use them only to run and fix TeachForFree.

## Your choices and rights

- **See and fix your information:** everything you've added is in the app. You can rename students and classes, edit lesson plans, and delete marks.
- **Get a copy:** Account → Download your data makes a copy of everything in your account, and Download on a student's page makes a copy of that student's record. They're spreadsheet files, and they aren't encrypted, so keep them somewhere your school allows.
- **Delete:** see [Keeping and deleting data](#keeping-and-deleting-data).
- **Sign out everywhere:** if you lose a phone or stay signed in on a shared computer, Account → Sign out everywhere ends every session at once, on every device, and stops reminders on all of them. A device that saved your class list erases it the next time it goes online.

Depending on your state, you may have other privacy rights. We honor requests to access, correct, or delete information from everyone, wherever they live. We don't sell personal information or share it for targeted advertising, so there's nothing to opt out of.

## Changes to this policy

When we change this policy, we'll update the date at the top. If a change is significant, especially one about student information, we'll tell you in the app or by email before it takes effect. We won't start using student information in a new way without telling you first and, where the law requires it, getting consent.

## Contact

Questions, requests, or concerns? Email [a.barragan.89@gmail.com](mailto:a.barragan.89@gmail.com). Parents, please contact your child's school first (see [Student data, FERPA, and COPPA](#student-data-ferpa-and-coppa)).

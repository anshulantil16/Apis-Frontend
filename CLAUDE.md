# APIS Intranet — Frontend

React + Vite frontend for the APIS India intranet. Two people work on this
repo (Anshul and Rainy) from separate laptops, through separate Claude
sessions. This file is how those sessions stay in agreement, because it
travels with git and each machine's Claude memory does not.

**Keep it current.** When a change alters a contract other code depends on —
a shared helper, an API shape, a convention — record it here in the same
commit. The other person's session has no other way to learn it.

## Branches

One branch per person — `dev_anshul`, `dev_rainy`, `dev_abhay`, `dev_sahil` —
plus `qa`, and they are all kept **identical**. Work lands on your own branch
and is then fast-forwarded onto the others.

**Everyone commits as `anshulantil16 <anshul@apisindia.com>`** (one shared git
account), so git authorship says nothing about who wrote a change — the branch
it arrived on does. Abhay (GitHub `APIS2004`) joined on 30-12-2026; `dev_abhay`
is his.

`prod` is the exception and is never in that set: `qa` is merged into it when a
release is asked for, never the other way round.

## Building — this one bites

```bash
npm run build:qa      # QA. Always this one.
```

`npm run build` is **production** mode: it reads `.env.production`, so the API
points at port 80, which is PROD. A QA site built that way silently talks to
the production backend.

**`npx tsc --noEmit` checks nothing here.** The root tsconfig is
solution-style (`"files": []`), so it exits clean on code that does not
compile. Use `tsc -b`, or just `npm run build:qa`, which runs it. A push that
fails `tsc -b` cannot be deployed at all — the server keeps serving the old
bundle while appearing to have deployed.

## The dashboard home page

`IntranetHomePage.tsx` renders it; `IntranetHomeShared.tsx` holds the data
hooks and the static arrays. Two things there are easy to confuse:

- `WHATS_NEW` is a hard-coded array about **this intranet's own tools**. It
  ships with a build.
- `useNews()` / Daily News is **company and industry news**, written in Admin
  Console › Dashboard Content and stored in `noticeboard.NewsItem`. The strip
  sits under Your Tools and hides itself entirely when nothing is published,
  rather than showing an empty frame.

Every "View all" on this page opens a popup, not a route. Keep it that way:
a popup has no screen to find a way back from.

## Help Desk (`src/features/helpdesk/`)

**The product is called Help Desk.** It was AdminPulse, and before that
RoomPulse. Every string a user reads says Help Desk. Three internal names
deliberately still say otherwise, because each is paired with a backend
identifier that cannot move without rewriting live tables: the API base
`/api/roompulse`, the `roompulse_session` storage key, and the
`X-AdminPulse-Session` header. Do not "fix" those to match the brand.

**Every call goes through `rpFetch`** from `HelpDeskShared.tsx`. Never call
`fetch` directly.

`rpFetch` attaches the session token minted at sign-in
(`X-AdminPulse-Session`) and, on a 401, clears the session and returns to the
login screen. The server takes identity from that header alone — sending
`email: session.email` in a body does nothing now, and used to be the whole
of the security model.

**Nobody signs in to Help Desk twice.** It is opened from the dashboard, by
somebody the portal identified a moment ago. `ensureSession()` asks `/me/`
who the server thinks is calling and returns that — so use it, not
`loadSession`, anywhere that decides whether this person is signed in.
`rpFetch` sends the intranet's `Authorization: Bearer` alongside (backend
CLAUDE.md has the rules that keep that safe).

**It reconciles on every open, not only when there is no session.** A Help
Desk session that is *present* can belong to somebody else: these last twelve
hours and live in the browser, so on a shared laptop the next person signs in
to the dashboard as themselves and was shown the previous person's name,
tickets and queue. The server resolves such a request to the dashboard
identity, so asking it is what detects the mismatch — and what the page then
renders as. Do not "optimise" the call away when a session already exists.

Four things follow, each of which looked like a bug the first time:

- **A derived session has `token: ''`.** That empty token is the flag: it is
  what tells the page this person did not sign in here, so the sign-out button
  is hidden for them — clearing a derived session just hands the page the same
  identity again on the next render, i.e. a button that does nothing. They
  sign out from the intranet, where they signed in.
- **`loadSession` drops a token-less session once the intranet token is
  gone.** Otherwise the page renders as that person while every call it makes
  is refused.
- **A derived session also carries `via`, the intranet token it came from, and
  is dropped the moment that token changes.** It belongs to that sign-in, not
  to the browser. This is the synchronous half of the shared-laptop fix: the
  wrong name never gets a frame, rather than being corrected once `/me/`
  answers.
- **`rpFetch(url, init, { allowUnauthorised: true })` for any call that ASKS
  whether somebody is signed in.** A 401 is the answer to that question, not a
  failure, and the usual reload-on-401 turns it into an endless reload with
  the sign-in screen never getting a frame. `ensureSession` and Ask APIS's
  `deskGet` are the only callers.

The room grid is live: it re-fetches every 30s and the server derives each
room's status from the clock, so a meeting frees its room on its own. Admin
and Super Admin also get a "Free this room now" control on an occupied card —
finished early (`action: 'release'`) or cancelled (`action: 'cancel'`), which
are two different records, not two words for the same thing.

Vocabularies the server owns (ticket status, priority) are read through
`ticketStatusMeta()` / `ticketPriorityMeta()`, which fall back to rendering
the raw value rather than reading `.label` off `undefined`. Both lists have
grown once already.

A panel that fetches must check `res.ok` before setting state. A non-OK body
is `{error}`, and feeding it to the renderer is how a 403 became a dashboard
full of dashes instead of a message.

A ticket row carries `origin`: `requested` or `logged`. Logged rows are work
the team did with no ticket behind it, so anything counting "received" or
"raised" must exclude them, and anything dated must read `performed_on` rather
than `created_at` / `updated_at` — a job done Friday may be written up Monday.

A ticket's `history` is its audit trail — shown by `TicketTrail` in My
Requests. The ticket row itself only carries the most recent review.

**Times are picked with `Time24`, never `<input type="time">`.** The browser's
time box follows the Windows clock setting and shows AM/PM on most machines
here, with no way to turn it off. `Time24` (`helpdesk/Time24.tsx`) is a 24-hour
hour/minute grid that reads and writes the same `"HH:MM"` string, so the
server sees no difference; `allowEmpty` gives `""` for an optional time. Its
panel is portalled to `<body>` with fixed coordinates — rendered in place it
was clipped by scrolling boxes and painted under the next card. Book a room
passes `min`: today starts from now, and End is always after Start.

## Goal Setting (`src/features/goalsetting/`)

Calls go through `call()` in `api.ts`, which attaches the session token minted
at sign-in (`X-GoalSetting-Session`). The two file downloads use `fetch`
directly and carry the header themselves — anything new that does the same
must too.

A sheet comes back with `your_role`: what the signed-in person is **to that
sheet**, decided by the server from the org chart. Obey it rather than
`me.user_type`. On your own sheet you are the employee, even if you are an HOD
— reading the role off user_type is what stopped managers and HODs filling in
their own goals.

Who is a reviewer is decided by `reports_count` / `hod_reports_count` — who
actually reports to them — not by user_type, so a manager typed into the
upload sheet as "Employee" still gets their team.

### People come from the directory, not a spreadsheet

The People tab's main action is **Sync from directory**, which pulls everybody
out of `accounts.PortalUser` with their department, designation, reporting
manager and HOD. Upload sheet and Template are still there, demoted to
secondary buttons, for somebody HRMS does not know about yet.

The sync answers with `unresolved_hods` and **that list must stay on screen**.
HRMS gives the HOD as a name with no employee code, so it is matched back by
name and some names match nobody or two people — those employees are left with
no HOD rather than pointed at a guess. The amber panel is how the admin learns
which spellings HR needs to fix; swallowing it would leave people silently
unreviewable. See the backend CLAUDE.md for the counts.

## SalesIQ (`src/features/salesiq/`)

Figures come from two source files with different coverage, so panels carry a
`<Coverage>` badge saying what share of sales they can speak for — a category
chart legitimately totalling 6% of the headline is not a bug. Breakdowns with
no column feeding them are not rendered at all; `filters/` returns
`absent_dimensions` for that.

Months with a plan and no result yet come back as `null`, not `0`. Chart
series over them need `connectNulls={false}` or the line falls off a cliff.

## Attendance dashboards (`src/Components/`)

Two of them, from two different exports, and they do **not** share code:
`DelhiAttendanceDashboard` reads Pocket HRMS, `AttendanceDashboard` reads the
BIZOM field export. Three rules the BIZOM one now holds, each written because
the figure was wrong without it:

- **BIZOM closes an unclosed day by stamping `23:59`.** That is the system
  giving up, not a punch. `isAutoEod()` flags those rows, they are counted on
  their own rather than as EOD compliance, and no working-hours figure is
  derived from one — a 23:59 close reads as a fifteen-hour day and drags
  every average with it.
- **Hours are computed, not read.** BIZOM has no duration column (Delhi's
  export does), so `workedMinutes()` subtracts the in punch from the out
  punch and returns 0 unless both are real times and the day closed properly.
- **`isOnLeave()` is present-first** (`!isPresent && isLeave`), and every
  count and card goes through it. A half day carries both a punch and a leave
  note; reading it as leave hides the punch that was made. A row that *is*
  leave shows the leave type and no punch at all — a blank clock beside
  somebody on approved leave reads as a missing punch.

Everything derived about a row — its category, its flags, its hours, its
distance — is computed once by `enrich()` and read from `Row` thereafter, so
a figure on a card, in the table and in the CSV cannot disagree.

**Counts come from `scoped`, the table comes from `shown`.** `scoped` is the
day (date + search); `shown` is `scoped` after the flag filters. Reading the
card counts off the filtered set zeroes every other card the moment one is
clicked, leaving nothing to click next. Several flags at once mean **any of**,
not all — the four status flags are mutually exclusive, so an all-of rule
answers nothing for the pair most worth seeing together.

`Start → EOD` is the **straight line between the two punches**, never
distance travelled: the file has two points and no track, so a loop that ends
where it began scores zero. Say "start → EOD" in any new label.

**The photo check runs on the server**, at
`POST /api/user_management/photo-check/`. It cannot run here: reading a
photo's pixels out of a canvas needs BIZOM's host to send
`Access-Control-Allow-Origin`, and it does not — the image displays in an
`<img>` and is unreadable to every line of code on the page. The in-page
version in `photoCheck.ts` is kept only as a fallback for a backend too old
to have the endpoint, and it will find nothing against the real host.

It answers blank / no_person / ok / unreadable. **`no_person` is a skin-tone
colour test, not face recognition** — say "may not be a person", never
anything stronger. `badPhoto` and `noPerson` are the two flags not in
`Row.flags`, because they need the fetch, so every filter goes through
`holds()` and never `r.flags.has()` directly.

The scan is a button, never automatic: a day is hundreds of images.

Group-by is offered only for columns the uploaded file actually carries
(`GROUP_FIELDS` filtered against the data). The BIZOM export has Zone and
Beat but no Sub Zone, manager, user type or designation, and offering those
four produced a dropdown where five of six options answered "Not Assigned,
everybody". Groups sort naturally (`byName`, `Intl.Collator` with
`numeric: true`), so GTR2 comes before GTR10.

Column matching tries an **exact** header name before any partial one.
`EOD_Location` contains `eod`, so a loose-only match answers `get('eod')`
with the location the moment that column comes first in the sheet.

The Delhi late cutoff is `LATE_MINS`, one constant with four readers. 11:00
sharp is on time — every check is a strict `>`.

## Sending exceptions out as a picture (`shareSheet.ts`)

Both attendance dashboards can hand a group — or one person — to whoever
owns them as a JPG, because an HOD gets a message, not a login. The sheet
carries the date it is **for**, the names, and what is wrong.

**It is drawn on a canvas, not screenshotted.** html2canvas over the cards
cannot work here: the BIZOM photos come with no CORS header, so drawing one
taints the canvas and `toBlob` then refuses outright — the download silently
does not happen. Photos therefore arrive as data URIs from
`/api/user_management/photo-thumbs/`, which have no origin. A face that could
not be fetched is initials on a grey square, never a failed download. Drawing
it also keeps the app's furniture out of something being forwarded.

`renderSheet` caps at `MAX_ROWS` (60) and says so in the footer — past that
it is a wall of names nobody reads, and the canvas nears the height at which
`toBlob` returns null. Callers slice their photo fetches to the same cap.

Both dashboards now share the same filter shape: KPI cards with a `flag` are
toggles, exceptions get chips, several at once mean **any of**, and counts
come from the pre-flag set so clicking one card does not zero the others.
Delhi's thresholds live in `SHORT_HOURS` and `LATE_MINS` — one constant each,
read by the flags, the KPI and the row rendering alike.

## `overflow-x-auto` gives you a vertical scrollbar too

Per the CSS spec, a non-`visible` `overflow-x` forces `overflow-y` to compute
to `auto`. So `<div className="overflow-x-auto">` is a scroll box in **both**
directions, and anything that pokes out of it vertically — `.tp-reveal` starts
cards 18px low, `.tp-tilt:hover` lifts them 4px — fills it and paints a second
vertical scrollbar right next to the shell's own.

**Pair it with `overflow-y-hidden`** on any wrapper whose children animate or
hang outside the box. The shell (`IntranetShell`) owns the one vertical
scroller the app is meant to have: `h-screen overflow-hidden` outside,
`flex-1 min-h-0 overflow-y-auto` on the content area. Nothing inside should
scroll vertically unless it deliberately sets a height.

The same rule bit `APIS_TREE.tsx`, where it clipped the bracket labels rather
than adding a scrollbar. There are ~50 `overflow-x-auto` wrappers in this repo
and only the Data Extractor ones have been audited.

## The home page scrolls in two columns

At `xl` and wider, the centre column and the right rail each scroll on their
own (`colH` in `IntranetHomePage`), sized to what is left below the ticker,
with a 40px footer strip under both. The shell's outer scrollbar is hidden on
the page (`useHideScrollRail`) and **the page itself must not scroll**: when it
did — by the footer's height — wheeling over the footer dragged both columns
and carried the BSE ticker off the top. The ticker is `sticky top-0` as well.
Anything added below the two columns has to be subtracted in that measurement.
Under `xl` the rail is hidden and the page scrolls as one, as before.

## Conventions

- Every new full-page screen needs a visible way out (a back button).
- Panels with nothing to show are hidden, not rendered empty — an empty card
  reads as broken.

## Medical Insurance (`src/features/insurance/`)

A launcher, not a viewer. The insurer's integration document gives us a
sign-in redirect and **no data API**, so this page cannot show anybody's
health card, cover or claim status — it signs them in to the insurer's portal
and that portal shows them. Say that on screen rather than implying the
intranet holds the records.

- `insuranceLaunchUrl()` returns a **single-use** URL. Never cache one: it is
  a key to somebody's medical records with a three-hour life.
- **The new tab is opened synchronously inside the click**, then pointed at
  the URL once it arrives. Opening it after the `await` puts it outside the
  user gesture and every popup blocker swallows it — the button then does
  nothing at all, with nothing to show for it.
- **Never put `noopener` in that `window.open` feature string.** It returns
  `null` by specification when `noopener` is set — severing the handle is
  what the flag does — so the handle this pattern needs is always null, the
  code falls through to `window.location.href`, and **the intranet tab
  itself navigates to the insurer** while an empty tab sits on `about:blank`.
  That shipped once and looked exactly like "nothing is opening". The same
  protection is applied by nulling `tab.opener` after the navigation.
- Destination tiles are filtered against the keys the server actually offers,
  so the eleven in `GROUPS` can go stale without rendering a dead button.
- `ready` is two things at once: the connection is configured **and** this
  person can be identified to the insurer. Someone with neither an email nor
  an employee code cannot be, and is told so instead of being given buttons
  that all fail identically.

## Attendance (`src/features/attendance/`)

Live from Pocket HRMS — a date or a range, no upload. Separate from the Data
Extractor's two attendance dashboards and separately granted.

Same filter contract as those dashboards: KPI cards with a flag are toggles,
counts come from `scoped` (the pre-flag set) so clicking one card does not
zero the others, and several flags at once mean **any of**.

- **Hours are blank on an unswiped day, never zero and never derived.** The
  day did not close; a duration taken from one reads as a fifteen-hour shift.
- **`noRecord` is not "absent".** HRMS returns a blank row for every employee
  on every date, future dates included. What the blank MEANT now comes from
  HRMS's own `Status`, merged in from a second endpoint — see the backend
  CLAUDE.md. The footnote on the page says what is still unknowable — keep it.
- **HRMS files approved leave as `Absent`.** Their word, not ours. The row
  carries `leave` beside it and the chip for `absent` is suppressed where it
  does, because showing both reads as a contradiction. **Count
  `absentUnexplained`, never `absent`** — the Absent card, `analytics.ts` and
  the reports all do, and using `absent` puts people on sanctioned leave into
  a report called "worth a conversation".
- The row's detail fields (`status`, `applyLabel`, `leaveBalance`, `shift`, …)
  are all **optional**: a backend without the second feed, or a fetch where it
  failed, simply leaves them off and the screen falls back to what it always
  showed. `data.dayDetail === false` is the case to say out loud, and the
  caveat box does.
- **There is no overtime column** and must not be one: `OTHours` is `-` on
  every row this tenant returns.
- `late` (HRMS, vs the person's shift) and `afterCutoff` (vs the 11:00 clock
  rule) are both shown and routinely differ by an order of magnitude. The
  explanation sits under the cards, not in a tooltip, because it is the first
  thing anyone asks.
- Dates are built with a local `iso()` helper, **not** `toISOString()` — that
  converts to UTC and in IST returns yesterday for anything before 05:30.
- "By person" averages over the days that **have** a duration, not over every
  day in the range: dividing by days nobody closed drags the average down.
- Facet dropdowns render only when the fetched rows actually carry that
  column (`Picker` returns null on an empty list).

### Its table layout is deliberate

The first build had twelve columns and **the Status chips fell off the right
edge** — the one column that explains the row. Related fields are now paired
into single cells (grade under designation, the two punches as one
`in → out` span, late/early as one signed variance) so it fits a laptop, and
the chips sit under the name where they are read with it. Adding a thirteenth
column puts it back where it was.

`sticky top-0` on `<thead>` only works because the table is **in the page
flow** at desktop width — the shell's content area is the scroller. An
`overflow-x` wrapper would make the header stick to a box that never scrolls
vertically, i.e. do nothing. The horizontal scroller is therefore
`max-lg:` only, and paired with `max-lg:overflow-y-hidden` for the
double-scrollbar rule above.

**No-record rows are hidden from the table by default and never from the
counts.** 189 of 720 rows on a normal day are blanks for people the feed has
nothing on; left in, they fill the first screen with dashes before a single
real punch appears. The toggle says which state it is in, and asking for the
`noRecord` flag explicitly always overrides the hiding.

Rows render `PAGE` (150) at a time behind a "Show more" — a month is ~22,000
rows and React will happily try to draw all of them.

**It opens on Delhi HO**, scoped by employee code prefix (from
`meta.homeOffice.codePrefix`), not by the location dropdown — see the backend
CLAUDE.md for the counts that forced that. The scope is applied inside
`scoped`, i.e. **before** the flags, so the KPI cards count head office only
while it is on. "Everyone" is one click.

### Every CSV goes through `csv.ts`

Four exports in Reports and the Day-rows download all call `downloadCsv`.
Three things in it are not cosmetic, each from a real export opened in Excel
on 23-11-2026:

- **The file starts with a UTF-8 BOM** (`\uFEFF`). Without it Excel on
  Windows decodes the bytes as Windows-1252 and the em-dash this app uses for
  "nothing here" arrives as `â€"` down four whole columns. The
  `charset=utf-8` on the blob type is advisory and Excel ignores it — the BOM
  is the only thing that works.
- **An empty cell is empty, not an em-dash.** `—` is a reading aid for a
  screen; in a spreadsheet it is text sitting in a numeric column, so SUM and
  AVERAGE return 0 or `#VALUE!` and a filter for blanks finds nothing.
- **Numbers are written unquoted.** Excel is inconsistent about reading
  `"521"` back as a number, and a text column will not SUM. Everything else is
  quoted — names and departments carry commas.

The Day-rows export carries both the readable duration and a `(mins)` integer
beside it, because `8h 41m` cannot be averaged. Its last column is **Status**,
not the raw flags: `statusText()` turns `noRecord absent` into `Absent`.
`noRecord` and `sunday` are deliberately not printed — one of
absent/weekOff/holiday/notYet always sits beside `noRecord` and says the same
thing in plain words, and `weekOff` already covers `sunday`.

### Overview charts, and why the colours are what they are

`AttendanceCharts.tsx` uses four hues, and they were **validated, not chosen
by eye**: teal `#0d9488` (on time), amber `#f59e0b` (late vs their shift),
rose `#e11d48` (after the clock cutoff), violet `#7c3aed` (unswiped). Worst
adjacent pair under colour-vision deficiency is ΔE 16.6; worst normal-vision
pair 25.6.

**Do not "align" them to the table's chip colours.** That set was tested
first and FAILED: Tailwind's `orange-500` and `rose-500` sit at ΔE 12.7,
under the 15 normal-vision floor — full-colour readers cannot reliably tell
them apart either. Amber is the one hue under 3:1 contrast on white, which is
why every chart carrying it also carries a legend, a tooltip and a matching
table in Reports.

One axis per chart, always. The daily trend plots three counts of **people**,
which share a unit honestly; a rate and a count on one plot would invent a
relationship that is not in the data.

### `analysed` vs `shown` — the distinction is load-bearing

- `scoped` — date, search, facets and the Delhi HO scope. The KPI cards count this.
- `analysed` — `scoped` after the flag toggles. **Every statistic, chart and
  report reads this one.**
- `shown` — `analysed` with the no-record rows collapsed and the sort applied.
  **The Day-rows table, and only that table, reads this.**

`hideBlank` is a reading convenience, not a filter on the data. It was wired
into the statistics first time round and the result was "Turned up 100%" with
every no-record figure at zero — because the rows it hides are exactly the
ones those figures are about. The By-person table also reads `analysed`,
since it has a No record column.

### The arrival histogram trims its window on purpose

Untrimmed, five real days of head office spanned **01:30 to 16:00 — 59
buckets, 38 of them empty**, because of one 01:30 punch, one 14:15 and one
16:00. The hours anybody actually wants to read were squashed into a third of
the width by three rows. The plotted window now covers the central 98% and
the tails fold into faded, labelled edge bars. **Nothing is dropped** — the
bucket counts still sum to every punch there was.

The cutoff `ReferenceLine` is guarded by a check that its bucket exists:
it matches a CATEGORY axis by label, so outside the window it silently draws
nothing.

### Today is not a finished day

`DayPoint.partial` marks it. On a real 20-Nov fetch all 60 punched-in people
were "unswiped" at noon — nobody had gone home yet. Anything plotting the
daily series has to say so, or it reads as a collapse.

### Absences are the point of the screen

`noRecord` rows used to be collapsed by default under that name, which hid
every absence on a dashboard whose job is to show them. The server now says
what each blank means (`absent` / `weekOff` / `holiday` / `notYet`) and they
are **shown by default**. The toggle survives for looking at real punches
only; it has never affected the counts.

- `absent` has its own KPI card, its own rose row tint, and leads the
  "worth a conversation" report. **Say on screen that it is not proof of
  absence** — an approved leave is indistinguishable in this feed.
- `noRecord` renders no chip of its own: one of the four meanings always
  sits beside it, and both would read "No record Absent" on every row.
  `sunday` renders none either, because `weekOff` already says it.
- The Delhi HO scope reads `meta.homeOffice.codePrefixes` (a LIST — `HO,NA`).
  `codePrefix` is the old single value, kept only so an older bundle does not
  break.

## Wishes (`src/features/home/wishes.tsx`)

The Wish button on the Birthdays / Anniversaries card and its "View all"
popup, the banner on your own day, and the wish rows in the bell.

**`WishButton` renders only when `person.is_today`.** The cards list the week
ahead and "View all" the rest of the month, and a wish can only be sent on the
day itself — a button on a row three days out would promise something the
server refuses. The server applies the same rule and is the authority; this is
the visible half of it.

**Nothing in this file decides when a *received* wish is visible.** The server
files each wish against the day it is for and only ever returns today's, so the
frontend polls and renders. Do not add a date check to the feed: a tab left
open overnight would then be showing yesterday's greetings against today's
date, and the two halves would have to agree forever.

`useMyWishes()` polls every three minutes and re-asks when the tab comes back
to the front — on your birthday the count climbing through the morning is most
of the point, so it is faster than it strictly needs to be.

`WishButton` seeds its "Wished" state from the server's `wished` flag and then
owns it. The celebrations feed is fetched once and shared by four render sites
(two cards, two popups), so re-fetching it to flip one button would reload all
four. The server is asked again on the next page load and is the authority.

`markSeen` clears the bell's dot only. It does not hide a wish — a greeting
that vanishes the moment you glance at it is worse than no greeting.

The bell in `IntranetShell` now has a real backend behind it. The comment
saying otherwise is gone; wishes and unread messages both feed it.

## Plant Manpower (`src/features/manpower/`)

The plants' daily manpower register, uploaded as a sheet (.xlsx or .csv).
Granted separately (`AppKey.MANPOWER`), in the sidebar's Resources section
beside Attendance.

**Nothing on this page derives a figure the server already answered.** Every
number comes from `GET /api/manpower/dashboard/`, which computes it over the
rows in scope — the cards, the charts and the tables therefore cannot
disagree. The `rows/` endpoint is for the table alone and is capped at
3,000; the figures above it are over every row in scope, never over that
slice. Read the backend CLAUDE.md before changing anything about the two
totalling rules — the page explains them on screen and that wording is the
product.

- **The hours and the head-count are two charts, not two axes.** They are
  different units; one plot would invent a relationship that is not in the
  data.
- The four hues are the ones already validated for the attendance
  dashboards — teal, amber, rose, violet. Do not re-pick them by eye.
- **"Needs a look" is a toggle, not a filter panel.** It is the question the
  tile raises, and the register table answers it in place.
- Every table's horizontal scroller is paired with `overflow-y-hidden`, per
  the double-scrollbar rule above.

**It is six screens behind one filter rail, not one long scroll.** Overview,
Departments, People, Shifts, Needs a look, Register, Uploads — each answers
one question, and the filters apply to all of them at once, so a plant head
picks their department once and reads every screen scoped to it. The first
build was a single page of stacked panels and was unreadable by the time a
real register was in it.

- **Needs a look is a tab, not a toggle.** `onlyFlagged` is derived from
  which tab is open, so the flagged rows and the full register are one
  request shape and the two screens can never disagree about a total.
- The search box is debounced 350ms into `filters.q`; the server matches a
  name **or** an employee number from that one box, because nobody knows
  which of the two they have in front of them.
- **Light ground, like the rest of the intranet.** It was built dark once
  and that was wrong: the page sits inside the shell's light content area,
  so a dark slab in the middle of it read as a different product. The tiles
  carry their tone as a left edge and the icon's colour rather than as a
  fill — six filled cards in a row is a row with no hierarchy in it.
- **The filter rail offers only what the registers hold.** `data.filters`
  carries the date `span`, and which day/night and working/off choices
  exist; the date boxes are clamped to the span, a dropdown with one real
  choice is not rendered, and the span is printed on the rail. The presets
  are anchored on the **last day of the register**, not on today — a sheet
  is uploaded after the period it covers, so "the last 7 days" against
  today's clock answers nothing the moment it is a month old, and an empty
  screen is indistinguishable from a plant that filed nothing. Each month
  preset is labelled with the month it actually is.
- "Came in on an off day" means marked as an off day **and** with hours on
  it. An off day taken is `restDays` and is shown beside it, never added in.
- The Shifts screen prints the shift spellings the parser could not read,
  with counts. That list is the fix for an unreadable register, so do not
  hide it behind a "needs a look" tab.
- The chart hues are the validated 600-level steps as published
  (`#0d9488`, `#f59e0b`, `#e11d48`, `#7c3aed`). Do not re-pick them by eye.

## The punch popup is for everyone now, and the server still decides

`PunchPopup` (mounted once in `IntranetShell`) and `TodayPunch` (in My Profile)
both read `/api/attendance/my-punch/` through `fetchMyPunch`.

**The department pilot ended on 29-12-2026 and the popup now serves every
employee.** Nothing in this repo changes for that, which is the whole point of
how it was built: who the feature is for was never copied into TypeScript, so
opening it was one line on the server and no frontend release at all. Do not
add a list here now either — `'denied'` stays the one thing the page knows, and
the server stays the only authority. It also remains off entirely on a server
whose `.env` does not set `PUNCH_POPUP_ENABLED`, so the two screens must keep
handling a refusal however widely the feature is enabled.

`fetchMyPunch` therefore has three answers, and the middle one is the one that
bites:

- a punch — render it;
- **`'denied'`** — the server will not serve this employee. Render **nothing**:
  no heading, no panel, no message. `TodayPunch` returns `null` and the popup
  stops polling. The obvious handling — falling into the existing error box —
  would put "Today's attendance · couldn't load your punch" on screen for
  exactly the people the feature is being kept from, which is worse than
  showing them the feature;
- `null` — it broke. That one *is* the error box, and the 5-minute checks
  carry on.

Anything new that reads `fetchMyPunch` has to handle `'denied'` separately from
`null`.

**The shift window comes from `shiftWindow()` in `punchShared.ts`, never from
`punchIn + 8h30`.** The shift starts at 09:30 at the earliest; minutes before
that are extra time, and `extraMs()` (early + after the shift end) is the only
extra-time figure. The "Extra time" popup needs a completed shift — early
minutes alone on a short day are not "stayed extra". The backend's
`my-punch/` returns the same `shiftStart` / `earlyMinutes`.

## Identity Card QR (`src/features/home/idCardDraw.ts`)

**The QR is `qrText()`**, the one source for every card (own card, HR view,
editor, PDF): company, name, code, department, the return-if-found address,
and last the website `COMPANY_URL` (https://apisindia.com/en, asked for on
31-12-2026). Keep it short - every line makes the code denser on a 54 mm card.

## Manpower Planning (`src/features/manpowerplan/`)

Sanctioned headcount, who is actually on the floor, and the requests to go
past the plan — a different tool from Plant Manpower, which is the daily
register of hours. Granted separately (`AppKey.MANPOWER_PLAN`, view id
`manpower-plan`). Five screens behind one header: The plan, Requests,
Workforce, Analytics, Setup, each its own file beside `ManpowerPlanPage.tsx`,
which is the shell and nothing else.

**The tabs are drawn from `/me/`, never guessed.** `Me.rights` is the list of
what the server will let this person do and the shell shows the screens those
rights reach. It is **not** the security boundary — the server checks the same
right again on every call — so nothing in here may infer a right from a level,
a department or a job title, and when in doubt the tab is hidden and the person
asks. `me.source === 'default'` means nobody has set their rights yet, and the
page says so rather than looking broken.

**A field somebody may not see is absent from the payload, not blank.** A
supervisor without the attendance right gets workforce rows with no `inTime`
key and `canSeeTimes: false`; the columns then do not exist. **Never
`?? '—'` on a missing punch** — that turns "you may not see this" into "they
did not swipe", about a named colleague.

Other rules the screens keep:

- **Cards count the scope, tables count the filter.** The workforce KPI tiles
  are toggles and their counts come from the pre-filter set, so clicking one
  does not zero the others — the same contract as the attendance dashboards.
- **The level is the preset and a tick is the exception.** The rights editor
  shows what the level grants and records only departures from it, ringed in
  amber. `manage_access` / `manage_ladder` are disabled below the Administrator
  level, matching the server, which strips them whatever the dict says.
- Lateness chips say "late (shift unknown)" where the feed has no shift
  column. Keep the qualifier — the figure is assumed, not measured.
- Chart hues come from `HUE` in `ui.tsx`: the already-validated teal / amber /
  rose / violet. **Do not re-pick them by eye and do not add a fifth.** Amber is
  the one under 3:1 contrast on white, which is why every bar drawn in it
  prints its number beside it.
- Light ground, like the rest of the intranet. The header rail is a faint
  gradient, not a dark slab — Plant Manpower was built dark once and had to be
  redone.
- **Nothing on this page computes a headcount.** Sanctioned, approved extras,
  actual and the gap all come from `/overview/`, so a tile, a table row and a
  total cannot disagree — same rule as the Plant Manpower dashboard.
- **The two warning panels are the product, not noise.** `headcount.partial`
  means the punch feed could not be read and the actual column counts only
  people with an intranet account; `headcount.unmatched` lists the department
  spellings nobody could be filed under, with counts. Removing either turns a
  data-source problem into what looks like a department under strength. The
  fix is in HRMS, and the panel is how anybody learns that.
- A sub-department whose signed Total is not the sum of its own columns is
  flagged **"does not add up"** with the note beside it, never corrected.
- The ladder chips show all four rungs from the moment a request is raised,
  with the current one ringed: a `skipped` rung (the raiser's own) renders as
  `—`, not a tick, because they did not approve it.
- Dates are built with the local `iso()` helper, never `toISOString()` — in
  IST that returns yesterday for anything before 05:30.
- Table rows that expand use a keyed `<Fragment>`, not `<>`: a bare fragment
  cannot carry a key and React then re-renders the wrong row on expand.
- **Six screens now, not five.** People flow (`MovementScreen.tsx`) sits
  behind the same `view_analytics` right as Analytics.
- **The plan and the board are joined.** A department drawer offers "See the
  people", which switches tab and seeds the board's existing debounced search
  with the department name — rather than inventing a second filter the server
  would have to learn. It is offered only with `view_people`.

### The friendlier face (31-12-2026)

Asked for so that somebody who never reads dashboards still enjoys opening it.
Nothing about the data, the rights or the wording of the caveats changed.

- **The header is `Welcome`** in `ManpowerPlanPage.tsx`: a greeting with the
  person's first name, the same level / scope / rung chips, a drawn plant
  (`PlantArt`, decorative SVG), and "n requests are waiting on you" as a
  button that opens Requests filtered to `waiting`. Tabs are cards with a
  three-word hint each (`TABS[].hint`).
- **`PeopleMeter`** draws the Overview figure as rows of little people,
  filled for who is here and outlined for open places. Each figure is a fixed
  number of people and **the legend says how many** — never one-to-one past
  ~40 — and the exact counts are printed beside it. Over the number spills
  past the row in rose.
- `Hero` takes an optional `mood` (one plain sentence saying what the figure
  means) and icon + tone per stat. `Tile` reads the hue out of its old
  `border-l-<hue>` class (`lookOf`) for its icon bubble, so callers did not
  change. `Card` takes an optional `icon` / `tone`. Figures count up
  (`CountUp`), which reduced-motion skips; strings render as they are.
- The four department shapes are also big toggle tiles above the toolbar —
  the same `shape` filter as the dropdown, counted over the whole scope.
- **Departments open as cards by default** (Table is still one press away).
- Gradients on bubbles and washes are decoration only. The chart hues are
  still the validated four and nothing new encodes data in colour.
- **Popups and forms share one kit in `ui.tsx`**: `Modal` takes an optional
  `icon`; `FIELD` is the one input/select/textarea class; `Field`,
  `FormStep` (numbered group that ticks when done), `ChoicePills` (a
  handful of choices as pills, `role="radio"`), `NumberStepper`,
  `PrimaryButton` / `GhostButton`. Use these rather than a new set of
  classes, so every dialog in the tool keeps one look.
- **Raise a request** is four `FormStep`s (where, who, how long, why), with a
  live sentence of what will be sent and the four rungs drawn under it. The
  ladder there is a picture of `Requisition.LADDER` only; the server still
  decides who signs. Kind / shift / priority are pills, read from the list
  payload, never hard-coded. Choosing Urgent turns the dialog rose.

### The plan opens on one figure, not four tiles

`Hero` in `ui.tsx` replaced the four equal cards at the top of the Overview.
The question that screen exists to answer is "are we under our number or over
it", and four cards in a row gave it no more weight than the three figures
that qualify it. The accent is a 3px hairline across the top, not a filled
panel — light ground, same rule as everywhere else here.

**`Stack` draws at most three segments and every one of them is labelled.**
The signed budget splits five ways and five categorical hues cannot be drawn
honestly: the validator FAILS a fifth — slate is chroma 0.041, under the floor,
so it reads grey. The five columns are therefore grouped into On roll /
Contract / Upcoming (teal, violet, amber: all checks pass, ΔE 21.0 worst
adjacent under CVD), and the five-way figures stay in the sub-department
table where they came from. Do not add a fourth segment to it.

`Spark` is the short monthly series. **A month with nobody is a flat tick, not
an omission** — a quiet month and a missing month must not look the same.

### People flow says what it cannot know

The screen carries two panels that are the product, not small print: there are
**no leavers** (HRMS is asked for active people only and the portal holds no
exit date, so an attrition figure would be invented), and the counts are of the
**intranet directory**, which is the on-roll population — most contract workers
have no account. Both panels stay.

`monthLabel()` builds '2026-07' → 'Jul' from the string. **Never
`new Date(month)`** — that parses as UTC midnight and in IST renders the month
before.

### Detail comes forward; the list stays put

`ui.tsx` carries two dialog shells and they are not interchangeable:

- **`Modal` is a decision.** It interrupts: raise a request, confirm a
  rejection or a withdrawal, correct a signed figure.
- **`Drawer` is a reading.** It slides in beside the list you came from,
  because the next thing you want is usually the row below — which is why
  every drawer has **Previous / Next**, and why they step through the
  *filtered* list rather than the whole one.

Both run through `useLayer`: Escape closes, the page behind stops scrolling,
the backdrop is clickable, focus moves into the panel and returns to where it
was. The scroll lock **restores the previous `overflow` rather than clearing
it**, so a confirm opened over a drawer does not unlock the page as it closes.

Three screens were rebuilt onto this and the reason is the same each time: a
department used to expand inline and push twenty rows down the page, and a
request rendered as a tall card carrying its reason, four rungs, every note
and up to four controls — twelve of those is a page nobody reaches the bottom
of, and the one waiting on you looked like the eleven that were not.

### Filters, sorting, and what the toolbar owes you

`Toolbar` is the sticky bar: controls on the left, **"n of m shown"** on the
right, and a Clear filters button that appears only once something is
narrowed. Never ship a filter without that count — narrowing to nothing and
not knowing why is how people decide a screen is broken.

- **Facets are built from the rows actually present**, never from the master.
  A department dropdown offering twenty where the board holds three is a list
  that mostly answers "nobody".
- `Toggle` carries its own count and **disables at nil rather than hiding** —
  a filter that disappears when empty makes the row of them move under the
  cursor.
- `useSort` holds the sorting. Pressing the column in force flips direction; a
  new column starts **descending**, which for every figure here ("biggest
  gap", "longest waiting", "most people") is what somebody wants first.
- `SortHead` shows its arrow **only on the column in force**. Three greyed
  arrows across a header row read as decoration and stop meaning "press me".
- Blanks sort last in both directions: an empty punch time is not an early
  arrival, and a decided request has no waiting time.

### Donut and Funnel

Same colour rule as `Stack`: **three parts, four at the very most, each
labelled with its own number**, in the validated order teal → violet → amber.
Two consequences already in the code — Analytics draws rejected and withdrawn
as one slice, and the workforce donut leaves lateness out entirely, because
somebody who came in late is *also* on the floor or gone home and one person
cannot sit in two parts of one whole.

`Funnel` is plain bars on one scale with the **drop named between them**, not
a tapering polygon: a taper encodes the same number twice, in width and in
area, and the area always lies.

### Toasts, and `Skeleton`

Actions in here send mail and change what other people see. The old screens
answered a press by quietly re-fetching, which looks identical to a press that
did nothing. `useToasts` lives in the shell and `push` is handed down;
**errors stay until dismissed, successes clear themselves** — nobody needs to
sweep up good news. Say what actually happened ("Reminder mailed to …",
"Recorded 3 of 5 as joined"), not "Saved".

`Skeleton` replaced the "Reading the plan…" line. Every screen here is a row
of tiles over a table and drawing that shape while it loads is the difference
between waiting and wondering.

### The roster panel says what it cannot name

The department drawer carries "Who these people are" — the named roster behind
the signed figure, from `GET /roster/` (`getRoster`). Three rules:

- **It is fetched lazily, once, and only on the first drawer opened** by
  somebody with `view_people`. It is four hundred rows of people and nobody
  reading the twenty-row table needs them. A failed fetch renders **nothing**:
  the drawer still answers the question it was opened for.
- **`sheetLoaded` false prints an amber paragraph, not a smaller number.** The
  signed workbook holds ~400 contract workers with no intranet account, so a
  directory-only roster is a floor and the panel says so. Removing that
  paragraph turns a missing data source into a department that looks staffed.
- **`present === null` renders an em-dash and the feed caveat**, never 0 —
  same rule as the actual column. Nobody is called absent on a feed that
  could not be read.

`allowed − named` is printed as a real gap: the difference between what was
signed for and the people anybody can name today, which is the number that
gets the workbook loaded.

### Reminders, and a request that ran out

`canRemind` on a row is the server's own answer, cooldown included, so the
button is hidden rather than pressed and refused. **The confirmation must
outlive the button**: the button disappears the moment the reminder lands
(the server starts a cooldown), and a confirmation rendered inside the same
block vanishes with it, which reads as nothing having happened. It is a toast
now, which is outside the drawer entirely and survives the drawer closing too.

`expired` is approved **and** past the date it was needed to. It is still
labelled Approved by the server, because expiry is a fact about today's date
and not a status — the `ran out` chip is the only thing that stops it reading
identically to a live approval. The Requests filters gained **Urgent** and
**Ran out** alongside the five that were there.

## UPLIFT Stars (`src/features/nominations/`)

**The product is called UPLIFT Stars**, with no "APIS" in front of it (asked
for on 29-12-2026; the hero and `App.tsx` carried the longer name for one
release). Every string a user reads says so -- the sidebar, the hero, the
shell tooltip, `App.tsx`'s title, the Setup name placeholder. The folder,
the view id `'nominations'`, the API base and the AppKey value stay as they
are: each is paired with a backend identifier that cannot move without
rewriting live grants. Same rule as Help Desk / `roompulse`.

### Never print a calendar month

`form.monthLabel` is the **round's own name** and is `''` until a super admin
sets one. It is never "December 2026" -- that shipped, in the hero, the tab,
the form heading and six sentences, and it told every employee this was a
monthly thing when it is a company-wide round somebody opens and closes.

So **do not interpolate `monthLabel` into prose.** `api.ts` exports
`forPeriod()`, `inPeriod()` and `periodOr()`; every sentence carrying the
name goes through one of them and reads correctly with nothing there. A
heading appends `· {name}` only when there is one.

`daysLeft()` counts to **`cycle.closesOn`**, never to the end of the calendar
month. It did the latter once and on 29 December rendered "2 days left"
directly above "Last date to nominate: 03 January 2027" -- two numbers for
one deadline, one of them invented. It parses the date field by field, never
`new Date('YYYY-MM-DD')`, which is UTC midnight and in IST the day before.

### Setup starts the next round

"Start a new round" opens the same dates dialog with the key left to be
typed (`BLANK.month === ''` is the flag). The key is `YYYY-MM`, it is never
shown to an employee, and it only has to be one no other round uses --
`POST cycles/` has always accepted any month, including future ones; there
was simply no button, so once a round was announced there was no way to
begin another. The row carrying `currentRound` is marked **Live now**.

The Name field is the one that matters and the dialog says so: it is what
every employee sees, and empty means the page names no period at all.

### Two steps, and the page has to make the seam visible

UPLIFT Stars is **two activities**, not one form (asked for 29-12-2026):
nominate colleagues, then decide whether to take a resolution. Separate
sends, separate winners, separate screens.

- `Stepper` in `ui.tsx` is the seam, in the hero above the values ribbon.
  Three rung states; **`waiting` is not pressable**, because the server
  genuinely refuses step 2 until the nominations are in and a button that
  leads to a refusal is worse than one plainly not ready yet.
- `ResolutionScreen.tsx` is step 2: waiting -> the yes/no question -> write
  it -> sent. It is a tab as well as a rung, so somebody can come back
  without re-reading the nomination deck to get there.
- `StepTwoDoor` in `NominateScreen.tsx` is the hand-off, shown only once
  step 1 is sent, and the thank-you modal leads to it with a button. The
  resolution **left the nomination form entirely** -- as a box at its foot
  it read as the last field of somebody else's question and hid the fact
  that it has its own award.
- `form.resolution` is a **block, not a string**: `eligible` / `answered` /
  `joined` / `text` / `locked`. `locked` is a submitted promise, never the
  bare existence of a row -- **a decline can be changed, a promise cannot**,
  and the screen says so.
- Results draws `StepHead` 1 and 2 and then `AwardBoard`. Step 1's winners
  are counted; step 2's is **recorded** by a super admin after the town
  hall, and the board says that rather than implying a calculation. Not
  decided yet prints "not decided yet", never an empty board -- which would
  read as nobody having taken part.
- **The award is public on an announced round; the promises are not.**
  Being named IS the announcement and the winner's own words are the
  reason, so `resolutionStep.awards` arrives for everybody while
  `resolutionStep.people` is empty off the grant.
- Setup's `AwardModal` offers **only people who took one** and joins
  `participation` for the id (the resolution rows carry a code, the endpoint
  needs an id). It says in as many words that it writes down a decision
  rather than making one.
- Taking part counts the two steps on **separate rows** of tiles, and the
  per-person popup spells out all three states -- "asked and said no" and
  "never asked" looked identical when only the text was rendered, and the
  second is the only one worth chasing.
- Motion is the shared vocabulary from `index.css` only (`animate-aurora`,
  `animate-glow`, `animate-sparkle`, `animate-pop`, `animate-rise`,
  `animate-grow-x`, `Confetti`). **Nothing in this feature defines a
  keyframe**, so `prefers-reduced-motion` in `index.css` keeps switching all
  of it off from one place.

### The value scene plays twice, and the second one is not a `Modal`

The gallery opens a value and it stays open. `ValueFlash` shows the **same**
`ValueScene` for three seconds when somebody ticks a value on a colleague's
card, then takes itself away (asked for on 30-12-2026 as "2-4 sec only with
timer"; `FLASH_SECONDS` is the one place that number lives).

Reusing `Modal` for it would have been wrong and the reasons are worth
keeping, because every one of them is invisible until somebody is picking
four values in a row:

- **The backdrop does not catch clicks.** `pointer-events-none` on the
  wrapper, `pointer-events-auto` on the card alone — so the next chip is
  still pressable with the scene on screen, and ticking another value swaps
  the scene and restarts the clock instead of queueing a second popup.
- **Focus is never moved.** `Modal` focuses its panel and hands focus back on
  close; four times in a row that takes the keyboard off the chips. Nothing
  in the flash is a decision, so there is nothing to focus.
- **It plays on picking only** — never on un-picking, and never on a pick the
  card refused for being over `maxValues`. Un-ticking is a correction, and
  reading a value's meaning out at somebody taking it back is the tool
  arguing with them.
- **The timer is drawn.** A popup that vanishes on its own with no warning
  reads as a glitch. The bar reuses `grow-x` **reversed** with an inline
  duration rather than defining a shrink keyframe, so the rule above still
  holds. With motion disabled the bar just sits full and the popup still
  goes: the dismissal is a `setTimeout`, never the animation ending — do not
  rewire it to an `animationend`.

### `PulseBand` -- standings on the page everybody opens

How the round is going, under the hero on the **My nominations** step only:
the company figure, how many sent today, the top five departments by share,
and the reader's own department in or out of that five (asked for on
30-12-2026 to get people filling it early).

- **It sits outside the Enter gate on purpose.** It is the reason to press
  Enter, so it has to be readable before pressing it.
- **Not on Results or Taking part.** Those answer the same question in far
  more detail; a band above them is two sets of figures about one thing.
- **Aggregates only, and the server is what guarantees that.** No names, no
  picks, no reasons, no resolutions, and no list of who has not sent. A
  department under `pulse.minDept` is marked `ranked: false` and carries a
  name and nothing else -- **never render a figure off one**, and do not add
  a "departments yet to start" list, which is the same leak by another route.
  The backend CLAUDE.md has the reasoning; the floor is enforced there.
- **No bottom five.** Ranking the leaders is an invitation; naming the
  stragglers is something done to people.
- One hue for every department row -- they are answers to the same question
  and a colour per department would imply the colour meant something -- and
  every bar prints its own number, per the chart rules above.
- The nudge line is ordered by what changes behaviour: being first from your
  own department beats the company count, which beats "yours is counted,
  nudge somebody". The first of those is only ever said where the server
  ranked the department, since "nobody from Costing yet" about a team of
  three is a statement about two named colleagues.

`ValueShares` under it is which values the company is mentioning. Three rules:

- **Bars, never a pie or a stacked bar.** Every card ticks up to `maxValues`,
  so the eight shares do not add up to 100 and are not parts of one whole --
  either shape would state something false about them. The caption says
  "share of the N nominations sent so far", because "42%" with no denominator
  reads as 42% of people.
- **All eight, ranked, never a top three.** Part of the point is the quiet
  end of the list: a value nobody mentions is the one worth noticing, and
  cropping to the leaders turns the board into a bandwagon. The line
  underneath -- pick what fits the colleague, not what is out in front --
  is there for the same reason and is not filler. A value somebody ticks
  because it is winning is a worse record than one they chose, and that
  record is this feature's entire output.
- **Empty means "not enough has been sent yet", not "no mentions".** The
  server withholds the whole list under `minVoices`; say so, as the panel
  does, rather than drawing eight zeroes.

The icon carries which value a row is -- the eight gradients are decorative
identity, as `Avatar` is -- while the **bar stays one hue with its number
printed beside it**, the rule the value bars on Results already follow. The
bar is scaled against the most-mentioned value rather than against 100, so
eight values that all score 20-60% stay readable; the printed figure is the
real one either way.

### The plan's four, and where each lives

Up to **eight** colleagues (`form.max`, mirrored not hard-coded), a **reason**
box on every card, a **resolution** panel below the deck, and the **Sales /
Head Office / Plant Stars** board on Results beside the value winners.

- The reason stays **optional** and says so; a locked card shows one only if
  there is one, rather than an empty box. The resolution was briefly a
  required field on this form and is now step 2 above -- what is optional is
  entering that step, and inside it a yes needs words.
- **The reasons appear in the confirm dialog** before the one-way door.
  Sending is once, so a typo in a sentence about a colleague is as
  unfixable as a wrong name, and the dialog that lists the names lists the
  words too. Step 2 has **its own** confirmation, because it is its own
  send.
- `ResolutionsPanel` on Results is the whole round's promises, grant-only
  like `by`. It exists because the field was typed, fetched and exported and
  **drawn by nothing** for a release: the only way to read the list the March
  gift is decided from was to download the workbook. Anything added to a
  payload here owes itself the same check -- stored is not shown.
- `StarsBoard` draws its three cards in **one hue**, not three. They are
  three answers to the same question and three colours would imply a
  ranking between the offices. Which group somebody is in is decided on the
  server from their employee code — nothing here works it out.

**Reasons and resolutions never reach an employee reading an announced
round**: they are absent from the payload, like `by`. `ResultRow.by` carries
the reason, so it is gone with it; `data.resolutions` is empty.

### The shape of it

Sidebar entry right under Sign-ins, shown to **everybody** (no `canOpen`);
App.tsx's `mayOpen` lets `'nominations'` through for the same reason. Three
screens behind one header, each its own file beside `NominationsPage.tsx`,
which is the shell and the tabs and nothing else:

- **My nominations** — open to everyone.
- **Results** and **Taking part** — shown only when the form's own answer says
  `canSeeResults`. That flag is the server's; nothing here infers it from a
  level, a department or a job title, and the server checks the grant again on
  every call.

The rules (2 to 8 colleagues, 1 to 4 values each, nobody twice, never
yourself) arrive on the form answer and are mirrored here **only so the button
can say what is missing** — `api.ts` hard-codes none of them.

### It is a deck of cards, not a table

It shipped as a table: one row per colleague, the eight values as tick
columns. That is the right shape for entering data about strangers and the
wrong one for this — what is being filled in is a short list of *colleagues*,
so each is now a card big enough to recognise, with the values as chips you
press. The save bar is `sticky bottom-3`, because with six cards the button
sat below the fold at exactly the moment somebody had finished.

### Avatars are initials, and that is not a shortcut

**There are no employee photographs anywhere in this system.** HRMS sends no
photo field and the portal's only photos sit on `accounts.TreeProfile`, keyed
by an org-chart slug that cannot be joined back to an employee code. `Avatar`
in `ui.tsx` therefore draws initials on a gradient derived from the person's
**employee code** — so the same colleague is the same colour on every screen
and in every month — and nothing pretends to be a face. If HRMS ever gains a
photo URL, that component is the single place that has to learn about it.

Those eight gradients are **decorative identity, not a data encoding**: no
figure is read off one, so the chart-palette rules elsewhere in this file
deliberately do not apply to them. The charts on these screens (the value bars,
the participation bars) are single-hue and print their own number beside them.

### Motion comes from the shared vocabulary

`animate-pop`, `animate-rise`, `.stagger`, `.hover-lift`, `.sheen`,
`animate-grow-x` and `animate-confetti` are all already in `index.css`, and
`prefers-reduced-motion` switches every one of them off there. Nothing in this
feature defines a keyframe of its own, and `Counter` checks the same media
query itself before animating a figure.

`Confetti` is pointer-events-none and unmounts itself after 1.6s, so it can
never sit over the page swallowing clicks.

### Taking part says what it cannot ask of anybody

The participation screen's amber panel is the product, not small print: the
~50 colleagues HRMS has no email address for **cannot sign in**, so they are
outside the share and outside the "yet to nominate" list. Chasing them would
name people nobody can reach. Keep that panel — the fix is an address in HRMS,
and the panel is how anyone learns that.

### Four tabs, and the server answers for each separately

`TABS` in `NominationsPage.tsx` carries a `shown(form)` predicate per tab and
**never infers one answer from another**:

- **My nominations** — everybody.
- **Results** — `canSeeResults` (the grant) **or** `resultsPublic` (the month
  has been announced to everyone). Those are two different reasons and the
  payload differs: an announced month arrives with no `by` on any row, so
  `ResultRow.by` is optional and the drawer says so rather than rendering an
  empty list.
- **Taking part** — `canSeeResults` only.
- **Setup** — `canManage`, which is the superadmin.

All four are redrawn from `/me/` and none is a security boundary — the server
checks again on every call.

### The window, on the form

`form.cycle` carries `isOpen`, `closesOn` and `whyShut`. When the month is
shut the form renders read-only — no picker, no chips, no remove button — and
says the nominations already sent still count. `whyShut` is the server's own
sentence; the page does not compose its own, because the two would drift and
the server is the one that refuses.

**The closing date is shown while the month is open, not only after it
shuts.** A deadline nobody saw until it passed is not a deadline.

### Announcing is the consequential button in Setup

It asks first, and the dialog says exactly what becomes visible — the winner
of each value and the counts — and what does not: **who nominated whom stays
private**. That sentence is the product. It can be taken back, and the screen
says so, because the usual reason to announce is a mistake about the month.

### Sent once — the form is read-only afterwards

`form.locked` is true once this employee has sent their set, and the form
renders read-only on it: no picker, no chips, no remove. **It is a one-way
door, so there is a confirmation in front of it** listing every name and
value about to be sent. A lock with no confirmation is a trap rather than a
rule, and there is no unlock anywhere in the tool.

`locked` (this person has sent) and `cycle.isOpen` (the month's window) are
different facts and both make the form read-only. `locked` wins the message,
because it is the one about them.

Nothing on the page says "you can change this until…" any more. It could not,
and saying so was the version of this that existed first.

### Taking part is the admin view of the submissions

One payload, filtered in the browser: a search box, a Submitted / Not yet /
Everyone toggle, and a department dropdown whose options come **from the rows
actually present**, never from a master list. The toolbar always prints
"n of m shown" and the Clear button appears only once something is narrowed —
narrowing to nothing and not knowing why is how people decide a screen is
broken.

A submitted row opens a popup with what that person actually sent. Pressing a
department in the rollup underneath sets the filter above rather than being a
second, separate way to narrow the same list.

### The picker is alphabetical, not department-wise

It browsed departments once. People think of a colleague by their name, and
the HRMS department column is blank on enough records that browsing it hid
people. It is now the whole directory from `people/?all=1` — one fetch,
filtered in the browser so typing is instant — with an A–Z rail that offers
**only letters somebody actually has**, and names grouped under their initial.

The department still prints under a name as a disambiguator, because two
people here do answer to the same name. Nothing is organised by it.

### The results screen is two screens

`data.withBy` decides which, and it is **the server's answer, not a toggle**:
true only where the `by` lists were sent, which is exactly the results grant.

- **Everybody** gets `Champion` (most nominated, big, ties shown as ties) and
  `WinnersBoard` (the eight value winners). That is the whole page for them.
- **The grant** gets those first, then a labelled "The detail" section: the
  count tiles, the values-ticked bars, the full leaderboard and the Excel.

It was one screen for both, and an employee opening an announced month was
handed three stat tiles, a bar chart and a leaderboard of everybody — a
dataset with the answer somewhere inside it. Someone reading to find out who
won and someone reading to run the activity want different pages.

### Undoing a send

The eraser beside a submitted row on **Taking part** clears one person
(`canManage` only) and the confirm names **both steps** — their nominations
and their resolution — because that is what the server now deletes. **Reset**
on a Setup row deletes the whole round, both steps, and needs `RESET` typed
in. The server checks the typed word and the announcement again, so neither
guard lives only here.

**The Reset button enables on `nominations || resolutions || awards`**, never
the nomination count alone. Gating on that count meant a round whose
nominations had already gone could not be cleared of the rest — the button
read "nothing to delete" over two full tables, which is half of the
29-12-2026 "the resolution is not getting reset" report. `CycleRow` carries
all three counts for exactly this.

## S.T.A.R.S Award (`src/features/letters/StarsCertificatePage.tsx`)

The monthly "Strive to Achieve Record Sales" certificate, as a seventh card on
the Letters Generator hub. Same three-tab shape as Warning Letters (one
winner, from Excel, history) against `/api/pms/stars-certificate/`.

**Channel is two buttons with nothing pre-selected, not a dropdown.** It
decides which National Sales Head's signature is printed on a colleague's
certificate, and the server refuses a row it cannot read rather than guessing
— so the field must not start on an answer. A select with a default makes the
commonest mistake, leaving it alone, invisible.

**Preview opens the real certificate and saves nothing** — no row, no mail.
Sending is a congratulatory mail to a named colleague, so reading the page
first is the only check there is, and it must not cost an entry in the
history.

- **The submit button is never dead without saying why.** `missing` is the
  list of what is still needed, printed above the button and repeated in the
  error. A disabled button with no explanation is the hardest kind of form to
  get past.
- **A rejected upload names the rows**, never a count: `d.rows` from the
  channel refusal is rendered as a list, because those are the exact lines
  somebody has to go and fix.
- The month defaults to the month just gone — the figures are not in until it
  has closed — built from local getters, **never `toISOString()`**, which in
  IST returns the month before on the 1st up to 05:30.
- `CHANNELS` is mirrored here only so the picker can be drawn. The server
  normalises whatever arrives (`GT`, `Alt`, `Modern Trade`, …) and is the
  authority.
- Nothing here draws the certificate: it is a PDF from the server, built on
  the approved artwork. See the backend CLAUDE.md before changing the fields.

**Warning Letters gained a type that is not a warning.** `sales_advisory` —
the Sales Performance Advisory & Expectations Letter — is in the same picker
because the flow around it is identical, but its letter and its email are
People & Culture's own wording and are written on the server.

- **Section 2 of the form swaps wholesale for it.** Picking the advisory hides
  the incident, previous-reference, corrective-action and response-deadline
  boxes — it has no incident — and shows the zone, the two periods and the
  four "what they actually did" figures instead. Showing both sets at once is
  what made the form read as a questionnaire about a letter nobody was
  writing.
- **A blank actual prints nothing, never a zero**, and the form says so. The
  server is the authority on that; this is the visible half.
- **Two template buttons, Warning and Sales Advisory**, hitting
  `template/` and `template/?type=sales_advisory`. Each sheet carries only the
  columns that letter uses. Function, Grade, Cadre and Date of Joining are
  gone from both — nothing ever printed them.
- The zone is in the mail subject
  (`… Letter -SL00123 (North)`), so it is not cosmetic.

## Company Mailer (`src/features/mailer/`)

One personally addressed mail to every employee, with the video attached.
Granted separately (`AppKey.COMPANY_MAILER`, view id `company-mailer`).

**Nothing on this page works out who gets the mail.** Every count, every
warning and the preview arrive from `GET /api/broadcast/`, which is the same
code the send reads - so the number above the button is the number that will
go. There is no recipient list, no size limit and no notion of which
addresses are company ones anywhere in this folder.

- **One column in the order the job is done** - the video, the people, read
  it first, send it. Tabs were the obvious alternative and are wrong: this is
  done once, under time pressure, and every step has to be visible at the
  moment somebody decides to press the button.
- **The test send is the loudest control on the page.** Sending is once per
  person and cannot be undone, so reading the real letter in your own inbox
  is the only safety there is. It writes no log row, so it can be repeated.
- **Send asks for the word typed out; Schedule does not.** They are guarded
  differently on purpose - a schedule can be cleared right up to the moment,
  a send cannot be recalled.
- **The page polls only while `status === 'sending'`.** The run is on a
  thread on the server, so the page is the only thing that knows to ask
  again; when it is not running, it does not poll.
- Dates go through `toLocalInput`, built field by field. **Never
  `toISOString()`** - it converts to UTC, and in IST that returns the day
  before for anything up to 05:30, which is exactly the window a New Year
  mail is scheduled in.
- The preview renders in a `sandbox=""` iframe. It is our own HTML, but it is
  mail markup going into the page it is being composed on, and a sandbox
  costs nothing.
- Uploads go through `apiFetch` with a `FormData` body, which is why that
  helper leaves `Content-Type` alone - setting it by hand drops the multipart
  boundary and the server sees no file.

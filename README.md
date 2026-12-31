# Olama Attendance 0.6.1

## Daily review and rollout

- The default review start is 2027-01-01. Existing explicitly published dates and drafts take precedence. Check the official start under Registration before allowing absence reviews. Publishing a new configuration preserves this value unless explicitly edited.
- Today and Inbox group anomalies at 80% missing across at least 10 required employees. Day decisions require view and leave permissions, apply to scoped staff except the operator, and never edit prepared or locked months. A closure skips recorded attendance and approved operational requests. It restores full and partial leave until cancelled. An outage preserves the schedule for correction. A reviewer may credit selected incomplete days without creating events. Credits expire with the outage. A later cancellation restores the underlying rules.
- Employee statements accept dated objections during open or reopened periods. Resolving an objection does not itself correct attendance. Corrections, leave and absence decisions keep their own review steps.
- Bulk approval sends a separate transaction for each eligible request. A failed location check is evidence for human review only. No salary records, pay calculation or payslip features are included.
- Local verification uses PHP CLI scripts under tests, Node test runner, and an isolated WordPress database named oatest for integration.php. Never point the integration suite at a working school database.
- Before rollout back up the database and existing plugin. Verify group schedules, leave policy assignments and effective dates in a staging copy. For rollback pause recording, retain a copy of all new rows, revert the plugin through the existing deployment workflow and reconcile post-upgrade activity before resuming. Older versions do not understand all new records. Do not overwrite newer attendance with a pre-upgrade backup.


The monitoring dashboard filters scoped staff by date, name, employee number and status. Attendance percentage uses the first due shift, excluding full-day leave. Missing entry covers any due shift. The attention filter counts each employee once for missing entries, overdue exits, assignment conflicts or pending requests. Printing and CSV export include all matching employees across pages.

This is a pilot build. Recording defaults to off. It has no payroll, hardware, background location tracking or external message delivery.

## Before activation

Back up the database and plugin directory. Use HTTPS on a staging copy with PHP 8.2+, WordPress and InnoDB. Activate Olama Core, Users, School and Employees first. Transportation is optional for published trip assignments. Verify that active staff mappings are complete and unique. The current Employees integration supports up to 1,000 active staff. No existing Olama role is changed.

Upload the ZIP, or activate the existing plugin directory. Activation installs the site-prefixed olama_staff_attendance_events event table. The schema version is checked at init. Deactivation retains data. For rollback disable recording, take a fresh backup, deactivate and restore the previous code. Restore the database only as a coordinated site recovery.

Use /dawami/ on the site origin with WordPress front-controller routing or place [olama_staff_attendance] on one private uncached page. If /attendance/ already hosts student attendance, use a separate staff page. Olama School owns [olama_attendance] and the olama_attendance table. Version 0.1.1 leaves that table untouched. After upgrading from 0.1.0, compare the student schema against a pre-install backup before considering repairs. Any legacy staff data requires separate review and is not automatically imported. Exclude /dawami/, any shortcode page, wp-admin, /wp-json/olama-attendance/v1/* and equivalent rest_route query URLs from Cloudflare, Nginx, page caches and service workers. Disable request-body logging for these endpoints. Preserve HTTPS detection and WordPress cookies through the trusted proxy.

## Employee dashboard

Linked active employees with olama_attendance_self get a دوامي shortcut in Daily Tasks or above Quick Actions when the teacher task list is absent. The employee link opens /dawami/ and leaves student attendance unchanged.

## Setup

Open إدارة الدوام as an administrator. The school location is fixed in the server-side CAMPUS constant. Review the radius and GPS error limits. Use الجداول والعطل to select dates, weekdays, employees, and one or more time periods. A higher priority holiday overrides regular work. Select an active academic year range or edit the suggested dates. Times use Asia/Amman.

Use حفظ مسودة to save private changes before switching screens. Drafts do not change active recording. Review the selected mode and schedules before publishing. A new publication supersedes older drafts. Previously published workdays keep the policy in effect at the end of that day. The first version supplies a baseline for earlier dates. Current-day publication changes current-day calculations.

Select participants in التجربة المحدودة and set pilot mode only after authorization. Assign monitoring scopes under صلاحيات المتابعة and calendar-year opening days under أرصدة الإجازات. Use the monitor to preview an employee's day with a simulated approved browser. The preview cannot record attendance.

- Use the Olama role manager for olama_attendance_self, view, manage_browsers, review, correct, leave, overtime, transport, export, audit and period controls. All keys carry the olama_attendance_ prefix. Administrators have global scope. Other managers need an active employee identity. Setup requires configure, manage_sites and manage_schedules together. Give period operators view as well. Accounting needs final_reports without view.
- `"balances":{"001":{"سنوية":14,"طارئة":2}}` sets opening day units for each calendar year. Requests reserve units immediately. Decisions and cancellations affect availability. Do not remove a category with recorded activity. Multiple days create individual requests.
- Each plan contains from, to, days (Sunday 0), staff, priority and shifts. Example split day `"shifts":[["06:00","08:00","school"],["13:00","16:00","school"]]`. Use a higher priority dated plan with empty shifts for a holiday or different hours for Ramadan. Define plans for teachers, administration, registration, cleaning, drivers, security and part-time groups using their actual employee IDs. Confirm scope manually.
- Choose the start date and employee in the monitor, then select a published trip, enter the personal endpoint, reason, tolerance, end date and weekdays. Use استبدال اليوم on the dispatch board for a one-day substitute. This does not update Transportation. Verify the morning and afternoon separately.
- Review browser codes in person. Approval replaces any existing approval. Revoke a lost browser immediately. Separate the operator from the subject. For a supervised fallback, submit a correction with the observed time and have an independent authorized reviewer decide it.
- Use the monitor date and search field, open the employee month, and resolve pending or missing records. Prepare a completed employee month, obtain independent approval, then close. Reopen with a reason before editing. CSV covers the scoped date or approved monthly totals. The 08:00 preview is manual. Use التقرير الصباحي to opt in active staff reviewers to a private 08:00 Asia/Amman report. Section 7 lists active administrators and reviewers with attendance view access and an active employee in their section 5 scope. Refresh permissions after role changes. Resolve named warnings or explicitly remove stale recipients before publishing. Keep the recipient list empty to disable it. WP-Cron must run regularly. A delayed run evaluates the current day at the cutoff. The report appears under the corresponding monitor date. Access is rechecked on read. No external messages are sent.

## Leave and permissions

Configure each employee under أرصدة الإجازات. Add a named category and open its panel. Examples include annual, sick, emergency, unpaid, maternity, paternity, bereavement, marriage, official duty and compensatory leave. No legal entitlements are inferred. Opening days repeat each calendar year. Monthly accrual posts on each eligible first of the month, never prospectively. Values use integer or half-day units. Carry is a manual approved amount for one specified year, consumed first and expired after its configured month. The eligibility start date can be set to the end of probation. Official duty does not consume annual leave. Paid classification does not run payroll.

Each requested working date is an independent immutable entry under one batch. Calendar counting includes days off. A half day applies to one single-shift date. The midpoint shifts the remaining attendance obligation. Reservation, final approval, rejection, withdrawal and reversal are derived from the request and its ordered decisions. Review one date or all matching dates in a batch. Closed dates block changes. The ledger shows balance components and dated movements. Adjustments require an independent leave manager and a reason. Link a compensatory adjustment to an approved overtime request ID with both leave and overtime rights. Confirm the academy’s conversion manually. A linked source cannot be reused.

Optional recommendations require a scoped reviewer followed by another scoped leave manager or a designated temporary reviewer within their scope and delegation deadline. The queue highlights overdue items in-app. Supporting documents must be JPEG or PNG images up to 2 MiB. The site-prefixed olama_staff_attendance_events_evidence table stores private images in the database, outside public uploads. Reads require owner or scoped leave access and are recorded. Expired images are inaccessible immediately and removed by daily WP-Cron. Restrict backup access and set appropriate backup retention. Data is not separately encrypted by the plugin.

Set permission limits under سياسات الدوام. Personal, medical, official and external permissions use exit and return taps. Start a late-arrival authorization at the scheduled start or end an early-departure authorization at the scheduled end. Approved coverage is counted once. Review the daily detail for actual, authorized, credited and excess time.

## Dispatch

Use the attendance monitor to schedule published rounds or explicitly choose a manual assignment. Manual references are stable local identifiers. A connector failure never changes the source of an existing assignment. A pattern materializes dated occurrences over a maximum of 366 days. Nonworking dates are skipped for recurring patterns. Conflicts abort the transaction. Later changes to a calendar do not generate new occurrences automatically. Cancel remaining occurrences and create a new pattern when changing the base schedule.

Approved leave flags affected assignments for dispatch. Transfer or cancel each affected round before closing. A replacement preserves past events, other dates and the other direction. The daily board marks missing taps after the personal window and the monthly register lists dated results. Supervisors may record actual school arrival and departure with reasons. Actual segment durations remain unknown until both outer punches and applicable internal milestones exist. No home coordinates or student lists are collected.

## REST

Authenticated same-origin requests use X-WP-Nonce for wp_rest. GET state accepts day and month=1, monitor accepts day, employee and cutoff, settings reads the configuration and private draft, trips lists published trips. POST JSON operations include enroll {}, browser {employee,ref,status,code,reason}, begin {day,key}, verify {token,reading}, request {type,day,reason,...}, decide {employee,ref,status,reason}, draft {settings,version,revision}, publish {settings,version,revision,reason}, trip {employee,day,year,trip,direction,clock,reason}, period {employee,day,stage,reason} and export {day,employee}. A campus reading contains lat, lng, accuracy and millisecond timestamp. Omit it for escorts. Use the current action key and the returned opaque attempt token. Errors include 400 validation, 403 access, 409 conflict, 429 throttling and 503 dependency failures.

Additional GET routes include ledger (employee and day) and rounds (day). Additional authenticated POST routes include adjust (category, amount, optional overtime ID), evidence (employee and request ref) and milestone (direction, assignment version, clock and reason). Leave requests accept part, until, category and optional base64 image document. A decision can target range=all. Transport accepts until, weekdays, window, explicit source and operation create, replace, cancel or cancelSeries. Changes require the current dated version.

## Pilot controls and gaps

Test the school gates, classrooms, courtyard and outside boundary using Android Chrome and iPhone Safari, mobile data, weak GPS, permission denial, offline recovery, replacement, account switching and supervised corrections. Test dashboard navigation and role enforcement with real integration versions before rollout. Verify exports and backups. Confirm legal policy, HR rules, access, retention and deletion arrangements before collecting staff data. Coordinates are evaluated transiently. Browser digests, reasons, attempts and decisions remain in the table until administratively purged. Only supporting images have automatic retention.

Current limits include calendar-year accounting, one permission per day, one or two decision levels, and one work period for an escort assignment. Alerts use the plugin inbox and monitor. External messaging, automatic payroll, dedicated PWA integration and a full audit viewer are outside this build. Writes serialize on one database lock. Benchmark a full academic year and realistic morning traffic before expansion.

## Phone compatibility

The ES5 entry point phone.js detects browser capabilities before loading portal.js. Basic mode is also available at /dawami/?oa_mode=lite. It supports browser registration, scheduled and actual times, school and escort punches, and correction requests linked to failed verification. Use the full interface for management, history and other requests. Both modes require authenticated HTTPS and the same approval cookie. GET state?lite=1 returns server-formatted Amman times without the monthly records.

GET readiness?probe=1 sets a temporary HttpOnly cookie for up to one minute. GET readiness?confirm=1 checks it and clears it. A successful round trip does not guarantee future cookie retention. Testing location is optional, runs locally and does not verify campus presence. Verification results include the client-reported interface in the audit view. That field has no authorization effect.

Run node --test tests/phone.test.js. Check phone.js with an ES5 parser before release. Test basic and full registration in the same browser, blocked cookies, location denial, interrupted verification and reloading after approval. Only reads and same-token verification retry automatically on transient network failure.

## Technical issues and review

The monitor requires its existing permissions, employee scope and audit capability for issue details. The log is derived from browser, diagnostic, attempt and result records. It excludes raw user agents, location coordinates, cookies, approval codes, nonces and attempt tokens. Device family and interface are client-reported, not proof of identity. A failed approval is rolled back before a separate best-effort diagnostic write. Client reports require the authenticated employee account. Repeated identical reports may be collapsed, and separate diagnostics are capped at 100 per employee per day. Diagnostic records follow the attendance event retention policy.

The earliest accepted server attempt is grouped by employee, attendance day, shift and movement. It remains review evidence only. The timeline distinguishes the attempt start from the time verification finished. A later successful result resolves failures for the same movement. Code failures resolve on approval of the matching request. An attempt without a result is marked unfinished only after 60 seconds. Missing results do not establish why the attempt stopped.

The tab can retain up to six recent connection reports per account in session storage for retry on reconnect or a later state read. Queued reports contain only day, movement key and client timestamp. They cannot create a punch. Events before the app loads or after the session is lost may be unavailable.

Local regression commands include php tests/diagnostics.php, php tests/diagnostic-route.php and node --test tests/phone.test.js.

## 0.3.6 employee punches

Full and basic modes show the current action, scheduled shift, recorded times and server-calculated shift duration. The countdown only requests fresh state when the window opens. The server decides which actions are available. Location retries stay within the same attempt. Cancelling during acquisition closes the attempt without an attendance event. Cancelled attempts are excluded from success and failure counts.

An outside reading can show a rounded estimate of distance beyond the perimeter in 10 m increments, capped at 500 m. This estimate has no effect on verification. An embedded browser hint is advisory. The diagnostic field records only a browser category. Browser storage may expire earlier than the configured approval, including Chrome's [cookie lifetime limit](https://developer.chrome.com/blog/cookie-max-age-expires).

## 0.3.5 location diagnostics and daily measures

Full and basic modes use up to three high-accuracy GPS acquisition rounds within a single punch, with a combined budget of 24 seconds or less when the original attempt is nearing expiry. A denied permission stops acquisition. The readiness test uses the same acquisition logic without sending the result. The server checks the original timestamp using the bounded clock comparison below, along with the configured accuracy and full accuracy circle. Automatic retries do not start another punch.

The server records the plugin release, calculated reading age, measured accuracy and configured limit. The client can report acquisition duration, round count and retry causes, approximate clock difference (device minus server), round-trip time and a coarse OS major version. Client diagnostic fields do not authorize attendance. Raw coordinates, raw GPS timestamps and user-agent strings are excluded from the technical log. Older events have unknown versions and measurements where absent.

In the scoped audit view, the first-attempt rate counts employees whose first server attempt in the selected day and release succeeded. Pending first attempts are excluded from the denominator. Averages per successful shift movement run from the first recorded attempt to verification. OS rates use completed or expired GPS attempts, excluding escorts and pending attempts. Hourly failures cover all punch attempts, grouped by the start hour in Amman. A later recovery does not erase the failed attempt from these totals. Release grouping uses the verifying server version when available, otherwise the attempt version. A version filter narrows cases and totals while keeping each selected employee’s timeline intact.

### Device clock tolerance

The published clockTolerance setting accepts integer seconds 30, 60 or 120. New and previously saved policies without this field default to 120. The effective workday policy controls both full and basic modes. The readiness screen displays the estimated difference against the current policy.

The phone sends its clock at begin and reports the receipt and verification times in milliseconds. The server anchors the initial sample to the attempt. A consistent round trip up to four seconds establishes a device-minus-server offset interval. Its midpoint must be within tolerance. The full possible age interval must fit the original window of 30 seconds old to 5 seconds ahead. Unstable or missing observations cannot extend the original raw freshness window. Device time is self-reported and cannot independently prove freshness. No client-provided tolerance or diagnostic offset can change the policy.

The technical report displays the configured tolerance, applied offset and calculated age when available. The original GPS timestamp is never rewritten. Attendance uses the server attempt stamp and expires after 60 seconds as before.

## Employee working calendar in 0.4.0

The calendar is optional. Existing direct plans remain valid. Use Settings → تقويم الموظفين to define reusable weekly templates, groups, dated assignments, holidays and service windows. Preview any month before publishing. Group membership is manual. calendar-assignments.php resolves dated group and employee templates, employee holidays and exceptional work on rest days. Individual templates override group defaults during their validity. Individual duties override group duties. Appointment dates are suggestions. Service windows include both endpoints, support rehire and are unrestricted when absent. No employee or Oracle record is updated.

- work-calendar.php validates calendar inputs, expands assignments into the existing plan format, indexes published versions and resolves the effective day. Every template covers seven days. An empty weekday is rest. A holiday is a separate dated rule with no shifts. Direct schedules and group assignments share priority ordering. Equal-priority overlaps are rejected.
- day.php consumes the resolved shifts through the existing attendance calculation. attendance-status.php derives the daily classification and flags. Missing punches require review. No automatic absence or payroll deduction is generated.
- calendar-editor.js and calendar-editor.css contain the settings editor. The POST calendarPreview endpoint requires the three configuration permissions and current publication and draft revisions. It previews a draft calendar, excluding leave and transport adjustments. Its employee list is the active linked directory.
- reports.php preflights monthly preparation. For dates under published calendar assignments, a reviewer must confirm the exact list of uncovered dates with a reason before preparation. Existing attendance exceptions still block preparation. Historical snapshots retain their previous shape.
- Run php tests/calendar.php and php tests/diagnostic-route.php to check scheduling, classification, coverage and route behavior. Keep runtime modules at the plugin root for the existing deployment workflow.

## Leave and departure policies in 0.5.0

Settings → الإجازات والمغادرات holds the leave year, leave types, departure types, group policies, employee exceptions and a draft balance preview. No database change is required. Configurations without a leave section keep the 0.4.0 behaviour.

- leave-policy.php resolves rules in three layers per leave type: employee exception (balances and leaveRules), policy linked to the employee or group, then the type definition. A direct employee link wins over the group link. An employee in groups with different policies must have a direct link.
- The leave year is calendar or academic. Academic starts come from Olama Core and run to the day before the next start. A missing later year is projected by one year. Changing a start date in Olama School moves the boundary for open balances.
- A flexible policy grants a balance. A fixed policy grants the annual entitlement as seasonal holidays, so its annual balance must be zero. Seasonal holidays count ordinary working days only. Official holidays inside a season and rest days are not charged. Days without a schedule are reported separately.
- Each entitlement is limited or open. Beyond a limited balance the request is refused, or accepted with the excess stored on the request as deducted units (over).
- Holidays accept kind (official or season) and groups. An empty group list covers all staff. Holidays saved earlier stay official for all staff.
- Departure limits resolve from the employee, the policy, then the general limits. The default is one departure per day. Additional departures in one shift use exit2/return2 and later numbers.
- Conversion compares the total time or number of convertible departures in a day. Actual taps decide when both exist, otherwise the authorized time applies. The rule is stored on the request, so later policies do not rewrite it. A converted day charges a leave unit and its time away is not a deficit.
- Leave and permission requests accept preview:true and store nothing. POST leavePreview reads a draft. POST leaveReport returns monthly quantities, using approved snapshots where available. No money is calculated and no payroll system is updated.
- Run php tests/leave-policy.php. Partial-year proration and automatic carry-over are not calculated. Use an employee exception or an adjustment.

## Decisions and former staff in 0.5.1

- Past working days with no punch, request or correction are proposed as absences once recording is on. GET exceptions lists a month and POST verdict stores the decision. Undecided days never change pay. Later punches, corrections or approved leave replace an absence.
- Authorized departure time converts as approved. Extra time without approval proposes a conversion and needs a decision, which applies only while the recorded facts stay the same. A month cannot be prepared with an open proposal.
- A policy can raise the annual entitlement after a number of service years. It applies to the whole leave year from the anniversary. Service starts at the latest recorded service period, else the appointment date in Olama Core.
- Reports, decisions and month closing include people with activity in the month who are no longer active. Without a recorded end of service, their obligation ends at their last punch. Published settings may keep naming them.

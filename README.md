# Olama Attendance 0.2.0

This is a pilot build. Recording defaults to off. It has no payroll, hardware, background location tracking or external message delivery.

## Before activation

Back up the database and plugin directory. Use HTTPS on a staging copy with PHP 8.2+, WordPress and InnoDB. Activate Olama Core, Users, School and Employees first. Transportation is optional for published trip assignments. Verify that active staff mappings are complete and unique. The current Employees integration supports up to 1,000 active staff. No existing Olama role is changed.

Upload the ZIP, or activate the existing plugin directory. Activation installs the site-prefixed olama_staff_attendance_events event table. The schema version is checked at init. Deactivation retains data. For rollback disable recording, take a fresh backup, deactivate and restore the previous code. Restore the database only as a coordinated site recovery.

Use /dawami/ on the site origin with WordPress front-controller routing or place [olama_staff_attendance] on one private uncached page. If /attendance/ already hosts student attendance, use a separate staff page. Olama School owns [olama_attendance] and the olama_attendance table. Version 0.1.1 leaves that table untouched. After upgrading from 0.1.0, compare the student schema against a pre-install backup before considering repairs. Any legacy staff data requires separate review and is not automatically imported. Exclude /dawami/, any shortcode page, wp-admin, /wp-json/olama-attendance/v1/* and equivalent rest_route query URLs from Cloudflare, Nginx, page caches and service workers. Disable request-body logging for these endpoints. Preserve HTTPS detection and WordPress cookies through the trusted proxy.

## Setup

Open إدارة الدوام as an administrator. The school location is fixed in the server-side CAMPUS constant. Review the radius and GPS error limits. Use الجداول والعطل to select dates, weekdays, employees, and one or more time periods. A higher priority holiday overrides regular work. Select an active academic year range or edit the suggested dates. Times use Asia/Amman.

Use حفظ مسودة to save private changes before switching screens. Drafts do not change active recording. Review the selected mode and schedules before publishing. A new publication supersedes older drafts. Previously published workdays keep the policy in effect at the end of that day. The first version supplies a baseline for earlier dates. Current-day publication changes current-day calculations.

Select participants in التجربة المحدودة and set pilot mode only after authorization. Assign monitoring scopes under صلاحيات المتابعة and calendar-year opening days under أرصدة الإجازات. Use the monitor to preview an employee's day with a simulated approved browser. The preview cannot record attendance.

- Use the Olama role manager for olama_attendance_self, view, manage_browsers, review, correct, leave, overtime, transport, export, audit and period controls. All keys carry the olama_attendance_ prefix. Administrators have global scope. Other managers need an active employee identity. Setup requires configure, manage_sites and manage_schedules together. Give period operators view as well. Accounting needs final_reports without view.
- `"balances":{"001":{"سنوية":14,"طارئة":2}}` sets opening day units for each calendar year. Requests reserve units immediately. Decisions and cancellations affect availability. Do not remove a category with recorded activity. Multiple days create individual requests.
- Each plan contains from, to, days (Sunday 0), staff, priority and shifts. Example split day `"shifts":[["06:00","08:00","school"],["13:00","16:00","school"]]`. Use a higher priority dated plan with empty shifts for a holiday or different hours for Ramadan. Define plans for teachers, administration, registration, cleaning, drivers, security and part-time groups using their actual employee IDs. Confirm scope manually.
- For one dated escort boundary choose the employee in the monitor, then select the published trip and enter the time and reason. Repeat with the replacement for the same date, trip and direction before that endpoint is recorded. This does not update Transportation. Verify the morning and afternoon separately.
- Review browser codes in person. Approval replaces any existing approval. Revoke a lost browser immediately. Separate the operator from the subject. For a supervised fallback, submit a correction with the observed time and have an independent authorized reviewer decide it.
- Use the monitor date and search field, open the employee month, and resolve pending or missing records. Prepare a completed employee month, obtain independent approval, then close. Reopen with a reason before editing. CSV covers the scoped date or approved monthly totals. The 08:00 preview is manual. Use التقرير الصباحي to opt in active staff reviewers to a private 08:00 Asia/Amman report. Keep the recipient list empty to disable it. WP-Cron must run regularly. A delayed run evaluates the current day at the cutoff. The report appears under the corresponding monitor date. Access is rechecked on read. No external messages are sent.

## REST

Authenticated same-origin requests use X-WP-Nonce for wp_rest. GET state accepts day and month=1, monitor accepts day, employee and cutoff, settings reads the configuration and private draft, trips lists published trips. POST JSON operations include enroll {}, browser {employee,ref,status,code,reason}, begin {day,key}, verify {token,reading}, request {type,day,reason,...}, decide {employee,ref,status,reason}, draft {settings,version,revision}, publish {settings,version,revision,reason}, trip {employee,day,year,trip,direction,clock,reason}, period {employee,day,stage,reason} and export {day,employee}. A campus reading contains lat, lng, accuracy and millisecond timestamp. Omit it for escorts. Use the current action key and the returned opaque attempt token. Errors include 400 validation, 403 access, 409 conflict, 429 throttling and 503 dependency failures.

## Pilot controls and gaps

Test the school gates, classrooms, courtyard and outside boundary using Android Chrome and iPhone Safari, mobile data, weak GPS, permission denial, offline recovery, replacement, account switching and supervised corrections. Test dashboard navigation and role enforcement with real integration versions before rollout. Verify exports and backups. Confirm legal policy, HR rules, access, retention and deletion arrangements before collecting staff data. Coordinates are evaluated transiently. Browser digests, reasons, attempts and decisions remain in the table until administratively purged. No automatic retention job is installed.

This release has simple employee scopes, single-step decisions, one daily permission, manually assigned dated escort endpoints and fixed annual opening balances. It lacks delegated approval chains, accrual and restricted attachments, external alerts, recurring trip rules, dedicated PWA integration, a complete report library and a full audit viewer. Writes serialize on one database lock. Benchmark with a realistic roster before expanding a pilot.
"# olama-attendance" 

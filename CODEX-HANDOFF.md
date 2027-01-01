# دوامي | تسليم مشروع Olama Attendance 0.6.1

## ابدأ هنا في المحادثة الجديدة

اقرأ هذا الملف وملفي README.md وGUIDE-AR.md وتعليمات AGENTS.md السارية. اعمل من مجلد إضافة olama-attendance الحالي. افحص git status -sb وgit log -3 --oneline وgit diff قبل التعديل. حافظ على العمل المحلي ولو لم يكن مثبتاً في Git. لا تسترجع نسخة ZIP فوق المشروع. الطلب الحالي هو التوثيق فقط. انتظر طلب المالك التالي قبل التنفيذ أو الرفع.

**حالة التسليم المحلية** عند كتابة الملف، الفرع main ومرجع origin/main المخزّن محلياً يشيران إلى ee16ce6. لم يتم فحص GitHub مباشرة أو تحديد النسخة العاملة على الموقع. أعد التحقق عند استئناف العمل.

| المرجع | المحتوى |
|---|---|
| 029cc1c | أساس 0.6.0، إعادة ترتيب الواجهة ولوحات المتابعة ومراجعة الدوام وسياسات الإجازات |
| a3d93cd | عنوانه test، يضم إصلاحات 0.6.1 واختبارات المراجعة وتحديث الإصدار |
| ee16ce6 | عنوانه test، يضم إعادة ترتيب التقويم وفحص التغطية واختبار المتصفح |
| تغييرات محلية بعده | إصلاحات سياسة المغادرات في 6 ملفات موضحة أدناه، ولا تشمل هذا الملف الجديد |

النسخة المحلية القابلة للتثبيت في Downloads باسم olama-attendance-0.6.1-departures.zip أحدث من نسخة calendar. أُنشئت قبل ملف التسليم وفُحصت سلامة الأرشيف. وجودها لا يثبت نشرها. الإصدار في olama-attendance.php ما زال 0.6.1.

## قرارات المالك المعتمدة

- الهدف أن يصبح نظام علماء مرجع أيام عمل الموظفين والإجازات والمغادرات. شاشات Oracle مرجع لقواعد العمل، مع واجهة عربية RTL وأرقام 0–9 مثل 11:35.
- **المغادرة القصيرة الثالثة في اليوم تُحوّل إلى يوم إجازة كامل** للأنواع الخاضعة للتحويل وفق الإعداد الافتراضي. الحد اليومي 3، وعدد المغادرات قبل التحويل 2، والمقدار full. شرط المدة مستقل ويعمل أيضاً عند تجاوز 120 دقيقة إجمالاً في اليوم، ولا تكفي مساواة 120 وحدها. لا تضاعف الخصم عند تحقق الشرطين.
- **يبقى استحقاق المعلمين والسائقين 21 يوم عطلة بعد 5 سنوات في السياسات الجديدة**. لا تستبدل إعدادات السياسات القائمة تلقائياً. العطل المرصودة تُحدد بالتقويم، والرصيد السنوي الحر لهذه الفئة صفر لتجنب التكرار.
- تاريخ البداية المخطط والافتراضي 2027-01-01. احترم التاريخ الصريح في المنشور أو المسودة. تحقق منه في «التسجيل» قبل إطلاق مراجعات الغياب.
- 0.7.0 مؤجل حتى موافقة المالك بعد مراجعة 0.6.1. الرواتب إضافة مستقلة. ممنوع إضافة مبالغ أو رواتب أو حساب راتب إلى دوامي. أسئلة القرارات المفتوحة في الملحق حُسمت أعلاه.

## ما يجب الحفاظ عليه

- جدول الأحداث للإضافة فقط، إعدادات ذات إصدارات ومسودة ومراجعة قبل النشر. day() هو مرجع احتساب اليوم. احفظ لقطات الأشهر المحضّرة والمعتمدة والمغلقة عند تغيير السياسات. النظام يقترح والقرار للمسؤول. لا خصم بلا طلب معتمد أو قرار موثق. لا يعتمد أحد سجله بنفسه. الصلاحيات والنطاق على الخادم.
- حافظ على شروط الرمز والجهاز والموقع والدقة وحداثة قراءة GPS ووقت الحضور من الخادم. سماحية فرق الساعة قابلة للضبط وافتراضها 120 **ثانية**، وهي مستقلة عن دقائق المغادرات. استمر بدعم توافق الهواتف وفحص الجاهزية وإعادة المحاولة ورسائل الموظف وسجل الأعطال والتسلسل الزمني وأول محاولة للمراجعة. فشل GPS دليل للمراجع فقط ولا يُثبت الحضور.
- الطلبات في جدول مرتب بالتاريخ ومجمّع حسب الموظف، الاعتماد من الصف والرفض مع السبب. احتفظ بوضوح آخر حركة ووقت الحضور والانصراف. الاعتماد الجماعي ينفذ كل طلب مؤهل بمعاملة مستقلة.
- تعريف المجموعات منفصل عن ربط الموظفين. جدول موظفين بخيار مجموعة لكل موظف، دون اقتراح حسب المسمى، ومنع حذف مجموعة مرتبطة. نموذج الموظف يتقدم على نموذج مجموعته. أنواع الدوام مستقلة وقابلة للتحرير، والنموذج مسمى ومؤرخ وله أيام أسبوع وفترات وعطلة. التكليف استثناء لموظف أو مجموعة بتاريخ ووقت، مثل اجتماع يوم السبت. عطل الموظفين منفصلة عن تقويم الطلبة.
- في «الدوام والعطل» أزيل تبويب الجداول المباشرة السابقة من التنقل وجُمعت التبويبات في الأعلى. لا تحذف البيانات القديمة. تقويم الشهر يستبعد الموظفين دون تغطية، مع تمييز أيام الراحة والعطل عن الفجوات. راجع calendar-editor.js وwork-calendar.php وsettings.js.

## مراجعة 0.6.1

- راجع day-review.php وday.php وreports.php وmonitor.js وemployee.js لمراجعة الأعطال والإغلاق والاعتراضات. الإغلاق يعيد رصيد الإجازة المتداخلة بما فيه الجزء اليومي، والإلغاء يعيد الاحتساب. العطل التقني يبقي الجدول ويتيح للمسؤول احتساب الأيام الناقصة المحددة دون اختلاق بصمات. إلغاء العطل يلغي أثر الاعتماد المرتبط به.
- الأيام السابقة للبداية الرسمية لا تعطل تحضير الشهر. اعرض المستبعدين وأسبابهم. تنبيهات المجموعة عند غياب 80% على الأقل من 10 مطلوبين على الأقل. ميّز من لم يحاول عمن حاول وفشل. معالجة الاعتراض بحد ذاتها لا تعدل الحضور.
- عدّاد التغييرات يقارن القيم الفعلية، وفتح التبويبات دون تعديل يجب أن يبقيه صفراً. حالات القبول التفصيلية في الملحق.

## آخر تعديل محلي لسياسة المغادرات

المشكلة المبلغ عنها كانت رسالة مبهمة عند حساب الأرصدة. الصورة أظهرت الحد اليومي 2 والتحويل بعد 1. هذه القيم صحيحة وتبدأ التحويل عند الثانية. لم تتوفر نسخة من المسودة الحية لإثبات سبب الرفض الأصلي. الفحص يشمل كل السياسات، وقد يكون التعارض في سياسة أخرى أو حد موروث. ثبت محلياً أن الفحص السابق رفض 0 رغم أن تنفيذ الطلب يعتبره بلا حد.

| الملف | التعديل |
|---|---|
| leave-policy.php | validateLeaveSetup يقبل صفراً كحد يومي غير محدود، ويذكر اسم السياسة والحد ورقم أول مغادرة تتحول في رسالة التعارض |
| leave-editor.js | departureIssue وupdateSummary، ملخص حي، توضيح الحقول وإخفاء تفاصيل التحويل عند تعطيله |
| settings.js | تحديث الملخص أثناء الإدخال، وفحص كل السياسات عند معاينة الأرصدة والنشر وفتح أول سياسة متعارضة وتركيز الحقل |
| portal.css | تمييز الحقول ورسالة الخطأ داخل الصفحة |
| tests/leave-policy.php | قبول 2 و1، الحد غير المحدود، رقم المغادرة في الخطأ |
| tests/review-browser.py | اختبار الملخص الفوري والتنقل من المعاينة والنشر وإخفاء الخيارات |

الحد الفارغ في السياسة يرث العام ثم 1 عند غيابه. الحد اليومي 0 بلا حد للعدد، وشرط تحويل العدد 0 يعطّل ذلك الشرط فقط. لا تعمم معنى الصفر على كل الحقول. إذا كان الحد 2 والتحويل بعد 2 فلن تصل المغادرة الثالثة، لذا تُرفض السياسة حتى رفع الحد إلى 3 أو خفض العتبة. الحد الشهري واستثناء الموظف ونوع المغادرة قد تغير النتيجة الفعلية. الملخص يشرح السياسة الأساسية. راجع permissionLimits وactions.php عند تغيير التنفيذ. لا تغيّر إعدادات المدرسة تلقائياً. الرسائل المضمنة تخص هذا التعارض ولا تشمل كل أخطاء الخادم.

## الاختبار والتسليم

اعمل محلياً واكتب اختباراً يفشل أولاً لكل إصلاح. آخر تحقق بعد تعديل المغادرات شمل 47 اختبار Node وستة ملفات PHP واختبار Chrome ببيانات مصطنعة وgit diff --check. لإعادة التشغيل من جذر الإضافة في PowerShell استخدم

~~~powershell
node --test tests/*.test.js
foreach ($test in 'calendar','queue','diagnostics','diagnostic-route','review','leave-policy') {
    php "tests/$test.php"
    if ($LASTEXITCODE) { throw $test }
}
$lab = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid().ToString()))
python -X utf8 tests/review-browser.py $lab.FullName
git diff --check
~~~

يتطلب اختبار الواجهة Python وPlaywright وChrome. يستخدم ردوداً تجريبية. سبق اختبار التكامل في WordPress معزول قبل آخر تعديل. لا تشغّل tests/integration.php إلا على قاعدة oatest معزولة. لم تتوفر بيانات حديثة من المدرسة لاختبار الترقية عليها. لا تدّعِ اختبار الإنتاج أو كل أجهزة iPhone. عند توفر نسخة مرحلية منزوعة الهوية راجع السياسات الموروثة، فتح المسودة وحفظها وإعادة تحميلها، حالات القبول أدناه وثبات اللقطات.

قبل ترقية مصرح بها احفظ نسخة من الإضافة وقاعدة البيانات والإعدادات، واختبر الحزمة على بيئة مرحلية، ثم تحقق من رقم الإصدار وتاريخ البداية وعداد التغييرات والمعاينة وسجل الحضور. للرجوع اختبر النسخة السابقة مع توافق البيانات أولاً. لا تستعد قاعدة قديمة فوق أحداث حضور أحدث. اتبع مسار GitHub المعتمد بعد الإذن فقط. الدفع إلى main يشغّل deploy.yml، ويشمل ملفات Markdown المتتبعة، لذا أبق ملف التسليم الداخلي خارج حزمة الموقع. سلّم ZIP نظيفاً ونتائج الاختبارات وملخصاً عربياً وخطوات الترقية والرجوع.

لأي تشخيص إنتاجي للأداء أو النشر أو النسخ أو قاعدة البيانات أو التشغيل ابدأ على هذا الجهاز بالأمر ssh olama-production وفق AGENTS.md. تقرير ثابت للقراءة فقط. لا دخول root أو نشر أو تعديل للإنتاج أثناء التشخيص. افصل الأدلة المحلية عن الحية، اذكر العينات المفقودة وقارن المراجع بفرع GitHub عند توفره. لا تكشف بيانات تعريف الموظفين أو الأسرار.

## ملحق مرجعي | نص متطلبات الإصدارين الأصلي

هذا النص محفوظ لتفاصيل القبول وعقد التكامل المستقبلي. نقطة البداية والقرارات الحالية موضحة أعلاه. لا يمنح الملحق إذناً ببدء الإصدار التالي أو النشر.

# Codex task: دوامي 0.6.1, then 0.7.0

Continue from the current **0.6.0** code (commit `029cc1c`). Do not restart from the older handoff package. This prompt replaces the roadmap and Phase 3 (payroll) of `CODEX-PROMPT.md`. Its architecture, interface and "Do not" sections still apply.

Deliver 0.6.1 first and stop for review. Start 0.7.0 only after approval.

## Ground rules

- Keep the append-only event table, versioned settings, `day()` as the single daily calculation, and snapshots for prepared, approved and closed months.
- The system proposes. A person decides. Nothing is deducted without an approved request or a recorded decision.
- Failed GPS attempts are evidence for a reviewer, never proof of presence.
- Nobody decides their own record. Scope and capability checks stay on the server.
- **Add no salary field, amount or calculation to this plugin.** Payroll is a separate plugin.
- Write a failing test before each fix. Keep all current tests passing.

---

# Release 0.6.1 — Corrections

The first three defects were reproduced on 0.6.0 with 70 test employees.

### 1. An outage day blocks month closing for everyone

`day()` keeps `missing > 0` on an outage day, `closePeriod('prepare')` refuses the month, and `decideDay()` refuses an absence decision. Every employee needs a manual correction.

Add a reviewed bulk action, **احتساب ساعات الدوام المقررة**, for selected people with incomplete punches on an outage day.
- Store it as an append-only decision with a reason. Real punches stay unchanged and visible.
- The day has no missing punch, no deficit and no deduction. Label it "محتسب بقرار · عطل تقني" in the statement.
- Never select people automatically. Show each person's failed attempts, if any.
- It can be cancelled while the month is open. Cancelling the outage also stops its effect.

### 2. Days before the official start block the month

Days before `reviewStart` with missing punches cannot be decided, yet they block preparation.

Treat them as "قبل بدء الاحتساب": no absence, no missing punch, no deficit, no deduction and no block. Keep recorded punches and approved leave visible. Show in the statement how many days were excluded.

### 3. A closure still charges approved leave

`decideNotice('closed')` skips people with approved leave, so they lose a leave day on a day the school was closed.

- Include people with approved full or half leave. Do not charge that day to their balance or pay.
- Cancelling the closure restores the charge.
- Balances, ledger, pay effects and month totals must agree.
- Keep skipping people with punches or approved corrections.

### 4. Show who was not included

After a day decision, return the affected count and the skipped people with a reason for each: own account, punches exist, approved request, month locked, or no schedule. Today one locked month stops the whole operation. Keep that atomic behaviour, but name the employee.

Offer another authorized person a direct way to apply the same decision to the first person's account.

### 5. Alerts per group

`dayExceptions()` checks only the whole staff. If teachers alone are off, the total stays below 80% and the inbox fills with individual absences.

- Apply the same thresholds (80% and at least 10 people) to each group for past days.
- When a group alert exists, collapse only that group's absences. An employee in two groups counts in each group but appears once.
- The decision dialog opens with that group already selected.
- Show one alert, not two, when the whole staff also qualifies.

### 6. Separate no attempt from failed attempt

In every alert show "لم يحاول التسجيل" and "حاول ولم ينجح" as separate counts with their names. Suggest a technical outage only when failed attempts are the majority. It stays a suggestion.

### 7. Unpublished changes counter

The counter showed a change after moving between settings sections without editing. Compare normalized values, so opening a section, missing defaults, key order and `[]` versus `{}` do not count.

### Acceptance for 0.6.1

| Scenario | Expected |
|---|---|
| Outage for 70 people, credit applied to those without complete punches | Every eligible month can be prepared |
| Official start on the 15th, no punches on the 8th | The 8th does not block and is not an absence |
| Annual balance 14, approved leave on the 8th, school closed on the 8th | Balance is 14. After cancelling the closure it is 13 |
| 42 teachers absent out of 68 staff | One teachers alert, no individual flood |
| Opening every settings section without editing | Counter is 0 |
| Any prepared, approved or closed month | Snapshot unchanged |

---

# Release 0.7.0 — Monthly settlement

### 1. Bulk preparation, approval and closing

Redesign **اعتماد الشهر** around four steps: الحسم ← التحضير ← الاعتماد ← الإقفال.

- Show open cases first, with a link to each decision.
- Select employees and prepare, approve or close them together. Process each employee in its own transaction. One failure must not stop the others.
- Return done, skipped and failed people, with reasons.
- Days without a schedule still need explicit review. Never bypass `reviewedDates`.
- Keep `independent()`: the preparer cannot approve the same record.
- Warn about objections still under review. They block preparation.
- Reopening stays individual and needs a reason.

### 2. Statement after approval

The employee sees the approved statement and its stage. Objections close at preparation. Later changes need an authorized reopening.

### 3. Contract for Olama Payroll

Expose one server function in the global namespace. Add no REST route for it.

```php
/** Returns null unless the month is approved or closed. Never calculates live data. */
function olama_attendance_approved_month(string $employee, string $month): ?array
```

| Key | Meaning | Snapshot source |
|---|---|---|
| `contract` | contract version, starts at 1 | constant |
| `record_id`, `stage` | period row and `approve` or `close` | period row |
| `employee`, `month` | number and `YYYY-MM` | period row |
| `required_days`, `required_seconds` | scheduled work | `required` |
| `worked_days`, `worked_seconds` | actual work | `slots`, `worked` |
| `paid_leave_days` | paid leave | sum of `pay.paid` |
| `unpaid_leave_days` | leave and conversions beyond entitlement | sum of `pay.unpaid` |
| `absent_days` | confirmed unexcused absence | sum of `pay.absent` |
| `unpaid_seconds` | unpaid departure time | sum of `pay.seconds` |
| `late_seconds` | lateness after tolerance, for information | sum of `beyond` |
| `overtime_seconds`, `rest_overtime_seconds` | approved overtime | `approved`, by underlying day type |
| `service_from`, `service_to` | service inside the month | service period or appointment date |
| `complete` | false when older snapshots lack `pay` data | snapshot |

- Never return `deficit` as a deduction. It overlaps with leave, absence and conversion.
- A duty on a rest day or official holiday may appear as ordinary work. Check this, and store the underlying day type in the daily row so rest-day overtime can be identified.
- The function checks no user permission. Document that callers must authorize access.
- After commit, fire `olama_attendance_month_approved` and `olama_attendance_month_reopened` with employee, month and record ID.
- Test that open and prepared months return null, totals equal the snapshot, and later settings never change the result.

### Acceptance for 0.7.0

- 70 employees can be prepared in one operation, with a clear result per person.
- A locked month returns the same contract result before and after a policy change.
- No response, table or setting contains salary data.

---

## Open decisions — ask the owner

| Question | Current behaviour |
|---|---|
| Should a third short departure cost a full day, or should conversion depend on duration only? | Both rules are active |
| Do teachers and drivers move to 21 holiday days after five years? | Yes in new policies |

## Delivery for each release

1. Plugin ZIP without `.git`, tests' output and a short change summary in Arabic.
2. Upgrade and rollback steps. Test on staging with a copy of real data, never on the live site.
3. Set the official start to the first day of a month. The owner plans 1 January 2027.
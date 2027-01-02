(()=>{
'use strict';
const root=document.getElementById('oa');
if(!root||!window.OlamaEmployee)return;
const english={
 'نوع العطلة':'Holiday type','اسم العطلة':'Holiday name','اسم التكليف':'Duty name','تشمل':'Applies to',
 'المكلّف':'Assigned to','من تاريخ':'Start date','إلى تاريخ':'End date','من ساعة':'From','إلى ساعة':'Until',
 'الساعات':'Hours','الفترة':'Period','النوع':'Type','إجراء':'Action','عطلة':'Holiday','تكليف':'Duty',
 'السابق':'Previous','التالي':'Next','جميع الموظفين':'All employees',
 'رسمية: لا تُخصم من رصيد أحد':'Official holidays do not use leave balances.',
 'مرصودة: تُحتسب من استحقاق المعلمين والسائقين':'Seasonal holidays count towards teacher and driver entitlements.',
 'إذا وقعت عطلة رسمية داخل عطلة مرصودة تُحتسب رسمية.':'Official holidays take precedence over seasonal holidays.',
 'هذه العطلة المرصودة تشمل الجميع بمن فيهم الإداريون أصحاب الرصيد المرن.':'This seasonal holiday includes all staff, including those with flexible leave.',
 'تسري هذه العطل على دوام الموظفين ولا تغيّر تقويم الطلبة.':'These holidays affect staff schedules only.',
 'يحوّل يوم الراحة أو العطلة إلى دوام رسمي ضمن المدة المحددة. يظل يوم العمل العادي كما هو.':'Assign work on rest days or holidays without changing regular shifts.',
 'دوامي':'Attendance','السجل':'History','طلباتي':'Requests','حسابي':'Account','المتابعة':'Monitoring','الإعدادات':'Settings',
 'تسجيل الحضور':'Clock in','تسجيل الانصراف':'Clock out','بدء المغادرة':'Leave','تسجيل العودة':'Return',
 'إجازة':'Leave','مغادرة':'Departure','تصحيح':'Correction','أرصدتي':'My balances','التفاصيل':'Details',
 'مجدول':'Scheduled','حاضر':'Present','على رأس العمل':'On duty','عطلة رسمية':'Holiday','راحة أسبوعية':'Rest',
 'قيد المراجعة':'Pending','معتمد':'Approved','مرفوض':'Rejected','عطلك المرصودة':'Scheduled holidays',
 'أيام مخصومة هذا الشهر':'Deducted days this month','عطل الموظفين':'Staff holidays','التكليفات':'Duties',
 'رسمية':'Official','مرصودة':'Seasonal','راحة':'Rest','الطلبات':'Requests','تعديل':'Edit','حذف':'Delete',
 'فتح بوابة دوامي':'Open attendance','علماء المستقبل':'Future Scholars','بدون اسم':'Unnamed','أدخل الاسم قبل النشر':'Enter a name before publishing'
};
const ui=text=>(oaPortal.language==='en'&&Object.prototype.hasOwnProperty.call(english,text)?english[text]:window.olamaLocale?.translate?.(text))??text;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const tr=(ar,en)=>oaPortal.language==='en'?en:ar;
function theme(night){
 if(!root.dataset)return;
 root.dataset.theme=night?'night':'day';
 root.style.colorScheme=night?'dark':'light';
 if(!document.body.classList.contains('wp-admin'))document.body.style.background=getComputedStyle(root).getPropertyValue('--page');
}
try{theme(localStorage.getItem('oa-theme')==='night');}catch{theme(false);}
function appearance(){
 return button(tr('المظهر: ','Theme: ')+(root.dataset.theme==='night'?tr('ليلي','Night'):tr('نهاري','Day')),'theme');
}
const leaveNames={};
const leaveLabel=k=>leaveNames[k]&&leaveNames[k]!==k?ui(leaveNames[k]):k==='annual'?tr('إجازة سنوية','Annual leave'):ui(k);
const nameLeaves=balance=>{for(const [k,b] of Object.entries(balance||{}))if(b.name)leaveNames[k]=b.name;};
const dateLocale=tr('ar-JO-u-nu-latn','en-GB');
const time=t=>t?new Date(t*1000).toLocaleTimeString('en-GB',{timeZone:'Asia/Amman',hour:'2-digit',minute:'2-digit'}):'—';
const dur=(t=0)=>Math.floor(t/3600)+':'+String(Math.floor(t/60)%60).padStart(2,'0');
const labels={network:'تعذّر الاتصال',unrecognized:'المتصفح غير معتمد',window:'خارج وقت التسجيل',throttled:'تكررت المحاولات',expiredAttempt:'انتهت مهلة التحقق',changed:'تغير الجدول',closed:'تعطيل رسمي',normal:'إلغاء القرار',outage:'عطل تقني',unexcused:'غياب دون عذر',excused:'غياب بعذر',confirmed:'تأكيد التحويل',waived:'إعفاء',objection:'اعتراض على الكشف',recommended:'توصية',morning:'صباحية',afternoon:'مسائية',in:'تسجيل الحضور',out:'تسجيل الانصراف',exit:'بدء المغادرة',return:'تسجيل العودة',pending:'قيد المراجعة',approved:'معتمد',rejected:'مرفوض',unknown:'غير مسجل',suspended:'موقوف',revoked:'ملغى',expired:'منتهي',withdrawn:'مسحوب',cancelled:'ملغى',leave:'إجازة',permission:'مغادرة',correction:'تصحيح',overtime:'وقت إضافي',open:'مفتوح',prepare:'تحضير',approve:'اعتماد',close:'إقفال',reopen:'إعادة فتح',inside:'تم التسجيل',escort:'تم تسجيل إقرار المرافقة',outside:'خارج نطاق المدرسة',boundary:'قرب حدود المدرسة',invalid:'تعذر تحديد الموقع',inaccurate:'دقة الموقع غير كافية',stale:'قراءة قديمة'};
Object.assign(labels,{
 denied:tr('رُفض إذن الموقع','Location permission denied'),
 unavailable:tr('الموقع غير متاح','Location unavailable'),
 timeout:tr('انتهت مهلة تحديد الموقع','Location timed out'),
 unsupported:tr('المتصفح لا يدعم الموقع','Location not supported'),
 inaccurate:tr('دقة الموقع غير كافية','Location too imprecise'),
 stale:tr('وقت قراءة الموقع غير صالح','Location timestamp out of range'),
 outside:tr('خارج نطاق المدرسة','Outside school grounds'),
 boundary:tr('قرب حدود المدرسة','Too close to the school boundary')
});
const L=k=>{
 const step=/^(exit|return)([2-9])$/.exec(k);
 return step?L(step[1])+' '+step[2]:labels[k]?esc(ui(labels[k])):esc(k);
};
const icons={home:'M3 10L12 2 21 10V21H15V14H9V21H3Z',clock:'M12 3A9 9 0 1 0 12.1 3M12 7V12L16 15',file:'M5 4H19V22H5ZM9 2H15V6H9ZM9 11H15M9 16H15',user:'M12 2A4 4 0 1 0 12.1 2M4 21Q4 13 12 13T20 21Z',calendar:'M3 5H21V21H3ZM3 10H21M7 2V7M17 2V7',pen:'M3 21L4 16 17 3 21 7 8 20ZM14 6L18 10',bell:'M3 18Q6 15 6 9A6 6 0 0 1 18 9Q18 15 21 18ZM10 21H14',school:'M2 21H22M5 21V10L12 5 19 10V21M10 21V15H14V21M12 5V1H17V4H12'};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>';
const button=(text,op,data='',cls='')=>'<button type="button" class="'+cls+'" data-op="'+op+'" data-value="'+esc(data)+'">'+text+'</button>';
const input=(label,name,type='text',value='',more='')=>'<label>'+label+'<input required name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+more+'></label>';
const choose=(label,name,vals)=>'<label>'+label+'<select required name="'+name+'">'+vals.map(v=>'<option value="'+esc(v)+'">'+L(v)+'</option>').join('')+'</select></label>';
const card=s=>'<section>'+s+'</section>';
let allowedTabs=[];
function sidebar(links){
 const tabsHtml=allowedTabs.map(k=>button(ui(tabs[k][0]),'tab',k,page===k?'selected':'')).join('');
 return '<aside class="oa-side"><strong>'+icon('school')+ui('علماء المستقبل')+'</strong><nav>'+tabsHtml+'</nav>'+links+
   '<footer>'+appearance()+'<a href="'+esc(oaPortal.portal)+'" target="_blank" rel="noopener">'+ui('فتح بوابة دوامي')+' ↗</a></footer></aside>';
}
let state,page=oaPortal.admin?'monitor':'home',date,report,settings,busy=false,offset=0;
const has=k=>state.caps.includes(k);
const tabs={home:['دوامي','home'],history:['السجل','clock'],requests:['طلباتي','file'],account:['حسابي','user'],monitor:['المتابعة','calendar'],settings:['الإعدادات','pen']};
const phone=window.oaPhone;
function api(path,data){
 return new Promise((resolve,reject)=>phone.request(path,data,(error,result)=>error?reject(error):resolve(result)));
}
const query=(path,params)=>path+(oaPortal.url.includes('?')?'&':'?')+new URLSearchParams(params);
function clockLabel(stamp){
 return stamp?new Date(stamp*1000).toLocaleTimeString(dateLocale,{timeZone:'Asia/Amman',hour:'2-digit',minute:'2-digit',hour12:true}):'—';
}
function stampClock(now){
 return new Date(now*1000).toLocaleTimeString('en-GB',{timeZone:'Asia/Amman',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
}
function refreshHome(){
 if(page==='home'&&navigator.onLine!==false&&!document.hidden&&!busy&&!root.querySelector('dialog,#oa-check'))return run(load);
}
let refreshAt=Infinity;
function tick(){
 const t=root.querySelector('.body time.stamp-clock');
 if(page!=='home')return;
 const now=Math.floor((Date.now()+offset)/1000);
 if(t)t.textContent=stampClock(now);
 const shift=root.querySelector('[data-shift]');
 if(shift){
   const diff=Number(shift.dataset.shift)-now;
   shift.textContent=elapsed(Math.abs(diff));
   shift.previousElementSibling.textContent=diff>0?tr('يبدأ دوامك بعد','Shift starts in'):tr('مضى على بداية الدوام','Since shift start');
 }
 const orbit=root.querySelector('.body .orbit');
 if(orbit&&['on','away'].includes(root.dataset.state))orbit.innerHTML=employee.arc(state,now,root.dataset.state);
 const countdown=root.querySelector('[data-opens]');
 if(countdown)countdown.textContent=phone.duration(Number(countdown.dataset.opens)-now);
 if(root.querySelectorAll)root.querySelectorAll('[data-work-start]').forEach(el=>{
   el.textContent=elapsed(now-Number(el.dataset.workStart));
 });
 if(now>=refreshAt)refreshHome();
}
const dayTypes={excluded:'قبل بدء الاحتساب',credited:'محتسب بقرار · عطل تقني',absent:'غياب دون عذر',excused:'غياب بعذر',inactive:'خارج الخدمة',gap:'بلا جدول',holiday:'عطلة رسمية',rest:'راحة أسبوعية',duty:'مهمة رسمية',present:'حاضر',incomplete:'تسجيل غير مكتمل',away:'في مغادرة',working:'على رأس العمل',awaiting:'بانتظار الحضور',scheduled:'مجدول',leave:'إجازة',conflict:'تعارض'};
function status(r,now=state.now){
 if(r.status&&dayTypes[r.status])return (r.calendar?.kind==='season'&&r.status==='holiday'?'عطلة مرصودة':dayTypes[r.status])+(r.status==='holiday'?' · '+esc(r.calendar.name):'');
 if(r.conflict)return 'تعارض يتطلب مراجعة';
 if(r.leave)return 'إجازة معتمدة';
 if(!r.slots.length)return 'لا يوجد دوام';
 if(r.partial)return 'إجازة · '+parts[r.partial];
 if(r.pending)return 'طلب قيد المراجعة';
 if(!r.missing)return 'مكتمل';
 const last=r.slots[r.slots.length-1];
 if(now>=(last.authorizedFinish||last.finish))return tr('انتهى الدوام','Shift ended');
 if(r.slots.some(s=>s.in&&!s.out))return 'بدأ الدوام';
 return (r.slots[0].authorizedStart||r.slots[0].start)>now?'قبل الدوام':'لم يسجّل بعد';
}
const dayUnits=n=>tr(n+' يوم',n+(n===1?' day':' days'));
function payLine(pay){
 if(!pay||!(pay.converted||pay.unpaid||pay.seconds||pay.absent||pay.proposed))return '';
 return '<p class="oa-pay">'+[pay.absent?tr('غياب دون عذر ','Unexcused absence ')+dayUnits(pay.absent):'',pay.proposed?tr('تجاوز بانتظار قرار الإدارة','Overrun awaiting a decision'):'',pay.converted?tr('مغادرة تحولت إلى إجازة ','Departure converted to leave ')+dayUnits(pay.converted):'',
   pay.unpaid?tr('مخصوم من الأجر ','Deducted from pay ')+dayUnits(pay.unpaid):'',
   pay.seconds?tr('دقائق مغادرة مخصومة ','Deducted departure time ')+dur(pay.seconds):''].filter(Boolean).join(' · ')+'</p>';
}
function summary(r){
 return '<b>'+esc(r.d)+' · '+esc(ui(status(r)))+'</b>'+
 ((r.closure||r.excluded)&&(r.leave||r.partial)?'<p>إجازة معتمدة · '+esc(parts[r.partial||'full'])+' · مستثناة من الاحتساب</p>':'')+r.slots.map(s=>'<p>'+tr('المقرر ','Scheduled ')+time(s.start)+' – '+time(s.finish)+'　 '+tr('الفعلي ','Actual ')+time(s.in)+' – '+time(s.out)+'</p>').join('')+'<small>'+tr('العمل ','Worked ')+dur(r.worked)+(r.running?' · '+tr('جارٍ ','In progress ')+dur(r.running):'')+' · '+tr('التأخر ','Late ')+dur(r.late)+' · '+tr('بعد السماح ','After grace period ')+dur(r.beyond)+' · '+tr('الرصيد المحتسب ','Credited ')+dur(r.credit)+' · '+tr('العجز ','Shortfall ')+(r.missing?tr('قيد المراجعة','Under review'):dur(r.deficit))+' · '+tr('إضافي معتمد ','Approved overtime ')+dur(r.approved)+'</small>'+
 (r.permissionStats||[]).map(p=>'<p>'+esc(purposeLabel(p))+' · '+tr('المسموح ','Allowed ')+dur(p.allowed)+' · '+tr('الفعلي ','Actual ')+dur(p.actual)+' · '+tr('المحتسب ','Counted ')+dur(p.credited)+' · '+tr('التجاوز ','Excess ')+dur(p.excess)+'</p>').join('')+
 payLine(r.pay)+
 (r.segments?'<p>'+tr('الصباحية ','Morning ')+dur(r.segments.morning)+' · '+tr('المدرسة ','School ')+dur(r.segments.campus)+' · '+tr('المسائية ','Evening ')+dur(r.segments.afternoon)+'</p>':'');
}
function actionTitle(a){
 return a.gps?L(a.key.split('-')[1]):a.key.endsWith('in')?'تسجيل الصعود للحافلة':'تسجيل الوصول للمنزل';
}
const requestNumber=ref=>ref?tr('طلب رقم ','Request #')+'<bdi dir="ltr">'+esc(ref)+'</bdi>':'';
function elapsed(seconds){
 const n=Math.max(0,Math.floor(seconds));
 return dur(n)+':'+String(n%60).padStart(2,'0');
}
function punchCards(view){
 const r=view.day;
 if(r.leave||!r.slots.length)return '';
 const multiple=r.slots.length>1;
 return r.slots.map((slot,i)=>{
   const start=slot.in,end=slot.out,breaks=slot.breaks||[{exit:r.events?.[i+'-exit'],return:r.events?.[i+'-return']}];
   const {exit,return:back}=breaks.find(b=>b.exit&&!b.return)||breaks[0]||{};
   const away=exit&&!back,seconds=r.durations?.[i];
   const adjusted=seconds!=null?view.now-seconds:Number(start)+(exit&&back?back-exit:0);
   const closed=view.now>=(slot.authorizedFinish||slot.finish);
   const missing=(!start&&(end||closed||r.missedAction===i+'-in'))||(start&&!end&&closed&&!r.actions.some(a=>a.key===i+'-out'));
   const live=start&&!end&&!away&&!missing&&!r.conflict;
   const statusText=r.conflict?tr('يحتاج مراجعة','Needs review'):
    missing?tr('تسجيل غير مكتمل','Incomplete punches'):
    start&&end?tr('اكتمل الدوام','Completed'):
    away?tr('في مغادرة','On break'):
    start?tr('على رأس العمل','On duty'):tr('بانتظار الحضور','Awaiting clock-in');
   const cell=(key,title,stamp)=>{
     const missed=!stamp&&missing&&(key==='in'||start);
     return '<div class="oa-stamp '+key+(stamp?' recorded':missed?' missed':'')+'"><span>'+title+'</span>'+
      '<bdi dir="ltr">'+(stamp?clockLabel(stamp):'— : —')+'</bdi>'+
      '<small>'+(stamp?'✓ '+tr('تم التسجيل','Recorded'):missed?tr('غير مسجّل','Missing'):tr('قيد الانتظار','Pending'))+'</small></div>';
   };
   const duration=start&&!r.conflict&&(!missing||end)&&(!r.durations||seconds!=null)?
    '<div class="line oa-duration"><span>'+icon('clock')+(end?tr('إجمالي وقت العمل','Total worked'):tr('وقت العمل','Time worked'))+'</span>'+
    '<bdi dir="ltr" '+(live?'data-work-start="'+adjusted+'"':'')+'>'+elapsed(seconds??((end||(away?exit:view.now))-adjusted))+'</bdi></div>':'';
   const title=multiple?tr('الفترة ','Shift ')+(i+1):tr('سجل دوامي','My punches');
   const date=r.d&&r.d!==view.today?' · <bdi>'+esc(r.d)+'</bdi>':'';
   return '<section class="oa-punches"><div class="line"><b>'+title+date+'</b><span class="oa-phase '+(missing||r.conflict?'attention':start&&!away?'active':'')+'">'+statusText+'</span></div>'+
    '<div class="oa-pair">'+cell('in',tr('تسجيل الحضور','Clock in'),start)+cell('out',tr('تسجيل الانصراف','Clock out'),end)+'</div>'+
    breaks.filter(b=>b.exit||b.return).map(b=>'<div class="line oa-break"><span>'+tr('المغادرة ','Exit ')+clockLabel(b.exit)+'</span><span>'+tr('العودة ','Return ')+clockLabel(b.return)+'</span></div>').join('')+duration+'</section>';
 }).join('');
}
let recentFailure;
function showFailure(){
 const f=recentFailure;
 if(!f)return;
 if(f.owner!==state.person?.eid||f.day!==state.day.d||state.device!=='approved'||state.day.events?.[f.key]||
    Date.now()-f.at>=600000){
   recentFailure=null;return;
 }
 const retry=state.day.actions.some(a=>a.key===f.key)?button(tr('إعادة المحاولة','Retry'),'punch',f.key):'';
 const pending=state.requests?.some(q=>q.day===f.day&&q.key===f.key&&q.status==='pending');
 const correction=pending?button(tr('التصحيح قيد المراجعة','Correction pending'),'tab','requests'):button(tr('طلب تصحيح','Request correction'),'failedCorrection',f.ref+'|'+f.key);
 punchFeedback(false,f.message,(f.denied?'<div class="oa-permission" role="status"></div>':'')+retry+correction+button(tr('فحص جاهزية الجهاز','Device readiness'),'checkDevice'));
 if(f.denied)phone.permissionHint();
 phone.connection();
}
function punchFeedback(ok,message,action=''){
 const box=root.querySelector('#oa-punch-feedback');
 if(!box)return;
 const stage=root.querySelector('.oa-stage');
 if(!ok&&stage?.querySelector('.orbit')){
   root.dataset.state='error';
   stage.querySelector('.orbit').innerHTML=employee.arc(state,state.now,'error');
   stage.querySelector('.oa-chip').textContent=tr('لم يتم التسجيل','Punch failed');
   if(!action.includes('checkDevice'))action+=button(tr('فحص جاهزية الجهاز','Device readiness'),'checkDevice');
   action+=phone.modeLink();
 }
 if(stage)stage.classList.toggle('has-error',!ok&&action.includes('data-op="punch"'));
 box.className=ok?'oa-confirm':'oa-failed';
 box.innerHTML='<span aria-hidden="true">'+(ok?'✓':'!')+'</span><div>'+esc(message)+action+'</div>';
}
function home(view=state){
 const r=view.day,a=r.actions[0],next=r.nextAction,step=a||next,s=r.slots[Number(step?.key.split('-')[0]||0)],bus=step&&!step.gps?(step.key.endsWith('in')?s.morning:s.afternoon):(!step&&(s?.morning||s?.afternoon));
 let main=status(r,view.now),op='',hint='';
 if(r.conflict)main='تعارض التكليف · راجع المشرف';
 else if(!view.eligible)main='التسجيل غير مفعّل';
 else if(view.device==='unknown'||['expired','rejected','revoked'].includes(view.device)){main='طلب اعتماد هذا المتصفح';op='registerCheck';
   hint=view.otherApproved?tr('يوجد متصفح معتمد لحسابك. افتح دوامي في المتصفح الأصلي قبل طلب اعتماد جديد.','Your account already has an approved browser. Reopen attendance in that browser before requesting a replacement.'):tr('استخدم متصفحك المعتاد خارج التصفح الخاص. لا يلزم الموقع لاعتماد المتصفح.','Use your regular browser outside private browsing. Approval does not require location.');
 }
 else if(view.device==='pending'){
   main=tr('رمز المطابقة ','Matching code ')+'<bdi dir="ltr">'+esc(view.code)+'</bdi>';
   hint=requestNumber(view.browserRef)+' · '+phone.approvalTip(view)+button(tr('تحقق من الاعتماد','Check approval'),'reload');
 }
 else if(view.device!=='approved')main=L(view.device)+' '+esc(view.code);
 else if(a){
   op='punch';main=actionTitle(a);
   if(s.in&&a.key.endsWith('-out')&&a.earlyUntil>view.now)hint=tr('الانصراف الآن مبكر','Leaving now is early');
   if(a.gps&&a.key.endsWith('-out')&&!s.in){
     const arrival=r.actions.find(item=>item.gps&&item.key===a.key.replace('-out','-in'));
     if(arrival)hint=button(actionTitle(arrival),'punch',arrival.key);
   }
 }
 else if(next||r.missedAction){
   if(next)hint=actionTitle(next)+tr(' متاح من ',' opens at ')+clockLabel(next.opens);
   if(r.missedAction){
     const pending=view.requests?.some(q=>q.day===r.d&&q.key===r.missedAction&&q.status==='pending');
     main=pending?tr('طلب التصحيح قيد المراجعة','Correction under review'):tr('طلب تصحيح · ','Request correction · ')+L(r.missedAction.split('-')[1]);
     if(!pending)op='missed';
     if(!hint)hint=tr('انتهت نافذة التسجيل','Recording window closed');
   }else{main=hint;hint='';}
 }
 if(view.device==='approved'&&!op&&!r.conflict&&!r.leave&&r.slots.length&&r.slots.every(slot=>slot.in&&slot.out)&&!r.missing)
   main='';
 const live=view===state,tone=employee.phase(view),issue=tone==='error';
 if(live&&root.dataset)root.dataset.state=tone;
 const greeting=tone==='done'?tr('يعطيك العافية، ','Well done, '):r.leave?tr('إجازة سعيدة، ','Enjoy your leave, '):
   Number(time(view.now).slice(0,2))<12?tr('صباح الخير، ','Good morning, '):tr('مساء الخير، ','Good evening, ');
 const dateLabel=new Date(view.now*1000).toLocaleDateString(dateLocale,{timeZone:'Asia/Amman',weekday:'long',day:'numeric',month:'long'});
 const tools=live&&view.device!=='approved'?deviceTools():'';
 const latest=view.requests?.[view.requests.length-1];
 const actions=(op?button(main,op):main&&(view.device!=='approved'||issue||next)&&!r.conflict?'<div>'+main+'</div>':'')+(hint?'<div class="hint">'+hint+'</div>':'');
 return '<div class="sky"><div class="greet"><div><strong>'+greeting+esc(view.person.name.split(' ')[0])+'</strong><div>'+dateLabel+' <span class="weather-text"></span></div></div>'+
   (live?adminLinks(true)+button(icon('bell')+'<span class="sr">'+ui('الطلبات')+'</span>','tab','requests'):'')+'</div>'+
   '<div class="oa-stage">'+(live?phone.notices():'')+
   '<div class="hero oa-main oa-'+tone+'">'+employee.face(view,null,tone)+'<div class="sky-actions">'+actions+'</div></div>'+
   (live?'<div id="oa-punch-feedback" aria-live="polite"></div>':'')+tools+'</div></div>'+
   (live?'<div class="quick">'+['leave','permission','correction'].map(v=>button(L(v),'form',v)).join('')+'</div>':'')+
   (live?saturdaySummary(view.leaveInfo?.saturday):'')+
   (bus?card(ui('مرافقة جولة · حافلة ')+esc(bus.bus)):'')+
   (issue?card(r.conflict?tr('تعارض التكليف · راجع المشرف','Schedule conflict · Contact your supervisor'):
     tr('راجع الحركات الناقصة في تفاصيل اليوم.','Review missing punches in day details.')):'')+
   (view.explain?button(ui('أوضح سبب اليوم')+' · '+esc(view.explain),'explain',view.explain):'')+
   (r.calendar?.notice==='outage'&&!r.credited?'<p role="status">'+ui('عطل تقني عام · راجع حركات اليوم وقدّم تصحيحاً للحركات المفقودة.')+'</p>':'')+
   (r.leave?payLine(r.pay):'')+
   (live?employee.week(view)+compactBalances(view)+
     (latest?button('<span>'+L(latest.type)+' · <bdi>'+esc(latest.day)+'</bdi></span><span class="pill '+(latest.status==='approved'?'green':latest.status==='rejected'?'red':'amber')+'">'+L(latest.status)+'</span>','tab','requests','line latest'):''):'')+
   '<details class="day-detail" '+(issue?'open':'')+'><summary>'+tr('تفاصيل اليوم','Day details')+'</summary>'+punchCards(view)+
 card('<b>'+icon('calendar')+tr('الدوام المقرر','Scheduled hours')+'</b>'+r.slots.map((s,i)=>(r.slots.length>1?'<h3>'+tr('الفترة ','Shift ')+(i+1)+'</h3>':'')+[[s.morning?'الجولة الصباحية':'بداية الدوام',s.authorizedStart||s.start],...(s.morning?[['بداية المدرسة',s.campusStart]]:[]),...(s.afternoon?[['نهاية المدرسة',s.campusEnd]]:[]),[s.afternoon?'الوصول للمنزل':'نهاية الدوام',s.authorizedFinish||s.finish]].map(([title,t])=>'<div class="line step">'+esc(ui(title))+'<b dir="ltr">'+clockLabel(t)+'</b></div>').join('')).join('')+(!s?tr(' · لا يوجد جدول',' · No schedule'):''))+
 (r.partial?card('إجازة معتمدة · '+esc(parts[r.partial])):'')+
 (s?.morning||s?.afternoon?'<div class="rounds">'+[s.morning,s.afternoon].map((t,i)=>t?'<span>'+L(i?'afternoon':'morning')+' · حافلة '+esc(t.bus)+' · جولة '+esc(t.round)+(t.replacement?' · بديل':'')+'</span>':'').join('')+'</div>':'')+'</details>';
}
function deviceTools(){
 return '<div class="oa-tools">'+button(tr('فحص جاهزية الجهاز','Device readiness'),'checkDevice')+phone.modeLink()+'</div>';
}
function adminLinks(compact=false){
 const tabsAllowed=allowedTabs.filter(k=>['monitor','settings'].includes(k));
 if(!tabsAllowed.length)return '';
 const title=tr('لوحة الإدارة','Administration');
 return compact?button(icon('school')+'<span class="sr">'+title+'</span>','tab',tabsAllowed[0]):
   card('<h3>'+title+'</h3>'+tabsAllowed.map(k=>button(ui(tabs[k][0]),'tab',k)).join(''));
}
function saturdaySummary(sat){
 if(!(sat?.required>0))return '';
 const item=(label,n)=>'<div><dt>'+label+'</dt><dd>'+esc(n)+'</dd></div>';
 return '<section class="saturday-summary"><h3>'+tr('دوام السبت هذا الشهر','Saturday duty this month')+'</h3><dl>'+
   item(tr('المطلوب','Required'),sat.required)+
   item(tr('حضرت','Attended'),sat.punched+sat.attended)+
   item(tr('المتبقي','Remaining'),sat.missing)+'</dl></section>';
}
function compactBalances(view){
 const info=view.leaveInfo;
 const row=(title,value)=>'<div class="line"><span>'+esc(title)+'</span><b>'+esc(value)+'</b></div>';
 const lines=Object.entries(view.balance||{}).map(([key,b])=>{
   const total=b.opening+b.earned+b.carry+b.adjusted-b.expired;
   return row(leaveLabel(key),b.classification==='duty'?ui('مهمة رسمية'):b.open?tr('مفتوح','Open'):
     b.over==='unpaid'&&b.available===0?tr('مخصومة من الأجر','Unpaid'):b.available+tr(' متاح من ',' available of ')+total);
 }).join('');
 return '<div class="line"><h3>'+ui('أرصدتي')+'</h3>'+button(ui('التفاصيل'),'tab','account','more-balance')+'</div><section class="balance-lines">'+
   (lines||ui('لم تُحدّد أرصدة. راجع شؤون الموظفين.'))+
   (info?.fixed?row(ui('عطلك المرصودة'),info.fixed.planned+tr(' من ',' of ')+info.fixed.target):'')+
   (info?row(tr('مغادرات هذا الشهر','Departures this month'),info.usage.count+(info.limits.count?tr(' من ',' of ')+info.limits.count:'')):'')+
   (view.deducted>0?'<div class="deducted">'+row(ui('أيام مخصومة هذا الشهر'),view.deducted)+'</div>':'')+'</section>';
}
async function loadWeather(){
 const layer=root.querySelector('.sky .weather');
 if(!layer)return;
 try{
   const data=await api('weather');
   const names={clear:['مشمس','Clear'],cloudy:['غائم','Cloudy'],rain:['ماطر','Rain'],snow:['ثلج','Snow'],thunderstorm:['عاصفة رعدية','Thunderstorm'],fog:['ضباب','Fog'],dust:['غبار','Dust']};
   if(!layer.isConnected||!Object.prototype.hasOwnProperty.call(names,data?.kind)||!Number.isFinite(data.temp)||!Number.isFinite(data.at)||Math.abs(state.now-data.at)>7200)return;
   const kind=data.kind;
   root.querySelector('.weather-text').textContent=tr(...names[kind])+' '+Math.round(data.temp)+'°';
   layer.classList.add(kind);
   const count={clear:root.dataset.state==='wait'?18:1,cloudy:4,fog:6,dust:32}[kind]||36;
   layer.innerHTML=Array.from({length:count},(_,i)=>'<i style="--x:'+((11+i*37)%100)+'%;--y:'+((i*31+13)%92)+'%;--delay:-'+(i*0.37)+'s"></i>').join('');
 }catch{/* Optional decoration never enters the punch error path. */}
}
const purposes={personal:'مغادرة شخصية',medical:'موعد طبي',official:'مغادرة رسمية',outside:'مهمة خارجية مع عودة',late:'إذن تأخر',early:'انصراف مبكر'};
const purposeLabel=r=>ui(r.permitName||r.name||purposes[r.purpose]||r.purpose);
const parts={full:'يوم كامل',first:'النصف الأول',last:'النصف الثاني'};
const kinds={paid:'مدفوعة',unpaid:'غير مدفوعة',duty:'مهمة رسمية'};
function balances(data,e=''){
 return Object.entries(data).map(([k,b],i)=>card('<div class="line"><b>'+esc(leaveLabel(k))+'</b><span class="badge">'+(b.classification==='duty'?'مهمة رسمية':b.open?tr('رصيد مفتوح','Open'):b.over==='unpaid'&&b.available===0?tr('مخصومة من الأجر','Deducted from pay'):tr('متاح '+b.available+' يوم',b.available+' days available'))+'</span></div>'+
 '<p>'+tr('افتتاحي ','Opening ')+b.opening+' · '+tr('مكتسب ','Earned ')+b.earned+' · '+tr('مرحّل ','Carried over ')+b.carry+' · '+tr('منتهي ','Expired ')+b.expired+' · '+tr('تسويات ','Adjustments ')+b.adjusted+'</p><small>'+tr('محجوز ','Reserved ')+b.pending+' · '+tr('مستخدم ','Used ')+b.approved+(b.saturdayDeducted?' · '+tr('خصم السبت ','Saturday deduction ')+b.saturdayDeducted:'')+(b.converted?' · '+tr('منها مغادرات محوّلة ','Incl. converted departures ')+b.converted:'')+(b.unpaid?' · '+tr('أيام مخصومة ','Deducted days ')+b.unpaid:'')+'</small>'+
 (e&&!b.open&&b.classification!=='duty'?button('تسوية الرصيد','adjust',e+'|'+i):''))).join('')||'<p>لم تُحدّد أرصدة. راجع شؤون الموظفين.</p>';
}
function transportBoard(){
 if(!has('transport'))return '';
 const trips=report.board||[];
 return '<details open><summary>مرافقات الجولات · '+trips.length+'</summary><p>تعديلات الدوام فقط · لا تغيّر سجلات النقل.</p>'+button('سجل الجولات الشهري','rounds')+
 trips.map(t=>card('<div class="line"><b>حافلة '+esc(t.bus)+' · '+L(t.direction)+' · جولة '+esc(t.round)+'</b><span class="badge">'+esc(t.status)+'</span></div><p>'+esc(t.name)+(t.driver?' · السائق '+esc(t.driver):'')+(t.replacement?' · بديل':'')+(t.source==='manual'?' · يدوي':'')+' · '+tr('المقرر ','Scheduled ')+esc(t.clock)+' · '+tr('الفعلي ','Actual ')+time(t.actual)+(t.actual?' · الفرق '+t.variance+' د':'')+'</p>'+
 (t.segments?'<p>المرافقة '+dur(t.segments.morning+t.segments.afternoon)+' · '+tr('المدرسة ','School ')+dur(t.segments.campus)+'</p>':'<p>مدة المرافقة الفعلية غير مؤكدة</p>')+
 (date<=state.today?button((t.direction==='morning'?'تأكيد الوصول للمدرسة':'تأكيد مغادرة المدرسة')+(t.confirmed?' · '+time(t.confirmed):''),'milestone',t.id):'')+
 (!t.actual&&date>=state.today?button('استبدال اليوم','replace',t.id)+button('إلغاء اليوم','cancel',t.id)+(t.series?button('إلغاء بقية التكرار','cancelSeries',t.id):''):''))).join('')+'</details>';
}
async function tripForm(e,manual){
 const list=manual?[]:await api(query('trips',{day:date}));
 if(!manual&&!list.length)throw Error('لا توجد جولات منشورة متاحة. يمكن اختيار التكليف اليدوي بشكل مستقل.');
 const picker=manual?input('مرجع محلي ثابت','local','text','','pattern="[A-Za-z0-9_-]{1,50}"')+input('رقم الحافلة','bus')+input('رقم الجولة','round','number',1,'min="1"')+choose('الاتجاه','direction',['morning','afternoon']):
 selectField('الجولة المنشورة','choice',list.map((t,i)=>[i,L(t.direction)+' · حافلة '+t.bus+' · جولة '+t.round+' · '+t.companion]),0);
 const weekdays=['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'].map((n,i)=>'<label><input type="checkbox" name="weekday" value="'+i+'" '+(i<5?'checked':'')+'>'+n+'</label>').join('');
 sheet('تكليف مرافقة · '+date,'<p>لأغراض الدوام فقط. تُستثنى أيام الراحة عند التكرار.</p>'+picker+
 input('وقت الصعود أو الوصول للمنزل','clock','time')+input('هامش التسجيل بالدقائق','window','number',30,'min="1" max="240"')+
 input('آخر يوم · اترك نفس التاريخ ليوم واحد','until','date',date,'min="'+date+'"')+'<div class="days">'+weekdays+'</div>',async (data,form)=>{
 const trip=manual?{source:'manual',trip:'local-'+data.local}:list[data.choice];
 const result=await api('trip',{employee:e,day:date,...data,...trip,weekdays:form.getAll('weekday').map(Number)});
 return 'تم تكليف '+result.count+' يوم · المستثنى '+result.skipped.length;
 });
}
async function attach(file){
 if(!file?.size)return '';
 if(file.size>2097152)throw Error('الحد الأقصى للصورة 2 ميغابايت');
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(Error('تعذر قراءة الصورة'));
  reader.readAsDataURL(file);
 });
}
let queueStatus='pending',queueType='all',queueOrder='oldest';
const queueStates={pending:'قيد المراجعة',approved:'معتمدة',rejected:'مرفوضة',closed:'ملغاة ومسحوبة',all:'الكل'};
const queueActions={approved:'اعتماد',rejected:'رفض',recommended:'توصية',cancelled:'إلغاء الاعتماد'};
const inQueueState=(r,k)=>k==='all'||(k==='closed'?['cancelled','withdrawn'].includes(r.status):r.status===k);
function queueControls(){
 const tabs=Object.entries(queueStates).map(([key,title])=>{
   const count=report.queue.filter(r=>inQueueState(r,key)).length;
   return button(title+' <b>'+count+'</b>','queueStatus',key,key===queueStatus?'selected':'');
 }).join('');
 return '<div class="q-tabs" role="group" aria-label="حالة الطلب">'+tabs+'</div>'+
   '<div class="q-tools"><label><span class="sr">بحث</span><input type="search" id="oafilter" placeholder="اسم الموظف، رقمه أو رقم الطلب" value="'+esc(search)+'"></label>'+
   selectField('<span class="sr">نوع الطلب</span>','queueType',[['all','كل الأنواع'],...['correction','leave','permission','overtime','objection'].map(k=>[k,L(k)])],queueType)+
   selectField('<span class="sr">ترتيب التاريخ</span>','queueOrder',[['oldest','الأقدم أولاً'],['newest','الأحدث أولاً']],queueOrder)+
   button('طباعة','print')+'</div><div id="queueMessage" role="status"></div>';
}
function queueGroups(items){
 const q=normalizeName(search.trim()).replace(/^#/,'');
 const groups=new Map(),direction=queueOrder==='oldest'?1:-1;
 const compare=(a,b)=>direction*(a.day.localeCompare(b.day)||Number(a.stamp)-Number(b.stamp)||Number(a.id)-Number(b.id));
 for(const r of items){
   if(!inQueueState(r,queueStatus)||(queueType!=='all'&&queueType!==r.type))continue;
   if(q&&!normalizeName([r.name,r.eid,r.id].join(' ')).includes(q))continue;
   if(!groups.has(r.eid))groups.set(r.eid,[]);
   groups.get(r.eid).push(r);
 }
 return [...groups.values()].map(rows=>rows.sort(compare)).sort((a,b)=>compare(a[0],b[0]));
}
function effectLine(x){
 return x?'<small><b>'+tr('متوقع أن تتحول إلى ','Expected to convert to ')+dayUnits(x.units)+' '+esc(x.name)+(x.unpaid?' · '+tr('مخصومة من الأجر','deducted from pay'):'')+'</b></small>':'';
}
function requestInfo(r){
 if(r.type==='leave')return esc(leaveLabel(r.category))+' · '+esc(parts[r.part||'full'])+
   (r.classification&&!(r.over&&r.over===(r.units??1))?' · '+esc(kinds[r.classification]):'')+(r.over?' · <b>'+tr('مخصوم ','Deducted ')+dayUnits(r.over)+'</b>':'')+
   (r.batch&&r.from!==r.until?'<small><bdi>'+esc(r.from)+' – '+esc(r.until)+'</bdi></small>':'');
 if(r.type==='permission')return esc(purposeLabel(r))+' <bdi dir="ltr">'+time(r.start)+' – '+time(r.finish)+'</bdi>'+effectLine(r.effect);
 if(r.type==='objection')return 'مراجعة كشف الدوام · لا يغيّر القرار الحركات تلقائياً';
 if(r.type==='correction')return L(r.key.split('-')[1])+' <bdi dir="ltr">'+time(r.effective)+'</bdi><small>'+(r.proof?'محاولة #'+esc(r.proof.ref)+' · '+time(r.proof.stamp)+' · '+L(r.proof.outcome)+(r.proof.accuracy?' · '+esc(r.proof.accuracy)+' م':''):'لا توجد محاولة مطابقة خلال 30 دقيقة')+'</small>';
 return esc(r.minutes)+' دقيقة';
}
function requestRow(r){
 const pending=r.status==='pending',needs=pending&&r.recommend&&!r.recommendation;
 const color=pending?'amber':r.status==='approved'?'green':r.status==='rejected'?'red':'';
 const key=r.eid+'|'+r.id;
 const history=(r.history||[]).map(h=>'<div>'+L(h.status)+' · '+new Date(h.stamp*1000).toLocaleDateString(dateLocale)+' · '+esc(h.reason)+'</div>').join('');
 const range=r.batch&&r.from!==r.until&&r.actions?.length?selectField('<span class="sr">نطاق القرار</span>','requestRange',[['one','هذا اليوم'],['all','كل الأيام بنفس الحالة']], 'one'):'';
 const actions=(r.actions||[]).map(status=>button(queueActions[status],'queueDecide',key+'|'+status,'q-'+status)).join('');
 return '<tr data-request="'+esc(r.id)+'"><td class="q-date"><bdi dir="ltr">'+esc(r.day)+'</bdi><small><bdi>#'+esc(r.id)+'</bdi></small></td>'+
   '<td class="q-type">'+L(r.type)+'</td><td class="q-info">'+requestInfo(r)+'</td>'+
   '<td class="q-reason">'+(esc(r.reason)||'—')+(r.evidence?button('الوثيقة','evidence',key):'')+
   (history?'<details><summary>سجل القرارات</summary>'+history+'</details>':'')+'</td>'+
   '<td class="q-status"><span class="pill '+color+'">'+(needs?'بانتظار التوصية':L(r.status))+'</span>'+
   (pending&&r.deadline&&r.deadline<state.now?'<small class="urgent">تجاوز مهلة المراجعة</small>':'')+'</td>'+
   '<td class="q-action">'+range+'<div class="q-buttons">'+actions+'</div></td></tr>';
}
function renderQueue(target,printing){
 const groups=queueGroups(report.queue),total=groups.length,pages=Math.ceil(total/pageSize);
 sheetPage=Math.min(sheetPage,Math.max(0,pages-1));
 const start=printing?0:sheetPage*pageSize,shown=printing?groups:groups.slice(start,start+pageSize);
 const count=groups.reduce((n,rows)=>n+rows.length,0);
 const filtered=search||queueType!=='all'||queueStatus!=='pending'||queueOrder!=='oldest';
 const caption=queueStatus==='pending'?'المعلّقة من جميع التواريخ':queueStatus==='all'?'المعلّقة من كل التواريخ وبقية طلبات '+date:'طلبات '+date;
 const info='<div class="mbar minfo"><span role="status">'+count+' طلب · '+total+' موظف</span>'+esc(caption)+
   (filtered?button('مسح الفلاتر','resetList'):'')+'</div>';
 const rows=shown.map(group=>{
   const r=group[0];
   return '<tbody><tr class="q-person"><th colspan="6" scope="rowgroup">'+esc(r.name)+' <small>رقم الموظف <bdi>'+esc(r.eid)+'</bdi></small><span>'+group.length+' طلب</span></th></tr>'+
     group.map(requestRow).join('')+'</tbody>';
 }).join('');
 const table='<table class="q-table"><caption class="sr">طلبات الموظفين حسب التاريخ</caption><thead><tr>'+
   ['التاريخ والرقم','النوع','التفاصيل','السبب','الحالة','الإجراء'].map(t=>'<th scope="col">'+t+'</th>').join('')+'</tr></thead>'+rows+'</table>';
 const pager=pages>1&&!printing?'<div class="mpages">'+(start?button('السابق','turn',sheetPage-1):'')+' صفحة '+(sheetPage+1)+' من '+pages+
   (sheetPage+1<pages?button('التالي','turn',sheetPage+1):'')+'</div>':'';
 target.innerHTML=info+(total?table:'<p class="mempty">'+(filtered?'لا توجد طلبات مطابقة.':'لا توجد طلبات معلّقة.')+'</p>')+pager;
 root.querySelectorAll('[data-op=queueStatus]').forEach(b=>{
   b.classList.toggle('selected',b.dataset.value===queueStatus);
   b.setAttribute('aria-pressed',String(b.dataset.value===queueStatus));
 });
}
function queueMessage(text,failed=false){
 const el=root.querySelector('#queueMessage');
 if(!el)return;
 el.className=failed?'oa-failed':'oa-confirm';
 el.textContent=text;
}
async function queueDecision(b,e,ref,status){
 const r=report.queue.find(x=>String(x.id)===ref&&String(x.eid)===e);
 if(!r?.actions?.includes(status))return;
 const cell=b.closest('td'),range=cell.querySelector('[name=requestRange]')?.value||'one';
 const context=esc(r.name)+' · <bdi>#'+esc(ref)+'</bdi> · '+esc(r.day)+(range==='all'?' · جميع الأيام بنفس الحالة':'');
 function readReason(field){
   const reason=field.value.trim();
   field.setCustomValidity(reason?'':'يرجى كتابة السبب');
   field.oninput=()=>field.setCustomValidity('');
   if(!reason)field.reportValidity();
   return reason;
 }
 async function save(reason,dialog){
   const payload={employee:e,ref,status,range,reason};
   let result;
   try{result=await api('decide',payload);}
   catch(err){
     if(dialog)throw err;
     queueMessage('لم يُحفظ القرار للطلب #'+ref+' · '+err.message,true);
     return;
   }
   if(dialog)dialog.close();
   const message='تم '+queueActions[status]+' الطلب #'+ref+' · '+r.name+(Array.isArray(result)?' · '+result.length+' أيام':'');
   try{
     await refreshMonitor();
     root.querySelector('.body').innerHTML=monitor();renderList();
     queueMessage(message);
   }catch{
     cell.querySelectorAll('button,select').forEach(el=>el.disabled=true);
     queueMessage(message+' · تعذّر تحديث القائمة، اضغط تحديث.',true);
   }
 }
 if(status==='rejected'){
   const dialog=document.createElement('dialog');
   dialog.innerHTML='<form><h2>رفض الطلب</h2><p>'+context+'</p><label>سبب الرفض<textarea name="reason" required rows="3"></textarea></label><button class="save">تأكيد الرفض</button>'+button('رجوع','dismiss')+'</form>';
   root.append(dialog);dialog.onclose=()=>dialog.remove();openDialog(dialog);
   dialog.querySelector('form').onsubmit=ev=>{
     ev.preventDefault();
     const reason=readReason(ev.target.elements.reason);
     if(reason)run(()=>save(reason,dialog));
   };
   return;
 }
 if(status==='cancelled'){
   let form=cell.querySelector('form');
   if(!form){
     form=document.createElement('form');
     form.innerHTML='<input required aria-label="سبب الإلغاء" placeholder="سبب الإلغاء"><button type="submit">تأكيد</button>'+button('رجوع','queueBack');
     cell.append(form);cell.querySelector('.q-buttons').hidden=true;
     const scope=cell.querySelector('select');if(scope)scope.disabled=true;
     form.onsubmit=ev=>{ev.preventDefault();const reason=readReason(form.querySelector('input'));if(reason)run(()=>save(reason));};
   }
   form.querySelector('input').focus();return;
 }
 return save(queueActions[status]+' من قائمة الطلبات');
}

function req(r){
 const key=state.person.eid+'|'+r.id;
 const needs=r.recommend&&!r.recommendation;
 const pending=r.status==='pending';
 const decision=(k,title)=>button(title,'decision',key+'|'+k+(r.batch&&r.from!==r.until?'|range':''));
 return card('<div class="line"><b>'+esc(r.name)+' '+L(r.type)+' '+esc(r.category?r.categoryName||leaveLabel(r.category):r.type==='permission'?purposeLabel(r):'')+'</b><span class="pill '+(pending?'amber':r.status==='approved'?'green':r.status==='rejected'?'red':'')+'">'+(pending&&needs?'بانتظار التوصية':L(r.status))+'</span></div>'+
 '<p>#'+esc(r.id)+' · '+esc(r.day)+' · '+(r.type==='leave'?(r.batch&&r.from!==r.until?'('+esc(r.from)+' — '+esc(r.until)+') ':'')+esc(parts[r.part||'full'])+' · '+(r.over&&r.over===(r.units??1)?'':esc(kinds[r.classification]||''))+(r.over?' · '+tr('مخصوم من الأجر ','Deducted from pay ')+dayUnits(r.over):''):r.key?L(r.key.split('-')[1])+' '+time(r.effective):r.start?time(r.start)+' – '+time(r.finish)+effectLine(r.effect):esc(r.minutes))+'</p>'+
 (pending&&r.deadline<state.now?'<strong class="urgent">تجاوز مهلة المراجعة</strong>':'')+
 '<p>'+esc(r.reason)+'</p>'+(r.evidence?button('تنزيل الوثيقة','evidence',key):'')+
 (r.history||[]).map(h=>'<p>'+L(h.status)+' · '+new Date(h.stamp*1000).toLocaleDateString(dateLocale)+' · '+esc(h.reason)+'</p>').join('')+
 (pending?decision('withdrawn','سحب'):''));
}
const datePicker=()=>'<input aria-label="التاريخ" type="date" id="oadate" value="'+esc(date)+'">';
function month(rows){
 if(!rows.length)return '';
 const total=k=>dur(rows.reduce((t,r)=>t+r[k],0));
 return card('<b>ملخص الشهر</b><p>أيام الدوام '+rows.filter(r=>r.slots.length&&!r.leave&&!r.excluded).length+' · أيام العمل المسجلة '+rows.filter(r=>r.worked).length+' · إجازة '+rows.filter(r=>r.leave&&!r.closure&&!r.excluded).length+'</p><p>'+tr('العمل ','Worked ')+total('worked')+' · '+tr('بعد السماح ','After grace period ')+total('beyond')+' · '+tr('إضافي معتمد ','Approved overtime ')+total('approved')+'</p>'+employee.matrix(rows,page==='history'?state.requests:[],status))+
 rows.map(r=>'<div id="oa-'+r.d+'">'+card(summary(r))+'</div>').join('');
}
let operations,inboxFilter='all';
let area='today', search='', kind='all', sheetPage=0;
const pageSize=12;
function clearFilters(){queueStatus='pending';queueType='all';queueOrder='oldest';issueVersion='all';issueFilter='all';search='';kind='all';sheetPage=0;}
const reportTypes={all:'كل الحالات',attention:'تحتاج متابعة',exit:'خروج غير مسجّل',present:'سجّل الحضور',missing:'دخول غير مسجّل',late:'تأخر بعد السماح',leave:'إجازة',open:'دوام جارٍ',pending:'طلبات معلّقة',conflict:'تعارض التكليف',extra:'وقت إضافي',none:'بلا جدول'};
function flags(r){
 const due=r.credited||r.leave?[]:r.slots.filter(s=>(!r.excluded||s.in)&&(s.authorizedStart||s.start)<=report.cutoff);
 const missing=!r.calendar?.saturday&&!r.absence&&due.some(s=>!s.in);
 const exit=!r.excluded&&!r.credited&&r.slots.some(s=>s.in&&!s.out&&(s.authorizedFinish||s.finish)<report.cutoff);
 return {attention:!r.excluded&&(r.status==='gap'||missing||exit||r.conflict||r.pending>0),exit,present:!!due[0]?.in&&due[0].in<=report.cutoff,missing,late:r.beyond>0,leave:r.leave,
 open:r.slots.some(s=>s.in&&!s.out),pending:r.pending>0,conflict:r.conflict,extra:r.extra>0,none:!r.slots.length&&!r.leave};
}
function dayLabel(r){
 const f=flags(r);
 if(r.excluded||r.credited)return ['green',dayTypes[r.status]];
 if(r.calendar?.notice==='outage')return ['amber','عطل تقني · راجع التسجيل'];
 if(r.absence)return ['red',verdictNames[r.absence]];
 if(f.conflict)return ['red','تعارض'];
 if(r.status==='duty'||r.status==='away')return ['purple',dayTypes[r.status]];
 if(f.none&&r.status)return [r.status==='gap'?'amber':'',dayTypes[r.status]];
 if(f.leave)return ['purple','إجازة'];
 if(f.none)return ['','بلا جدول'];
 if(f.missing)return ['red','دخول غير مسجّل'];
 if(f.exit)return ['amber','خروج غير مسجّل'];
 if(f.pending&&kind==='attention')return ['amber','طلب معلّق'];
 if(f.late)return ['amber','متأخر'];
 if(f.open)return ['green','على رأس العمل'];
 if(r.slots.some(s=>!s.in))return ['','بانتظار الدوام'];
 return ['green','مكتمل'];
}
let issueFilter='all';
const issueTitles={
 clockLimit:'فرق الساعة يتجاوز الحد',unstableClock:'تعذّر تأكيد فرق الساعة',oldFix:'قراءة موقع قديمة',futureFix:'وقت القراءة يسبق الخادم',badTime:'طابع زمني غير صالح',clockAhead:'ساعة الجهاز متقدمة على الأرجح',clockBehind:'ساعة الجهاز متأخرة على الأرجح',missingFix:'لم تصل قراءة موقع',malformed:'بيانات موقع غير مكتملة',
 opened:'فتح دوامي',pending:'طلب اعتماد المتصفح',approved:'تمت مطابقة الرمز واعتماد المتصفح',rejected:'رُفض طلب الاعتماد',suspended:'أُوقف المتصفح',revoked:'أُلغي الاعتماد',
 codeMismatch:'رمز المطابقة غير صحيح',codeFormat:'صيغة الرمز غير صحيحة',accountChanged:'تغيّر حساب الموظف',enrollLimit:'تجاوز حد طلبات الاعتماد',
 browserInUse:'المتصفح مرتبط بحساب آخر',cookieMissing:'لم يتعرّف النظام على المتصفح',storageBlocked:'تعذّر حفظ ملف الاعتماد',unrecognized:'محاولة من متصفح غير معتمد',
 network:'انقطع الاتصال حسب إفادة الجهاز',started:'بدء محاولة التسجيل',unfinished:'لم تصل نتيجة التحقق في المهلة',
 expiredAttempt:'انتهت مهلة التحقق',throttled:'محاولات متقاربة',window:'الحركة غير متاحة',changed:'تغيّر التكليف',
 denied:'رُفض إذن الموقع',unavailable:'الموقع غير متاح',timeout:'انتهت مهلة تحديد الموقع',unsupported:'المتصفح لا يدعم الموقع',
 inaccurate:'دقة غير كافية',boundary:'قرب حدود المدرسة',outside:'خارج نطاق المدرسة',invalid:'قراءة غير صالحة',stale:'توقيت القراءة غير صالح',
 inside:'تم التسجيل',escort:'تم تسجيل إقرار المرافقة'
};
const categories={code:'مطابقة الرمز',location:'الموقع',browser:'المتصفح',other:'الاتصال والتسجيل',resolved:'تم الحل'};
function categoryOf(p){
 if(p.resolved)return 'resolved';
 if(['codeMismatch','codeFormat','accountChanged','enrollLimit'].includes(p.reason))return 'code';
 if(['browserInUse','cookieMissing','storageBlocked','unrecognized'].includes(p.reason))return 'browser';
 if(['denied','unavailable','timeout','unsupported','inaccurate','boundary','outside','invalid','stale'].includes(p.reason))return 'location';
 return 'other';
}
let issueVersion='all';
const releaseName=v=>v==='unknown'?'إصدار غير موثّق':v==='all'?'كل الإصدارات':v;
const matchesVersion=p=>issueVersion==='all'||(p.release||'unknown')===issueVersion;
const matchesIssue=p=>matchesVersion(p)&&(issueFilter==='all'||categoryOf(p)===issueFilter);
const reasonName=k=>issueTitles[k]||k;
function diagnosticLine(event){
 const m=event.metrics;
 if(!m)return '';
 const seconds=ms=>Math.round(ms/10)/100+' ث';
 const parts=['المتصفح معتمد عند التحقق'];
 if(event.reason==='denied')parts.push('إذن الموقع مرفوض');
 else if(m.accuracy!=null)parts.push('وصلت قراءة موقع');
 else parts.push('إذن الموقع غير مؤكد');
 if(m.accuracy!=null)parts.push('الدقة '+m.accuracy+' م');
 if(m.limit!=null)parts.push('المطلوب ≤ '+m.limit+' م');
 if(m.ageMs!=null)parts.push(m.ageMs<0?'القراءة تسبق الخادم بـ '+seconds(-m.ageMs):'عمر القراءة '+seconds(m.ageMs));
 if(m.clockDeltaMs!=null)parts.push('فرق ساعة الجهاز التقريبي '+(m.clockDeltaMs>0?'+':'')+seconds(m.clockDeltaMs));
 if(m.tolerance!=null)parts.push('حد فرق الساعة ±'+m.tolerance+' ث');
 if(m.appliedMs!=null)parts.push('فرق الساعة المعوّض '+seconds(m.appliedMs),'عمر القراءة بعد التعويض '+seconds(m.adjustedAgeMs));
 else if(m.clockIssue)parts.push('لم يُطبّق تعويض الساعة');
 if(m.rttMs!=null)parts.push('زمن الاتصال '+m.rttMs+' مللي ثانية'+(m.rttMs>4000?' · تقدير الساعة غير موثوق':''));
 if(m.sampleMs!=null)parts.push('تحديد الموقع '+seconds(m.sampleMs));
 if(m.rounds)parts.push('جولات تحديد الموقع '+m.rounds);
 if(m.retries?.length)parts.push('سبب الإعادة '+m.retries.map(reasonName).join('، '));
 return parts.length?'<small class="oa-readings">'+esc(parts.join(' · '))+'</small>':'';
}
function punchOverview(all){
 const groups=report.punchStats||{};
 const versions=[...new Set(['all',...Object.keys(groups),...all.map(p=>p.release||'unknown')])];
 if(!versions.includes(issueVersion))issueVersion='all';
 const picker='<div class="line"><h3>أداء التسجيل</h3>'+selectField('إصدار دوامي','issueVersion',versions.map(k=>[k,releaseName(k)]),issueVersion)+'</div>';
 const stats=groups[issueVersion];
 if(!stats)return picker+'<p>لا توجد محاولات تسجيل لهذا الإصدار في اليوم المحدد.</p>';
 const pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—';
 const mean=n=>stats.completed?(n/stats.completed).toFixed(1):'—';
 const count=stats.employees-stats.firstPending;
 const numbers=[
  ['موظفون حاولوا التسجيل',stats.employees,stats.attempts+' محاولة · '+stats.pending+' قيد التحقق'],
  ['نجاح أول محاولة للموظف',pct(stats.firstSuccess,count),stats.firstSuccess+' من '+count+' موظفاً'],
  ['محاولات حتى النجاح',mean(stats.triesToSuccess),'متوسط لكل حركة ناجحة'],
  ['متوسط زمن النجاح',mean(stats.secondsToSuccess)+' ث',stats.completed+' حركات ناجحة'],
  ['نجاح بعد إعادة تلقائية',stats.recovered,'دون ضغطة إضافية']
 ];
 const summary='<div class="oa-numbers">'+numbers.map(([title,value,note])=>'<div>'+title+'<strong dir="ltr">'+value+'</strong><small>'+note+'</small></div>').join('')+'</div>';
 function chart(title,entries,scale){
   const max=scale||Math.max(1,...entries.map(x=>x[2]));
   return '<div><b>'+title+'</b>'+(entries.map(([label,value,n])=>'<div class="oa-meter"><span>'+esc(label)+'</span><bdi dir="ltr">'+esc(value)+'</bdi><progress max="'+max+'" value="'+n+'"></progress></div>').join('')||'<p>لا توجد بيانات</p>')+'</div>';
 }
 const devices=Object.entries(stats.devices).map(([os,x])=>[({Other:'أخرى',Unknown:'غير معروف'})[os]||os,pct(x.success,x.total)+' · '+x.success+'/'+x.total,100*x.success/x.total]);
 const causes=Object.entries(stats.reasons).sort((a,b)=>b[1]-a[1]).map(([k,n])=>[reasonName(k),n,n]);
 const hours=Object.entries(stats.hours).sort().map(([h,n])=>[h,n,n]);
 return picker+summary+'<div class="oa-charts">'+chart('نجاح محاولات الموقع حسب النظام',devices,100)+chart('أسباب تعثّر محاولات الموقع',causes)+chart('تعثّر التسجيل حسب الساعة · عمّان',hours)+'</div>'+
  '<p class="oa-log-note">تشمل الإخفاقات المحاولات التي نجحت بعدها حركة لاحقة. تُستبعد المحاولات الجارية من نسب النجاح. جولات تحديد الموقع ضمن الضغطة الواحدة لا تُحسب كمحاولات مستقلة.</p>';
}
function issueMetrics(){
 const events=(report.issues||[]).flatMap(u=>u.problems);
 const overview=punchOverview(events);
 const all=events.filter(matchesVersion);
 return '<section class="oa-overview">'+overview+'</section><h3>المشاكل التقنية حسب الحالة</h3><div class="oa-issue-metrics">'+Object.entries(categories).map(([key,title])=>
  button('<b>'+all.filter(p=>categoryOf(p)===key).length+'</b>'+title,'issueFilter',key,issueFilter===key?'selected':'')
 ).join('')+'</div><p class="oa-log-note">الأعداد تُمثّل المحاولات المتعثرة في التاريخ المحدد. اختر فئة للتصفية. وقت المحاولة للمراجعة ولا يغيّر وقت الحضور.</p>';
}
function issueEvent(event,expanded=false){
 const [index,movement]=event.key?event.key.split('-'):[];
 const heading=movement?'الفترة '+(Number(index)+1)+' · '+L(movement)+' · ':'';
 const meta=[event.os&&[event.os,event.osMajor].filter(Boolean).join(' '),event.agent==='Embedded'?'داخل تطبيق':event.agent,releaseName(event.release||'unknown'),event.interface?(event.interface==='lite'?'مبسّط':'كامل'):'',event.ref?'#'+event.ref:''].filter(Boolean);
 return '<span><b>'+heading+esc(reasonName(event.metrics?.detail||event.reason))+'</b>'+
   (meta.length?'<small>'+esc(meta.join(' · '))+'</small>':'')+
   (expanded?diagnosticLine(event):'')+(event.day&&event.day!==date?'<small>'+esc(event.day)+'</small>':'')+
   (event.reported?'<small>وقت الجهاز غير المؤكد '+time(event.reported)+'</small>':'')+'</span>';
}
function issueCard(u){
 const filtered=u.problems.filter(matchesIssue);
 const open=u.problems.filter(p=>matchesVersion(p)&&!p.resolved).length;
 const latest=filtered.filter(p=>!p.resolved).pop()||filtered[filtered.length-1]||u.problems[u.problems.length-1];
 const category=categoryOf(latest);
 const tip=category==='location'?phone.help(latest.reason,latest.metrics?.accuracy,latest.metrics?.limit,latest.metrics?.detail):category==='code'?'تحقق من الحساب وطابق رقم الطلب قبل إدخال الرمز على الجهاز المعتمد للإدارة.':
   category==='browser'?'افتح دوامي في المتصفح الأصلي وراجع فحص جاهزية الجهاز.':
   category==='resolved'?'نجحت العملية لاحقاً. راجع وقت المحاولة الأولى عند تقييم التأخر.':'راجع الاتصال ونافذة التسجيل وسجل الحركات قبل طلب التصحيح.';
 const attempts=new Map();
 for(const p of u.problems)if(p.first)attempts.set(p.key,p.first);
 const times=[...attempts].map(([key,first])=>{
   const [index,movement]=key.split('-'),success=u.timeline.find(e=>e.key===key&&['inside','escort'].includes(e.reason));
   const recorded=success&&u.timeline.find(e=>e.reason==='started'&&e.ref===success.ref);
   return '<div class="oa-first"><b>الفترة '+(Number(index)+1)+' · '+L(movement)+'</b><div>أول محاولة على الخادم <bdi>'+time(first)+'</bdi> · '+(recorded?'وقت التسجيل <bdi>'+time(recorded.stamp)+'</bdi>':'لم تنجح حركة التسجيل')+'</div></div>';
 }).join('');
 return '<details class="oa-case"><summary><span>'+esc(u.name)+' · '+esc(u.eid)+'</span><span class="oa-phase '+(open?'attention':'active')+'">'+(open?(open>1?'متكررة · ':'تحتاج متابعة · ')+open:'تم الحل')+'</span>'+
  '<div class="oa-entry"><bdi>'+time(latest.stamp)+'</bdi>'+issueEvent(latest)+'</div></summary>'+
  times+'<p>'+esc(tip)+'</p><h3>تسلسل الأحداث لكل الإصدارات · '+u.problems.length+' حالات تعثّر</h3><ol>'+
  u.timeline.map(e=>'<li class="oa-entry '+(e.failure?'oa-warning':'')+'"><bdi>'+time(e.stamp)+'</bdi>'+issueEvent(e,true)+'</li>').join('')+'</ol></details>';
}

function monitor(){
 const {staff,devices,queue,board=[]}=report;
 const urgent=board.filter(t=>['بديل مطلوب','تسجيل مفقود','تعارض التكليف'].includes(t.status)).length;
 operations=window.OlamaMonitor({report,date,button,esc,tr,has,flags,dayLabel,dur,time,L,requestRow,itemHtml,verdictNames,normalizeName,dayTypes});
 const links=[
 ['today','اليوم',has('view')],
 ['inbox','بانتظار قرارك',has('review')||has('leave')||has('overtime')||has('manage_browsers')||has('audit'),operations.count],
 ['profiles','الموظفون',has('view')],['month','اعتماد الشهر',has('view')],
 ['staff',has('view')?'السجل اليومي':has('final_reports')?'الكشوف الشهرية':'الموظفون',has('view')||has('final_reports')||has('transport')],
 ['queue','الطلبات',has('review')||has('leave')||has('overtime'),queue.filter(r=>r.status==='pending').length],
 ['devices','الأجهزة',has('manage_browsers'),devices.filter(b=>b.status==='pending').length],
 ['board','الجولات',has('transport'),urgent],
 ['accounts','أرصدة الإجازات',has('leave')],['verdicts','الغياب والتجاوز',has('leave')],['finance','تقرير الإجازات والمغادرات',has('leave')||has('final_reports')],
 ['morning','التقرير الصباحي',has('view')],['issues','سجل المشاكل التقنية',has('audit'),(report.issues||[]).filter(u=>u.open).length],['audit','التدقيق',has('audit')]
 ].filter(x=>x[2]);
 if(!links.some(x=>x[0]===area)){area=links[0][0];clearFilters();}
 const family={board:'today',morning:'today',devices:'inbox',queue:'inbox',verdicts:'inbox',accounts:'profiles',finance:'month',issues:'staff',audit:'staff'};
 const parent=id=>links.some(l=>l[0]===family[id])?family[id]:id;
 const primary=links.filter(([id])=>parent(id)===id);
 const secondary=links.filter(([id])=>parent(id)===parent(area));
 const nav=(items,active)=>items.map(([id,label,,n])=>button(label+(n?' <span>'+n+'</span>':''),'area',id,id===active?'current':'')).join('');
 const heading=links.find(([id])=>id===area)[1];
 const daily=area==='staff'&&has('view');
 const counts=daily?staff.map(u=>flags(u.row)):[];
 const rate=report.due?Math.round(report.arrived*100/report.due):null;
 const metrics=[['present','سجّل الحضور','green'],['missing','دخول غير مسجّل','red'],['late','تأخر بعد السماح','amber'],['leave','إجازة','purple']];
 return `<div class="oa-ops">${sidebar('<div class="mlinks">'+nav(primary,parent(area))+'</div>')}
 <div class="monitor oa-content"><div class="mbar"><h2>${heading}</h2><div class="mtools">${datePicker()}${button('تحديث','reload')}</div></div>
 <div>${secondary.length>1?'<div class="oa-sub">'+nav(secondary,area)+'</div>':''}${urgent&&has('transport')&&area!=='board'?button('جولات تحتاج إلى متابعة فورية · '+urgent,'area','board','urgent'):''}
 ${daily?`<div class="mstats"><div class="mrate"><span>نسبة الحضور</span><strong>${rate===null?'—':rate+'%'}</strong><progress max="100" value="${rate||0}"></progress><small>${rate===null?'لا يوجد دوام مستحق':report.arrived+tr(' من أصل ',' of ')+report.due+tr(' حتى الآن',' so far')}</small></div>${metrics.map(([id,label,color])=>button('<span>'+label+'</span><strong>'+counts.filter(f=>f[id]).length+'</strong><small>عرض الأسماء ←</small>','metric',id,color)).join('')}</div>`:''}
 ${area==='issues'?issueMetrics():''}
 <div class="mpanel${area==='queue'?' q-panel':''}">${area==='queue'?queueControls():`<div class="mbar">
 ${area==='board'?'':`<input type="search" id="oafilter" aria-label="بحث بالاسم أو الرقم" placeholder="${area==='morning'?'بحث بالاسم':'بحث بالاسم أو الرقم'}" value="${esc(search)}">`}
 ${daily?selectField('<span class="sr">الحالة</span>','reportType',Object.entries(reportTypes),kind)+button('تحتاج متابعة · '+counts.filter(f=>f.attention).length,'metric','attention','attention'):''}
 <div class="mtools">${button('طباعة','print')}${area==='staff'&&has('export')&&(has('view')||has('final_reports'))?button('تصدير CSV','export'):''}</div></div>`}
 <div id="mresults"></div></div></div></div></div>`;
}
const normalizeName=v=>String(v).replace(/[أإآ]/g,'ا').replace(/[ً-ْـ]/g,'').replace(/[٠-٩]/g,d=>d.charCodeAt(0)-1632).toLowerCase();
function filteredItems(){
 const q=normalizeName(search.trim());
 const items=area==='morning'?Object.entries(report.morning||{}).flatMap(([group,names])=>names.map(name=>({name,group}))):report[area]||[];
 return items.filter(u=>(!q||normalizeName([u.name,u.eid,u.actor,u.kind,u.status&&L(u.status)].join(' ')).includes(q))&&
 (area!=='issues'||u.problems.some(matchesIssue))&&(kind==='all'||(u.row&&flags(u.row)[kind])));
}
function staffTable(items){
 const daily=has('view');
 const historyByStaff=new Map((report.issues||[]).map(u=>[u.eid,u]));
 const headers=daily?['الموظف','الدوام المقرر','الدخول','الخروج','الحالة']:['الموظف',...(has('final_reports')?['العمل','العجز','الإضافي المعتمد']:[])];
 return `<table><thead><tr>${headers.map(h=>'<th>'+h+'</th>').join('')}<th><span class="sr">التفاصيل</span></th></tr></thead>
 <tbody>${items.map(u=>{
 const r=u.row,t=u.totals;
 let cells='';
 if(r){
 const [color,label]=dayLabel(r);
 const problems=historyByStaff.get(u.eid)?.problems||[];
 const incomplete=problems.some(p=>p.first&&!p.resolved);
 const flag=incomplete?'محاولة غير مكتملة':problems.some(p=>p.first)?'محاولة سابقة للمراجعة':'';
 const s=r.slots.find(s=>!s.in&&(s.authorizedStart||s.start)<=report.cutoff)||r.slots.find(s=>s.in&&!s.out)||r.slots.find(s=>!s.in)||r.slots[r.slots.length-1];
 cells=`<td class="shift"><bdi>${s?time(s.authorizedStart||s.start)+' – '+time(s.authorizedFinish||s.finish):'—'}</bdi>${r.slots.length>1?' ('+r.slots.length+')':''}</td>
 <td class="punch" data-title="${tr('دخول','Clock in')}">${time(s?.in)}</td><td class="punch" data-title="${tr('خروج','Clock out')}">${time(s?.out)}</td>
 <td class="condition"><span class="pill ${color}">${esc(ui(label))}</span>${r.calendar?.name?'<small>'+esc(r.calendar.name)+'</small>':''}${(r.flags||[]).map(k=>'<small>'+({late:'متأخر',early:'خروج مبكر',pending:'قيد المراجعة',partial:'إجازة جزئية',permission:'إذن',converted:'تحولت إلى إجازة',unpaid:'خصم من الأجر',proposed:'تجاوز بانتظار القرار'}[k]||'')+'</small>').join('')}${flag?'<small class="oa-review">'+flag+'</small>':''}</td>`;
 }else if(has('final_reports'))cells=['worked','deficit','approved'].map((k,i)=>'<td class="punch" data-title="'+esc(ui(headers[i+1]))+'">'+(t?dur(t[k]):'—')+'</td>').join('');
 return `<tr><th scope="row">${esc(u.name)} <small dir="ltr">#${esc(u.eid)}</small></th>${cells}<td class="more">${button('تفاصيل<span class="sr"> '+esc(u.name)+'</span>','staffInfo',u.eid)}</td></tr>`;
 }).join('')}</tbody></table>`;
}
function itemHtml(u){
 switch(area){
 case 'issues':return issueCard(u);
 case 'devices':return card('<div class="line"><b>'+esc(u.name)+'</b>'+L(u.status)+'</div>'+requestNumber(u.ref)+' · '+new Date(u.stamp*1000).toLocaleDateString(dateLocale,{timeZone:'Asia/Amman'})+' '+clockLabel(u.stamp)+' '+({pending:['approved','rejected'],approved:['suspended','revoked'],suspended:['revoked']}[u.status]||[]).map(v=>button(({approved:'مطابقة الرمز',rejected:'رفض',suspended:'إيقاف',revoked:'إلغاء الاعتماد'})[v],'browser',u.eid+'|'+u.ref+'|'+v)).join(''));
 case 'accounts':return '<details><summary>'+esc(u.name)+' · '+Object.entries(u.balance).map(([k,x])=>esc(leaveLabel(k))+' '+(x.open?'مفتوح':esc(x.available))).join(' · ')+'</summary>'+button('حركات الرصيد','ledger',u.eid)+balances(u.balance,u.eid)+'</details>';
 case 'morning':return card(esc(u.name)+' · '+({present:'حضور',missing:'غير مؤكد',boarding:'صعود غير مسجل',leave:'إجازة',late:'متأخر'})[u.group]);
 case 'audit':if(u.text)return '<div class="case">'+esc(u.name)+' · '+time(u.stamp)+' · '+esc(u.text)+' '+L(u.status||u.outcome||'')+'</div>';
 if(u.kind==='result')return card(esc(u.name)+' · '+time(u.stamp)+' · '+tr('محاولة تسجيل رقم ','Punch attempt #')+esc(u.ref)+' · '+esc(releaseName(u.release||'unknown'))+' · <b>'+L(u.outcome)+'</b>'+(u.interface?' · '+(u.interface==='lite'?tr('مبسّط','Basic'):tr('كامل','Full')):''));
 return card(esc(u.name)+' · '+time(u.stamp)+' · '+esc(u.kind)+' #'+u.id+' · '+esc(u.actor)+' '+L(u.status||u.outcome));
 }
}
function renderList(printing=false){
 const target=root.querySelector('#mresults');
 if(!target)return;
 if(area==='today'){target.innerHTML=operations.today(search);return;}
 if(area==='inbox'){target.innerHTML=operations.inbox(search,inboxFilter);return;}
 if(['profiles','month'].includes(area)){target.innerHTML=operations.profiles(search,area==='month');return;}
 if(area==='queue')return renderQueue(target,printing);
 if(area==='board'){target.innerHTML=transportBoard();return;}
 if(area==='finance'){target.innerHTML=financeTable();return;}
 if(area==='verdicts'){target.innerHTML=verdictTable();return;}
 const all=filteredItems(),total=all.length;
 sheetPage=Math.min(sheetPage,Math.max(0,Math.ceil(total/pageSize)-1));
 const start=printing?0:sheetPage*pageSize;
 const items=printing?all:all.slice(start,start+pageSize);
 const note={staff:has('view')?tr('آخر تحديث ','Last updated ')+time(report.cutoff)+(report.later?tr(' · فترات لاحقة فائتة ',' · Later missed periods ')+report.later:''):'',morning:'التقرير المحفوظ · 08:00'}[area]||'';
 const filtered=kind!=='all'||search||issueFilter!=='all'||issueVersion!=='all';
 const count=total?(start+1)+' – '+(start+items.length)+tr(' من ',' of ')+total:'0 نتائج';
 target.innerHTML=(printing?'<h3>'+esc(root.querySelector('.oa-sub .current,.mlinks .current').textContent)+' · '+esc(date)+' · '+esc(reportTypes[kind])+' '+esc(search)+'</h3>':'')+'<div class="mbar minfo"><span role="status">'+count+'</span>'+note+(filtered?button('مسح الفلاتر','resetList'):'')+(area==='morning'?button('عرض تقرير 08:00','digest'):'')+'</div>'+
 (items.length?(area==='staff'?staffTable(items):items.map(itemHtml).join('')):'<p class="mempty">'+(filtered?'لا توجد نتائج مطابقة.':area==='morning'?'لا يوجد تقرير محفوظ لهذا الحساب في التاريخ المحدد.':'لا توجد سجلات لعرضها.')+'</p>')+
 (total>pageSize&&!printing?'<div class="mpages">'+(start?button('السابق','turn',sheetPage-1):'')+tr(' صفحة ',' Page ')+(sheetPage+1)+tr(' من ',' of ')+Math.ceil(total/pageSize)+' '+(start+pageSize<total?button('التالي','turn',sheetPage+1):'')+'</div>':'');
 root.querySelectorAll('[data-op=metric]').forEach(b=>b.setAttribute('aria-pressed',String(kind===b.dataset.value)));
}
function filterReport(){
 kind=root.querySelector('[name=reportType]')?.value||'all';
 search=root.querySelector('#oafilter')?.value||'';
 sheetPage=0;renderList();
}
const verdictNames={unexcused:'غياب دون عذر',excused:'غياب بعذر',confirmed:'تحويل إلى إجازة',waived:'دون تحويل'};
function verdictTable(){
 const q=normalizeName(search.trim()),match=x=>!q||normalizeName(x.name+' '+x.eid).includes(q);
 const {open=[],decided=[]}=report.verdicts||{};
 const line=x=>'<tr><th scope="row">'+esc(x.name)+' <small dir="ltr">#'+esc(x.eid)+'</small>'+(x.former?'<small>انتهت خدمته</small>':'')+'</th><td data-title="التاريخ" class="punch"><bdi>'+esc(x.day)+'</bdi></td><td>'+
  (x.subject==='absence'?'لا يوجد أي تسجيل · الدوام <bdi dir="ltr">'+time(x.start)+' – '+time(x.finish)+'</bdi>':'مغادرة فعلية '+dur(x.away)+' والمعتمد '+dur(x.allowed)+' · المقترح '+dayUnits(x.units)+' '+esc(x.category))+
  (x.outcome?'<small><b>'+verdictNames[x.outcome]+'</b> · '+esc(x.reason)+'</small>':'')+'</td><td class="more">'+
  (x.subject==='absence'?['unexcused','excused']:['confirmed','waived']).filter(o=>o!==x.outcome).map(o=>button(verdictNames[o],'verdict',[x.eid,x.day,x.subject,o,x.units].join('|'))).join('')+'</td></tr>';
 const block=(title,rows,empty)=>'<h3>'+title+' · '+rows.length+'</h3>'+(rows.length?'<table><thead><tr><th>الموظف</th><th>التاريخ</th><th>التفاصيل</th><th>القرار</th></tr></thead><tbody>'+rows.map(line).join('')+'</tbody></table>':'<p class="mempty">'+empty+'</p>');
 return '<div class="mbar minfo"><span role="status">'+esc(date.slice(0,7))+'</span>لا يُخصم أي يوم قبل القرار. إذا حضر الموظف ونسي التسجيل، قدّم له تصحيحاً من السجل اليومي.</div>'+
  block('بانتظار القرار',open.filter(match),'لا توجد حالات تحتاج إلى قرار.')+(decided.length?block('قرارات سابقة',decided.filter(match),''):'');
}
function financeRows(){
 const q=normalizeName(search.trim());
 return (report.finance?.rows||[]).filter(u=>!q||normalizeName(u.name+' '+u.eid).includes(q));
}
function financeTable(){
 const rows=financeRows(),sum=k=>rows.reduce((t,u)=>t+u[k],0);
 return '<div class="mbar minfo"><span role="status">'+esc(date.slice(0,7))+' · '+rows.length+tr(' موظف',' staff')+' · '+tr('أيام مخصومة ','Deducted days ')+(sum('unpaid')+sum('absent'))+'</span>'+(sum('open')?'<b class="oa-review">'+sum('open')+' حالة بانتظار القرار</b>':'')+
  tr('كميات للرواتب دون مبالغ. تصبح نهائية بعد اعتماد الشهر.','Quantities for payroll, without amounts. Final once the month is approved.')+(has('export')?button('تصدير CSV','financeExport'):'')+'</div>'+
  (rows.length?'<table><thead><tr>'+['الموظف','السياسة','إجازة مدفوعة','إجازة مخصومة','غياب دون عذر','محوّل من مغادرات','وقت المغادرات','دقائق مخصومة','العطل المرصودة','الشهر'].map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
  rows.map(u=>'<tr><th scope="row">'+esc(u.name)+' <small dir="ltr">#'+esc(u.eid)+'</small>'+(u.former?'<small>انتهت خدمته</small>':'')+'</th>'+[['السياسة',esc(u.policy||'—')],['إجازة مدفوعة',u.paid],['إجازة مخصومة',u.unpaid?'<b class="oa-review">'+u.unpaid+'</b>':0],['غياب دون عذر',u.absent?'<b class="oa-review">'+u.absent+'</b>':0],['محوّل من مغادرات',u.converted],['وقت المغادرات',dur(u.away)],['دقائق مخصومة',Math.round(u.seconds/60)],['العطل المرصودة',u.fixed?u.fixed.planned+' / '+u.fixed.target:'—'],['الشهر',L(u.stage)+(u.open?'<small>'+u.open+' بانتظار القرار</small>':'')]].map(([t,v])=>'<td class="punch" data-title="'+t+'">'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<p class="mempty">لا توجد سجلات لعرضها.</p>');
}
function saveCsv(rows,name){
 const csv=rows.map(row=>row.map(v=>'"'+String(v).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n');
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv'}));link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
function staffInfo(id){
 const u=report.staff.find(p=>p.eid===id);
 const dialog=document.createElement('dialog');
 dialog.className='mdetail';
 dialog.setAttribute('aria-label',u.name);
 const next={open:['prepare'],prepare:['approve','reopen'],approve:['close','reopen'],reopen:['prepare'],close:['reopen']};
 dialog.innerHTML='<div class="line"><h2>'+esc(u.name)+'</h2>'+button('إغلاق','dismiss')+'</div>'+
 ((report.issues||[]).filter(x=>x.eid===id).map(issueCard).join(''))+
 (u.row?card(summary(u.row))+button('معاينة دوامي','preview',id):'')+
 (u.canDecide?button('تطبيق قرار اليوم لهذا الموظف','singleNotice',id):'')+
 (has('correct')?button('تصحيح','correct',id):'')+
 (has('transport')?button('تكليف جولة','trip',id)+button('تكليف يدوي','manual',id):'')+
 (u.stage?'<h3>'+esc(date.slice(0,7))+' · '+L(u.stage)+'</h3>'+(next[u.stage]||[]).filter(has).map(v=>button(L(v),'period',id+'|'+v)).join(''):'')+
 (u.row?button('عرض سجل الشهر','profile',id)+'<div class="mhistory"></div>':'');
 root.append(dialog);dialog.onclose=()=>dialog.remove();openDialog(dialog);
}
window.addEventListener('beforeprint',()=>renderList(true));
window.addEventListener('afterprint',()=>renderList());
function selectField(label,name,options,value){
 return '<label>'+label+'<select name="'+name+'">'+options.map(([k,v])=>'<option value="'+esc(k)+'" '+(String(value)===String(k)?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>';
}
let editor,employee;
async function refreshMonitor(){
 const [daily,verdicts,month]=await Promise.all([
   api(query('monitor',{day:date})),
   has('leave')?api(query('exceptions',{day:date})):null,
   area==='month'&&has('view')?api(query('monthSummary',{day:date})):null
 ]);
 report={...daily,verdicts,month};
 report.devices.sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending')||a.stamp-b.stamp);
}
async function load(){
 refreshAt=Infinity;
 state=await api(query('state',page==='history'||page==='requests'?{day:date||state.today,month:1}:page==='home'?{week:1,_ts:Date.now()}:{_ts:Date.now()}));
 employee=window.OlamaEmployee({esc,tr,dur,elapsed,button,dayTypes,time,L,ui,today:state.today});
 offset=state.now*1000-Date.now();
 if(page==='home'&&state.day){
   const a=state.day.actions[0];
   refreshAt=Math.min(state.day.nextAction?.opens??Infinity,a?.earlyUntil>state.now?a.earlyUntil:Infinity,
     ...state.day.actions.map(item=>(item.closes??Infinity)+1));
 }
 date=date||state.today;
 const available=Object.keys(tabs).filter(k=>k==='settings'?['configure','manage_sites','manage_schedules'].every(has):k==='monitor'?['view','review','transport','manage_browsers','leave','overtime','final_reports'].some(has):state.person);
 if(!oaPortal.admin&&!state.person&&page==='home'){
  root.innerHTML=card('<h2>بوابة دوامي</h2><p>يتطلب التسجيل حساب موظف نشط مرتبطاً بدليل الموظفين مع صلاحية دوامي. راجع مسؤول الحسابات.</p>'+(available.length?button('الانتقال إلى الإدارة','tab',available[0]):'')+button('تسجيل الخروج','logout'));return;
 }
 allowedTabs=available;
 if(!available.includes(page))page=oaPortal.admin&&available.includes('settings')?'settings':available[0];
 if(page==='settings'){settings=await api('settings');editor=window.OlamaSettings({sidebar,root,state,settings,esc,ui,tr,api,icon,input,selectField,card,button,sheet,dateLocale});}
 nameLeaves(state.balance);
 if(page==='monitor'){
   await refreshMonitor();
   (report.accounts||[]).forEach(u=>nameLeaves(u.balance));
   if(area==='finance')report.finance=await api('leaveReport',{day:date});

 }
 const contents={home,settings:()=>editor.setup(),monitor,history:()=>datePicker()+employee.statement(state.history,true)+month(state.history),requests:()=>datePicker()+(state.notices||[]).map(n=>card(esc(n.day)+' · '+esc(ui(n.text))+' '+L(n.status))).join('')+button('طلب وقت إضافي','form','overtime')+state.requests.map(r=>req(r)).join(''),account:()=>appearance()+adminLinks()+deviceTools()+'<p><a href="https://open-meteo.com/" rel="noopener" target="_blank">'+tr('بيانات الطقس من Open-Meteo','Weather data by Open-Meteo')+'</a></p>'+card('<h2>'+esc(state.person.name)+'</h2>'+(state.device!=='approved'?tr('متصفح ','Browser ')+L(state.device)+' '+esc(state.code)+' '+requestNumber(state.browserRef):'')+'<h3>رصيد الإجازات</h3>'+leaveSummary()+button('حركات الرصيد','ledger',state.person.eid)+balances(state.balance)+'<p>نطلب موقعك عند التسجيل المدرسي فقط. يحتفظ المسؤولون المخولون بنتيجة التحقق، دون إحداثياتك. يمكنك طلب تصحيح عند تعذر التسجيل.</p>'+button('تسجيل الخروج','logout'))};
 root.className=['settings','monitor'].includes(page)?'wide':'';
 if(root.className==='wide')root.innerHTML='<div class="body">'+contents[page]()+'</div>';
 else {
   const header=page==='home'?'':'<header><b>'+icon('school')+ui('علماء المستقبل')+'</b>'+adminLinks(true)+'</header>';
   root.innerHTML=header+'<div class="body">'+(contents[page]?.()||ui('لا توجد صلاحية عرض'))+'</div><nav>'+
     available.filter(k=>!['monitor','settings'].includes(k)).map(k=>button(icon(tabs[k][1])+ui(tabs[k][0]),'tab',k,page===k?'selected':'')).join('')+'</nav>';
 }
 if(page==='home'){showFailure();phone.connection();void loadWeather();}
 if(page==='monitor')renderList();
 if(page==='settings')editor.mounted();
 tick();
}
function leaveSummary(){
 const info=state.leaveInfo;
 if(!info)return '';
 return '<p>'+tr('سنة الإجازات ','Leave year ')+'<bdi>'+esc(info.period.label)+'</bdi> · <bdi>'+esc(info.period.from)+' – '+esc(info.period.to)+'</bdi></p>'+
   (info.fixed?card('<b>'+tr('عطلك المرصودة ','Your scheduled holidays ')+info.fixed.planned+tr(' من ',' of ')+dayUnits(info.fixed.target)+'</b><p>'+tr('انقضى منها ','Elapsed ')+dayUnits(info.fixed.past)+'. '+tr('الإجازة السنوية أثناء الدوام تُخصم من الأجر.','Annual leave during working days is deducted from pay.')+'</p>'):'')+
   card('<b>'+tr('مغادرات الشهر ','Departures this month ')+info.usage.count+(info.limits.count?tr(' من ',' of ')+info.limits.count:'')+'</b><p>'+permitRules(info)+'</p>');
}
function permitRules(info){
 const l=info.limits,c=info.convert,out=[];
 if(l.minutes)out.push(tr('أقصى مدة '+l.minutes+' دقيقة','Up to '+l.minutes+' minutes each'));
 if(l.daily)out.push(tr('العدد اليومي '+l.daily,l.daily+' per day'));
 if(l.total)out.push(tr('مستخدم '+info.usage.total+' من '+l.total+' دقيقة شهرياً',info.usage.total+' of '+l.total+' monthly minutes used'));
 if(c){
   const when=[c.minutes?tr('تجاوز مجموعها '+c.minutes+' دقيقة في اليوم','they exceed '+c.minutes+' minutes in a day'):'',c.count?tr('زاد عددها عن '+c.count+' في اليوم','there are more than '+c.count+' in a day'):''].filter(Boolean).join(tr(' أو ',' or '));
   out.push(tr('تتحول إلى إجازة إذا ','Converted to leave if ')+when);
 }
 return esc(out.join(' · '));
}
function openDialog(dialog){
 if(typeof dialog.showModal==='function')return dialog.showModal();
 dialog.classList.add('legacy-dialog');
 dialog.setAttribute('role','dialog');
 dialog.setAttribute('open','');
 dialog.close=()=>dialog.remove();
 dialog.querySelector('input,select,button')?.focus();
}
function noticeSheet(outcome,group='',target=''){
 const who=target?report.staff.find(x=>x.eid===target):null;
 if(target&&!who?.canDecide)return;
 const opts=[['closed','تعطيل رسمي'],['outage','عطل تقني عام'],['normal','إلغاء قرار اليوم']];
 const scope=who?'<p>'+esc(who.name)+' · '+esc(who.eid)+'</p>':
   '<p>اختر مجموعة أو أكثر أو جميع الموظفين في نطاقك. يستثنى حسابك الشخصي.</p>'+
   (group?'':'<label><input type="checkbox" name="all" checked>جميع الموظفين</label>')+
   [...operations.groups].map(([id,name])=>'<label><input type="checkbox" name="groups" value="'+esc(id)+'" '+(group===id?'checked':'')+'>'+esc(name)+'</label>').join('');
 sheet('قرار اليوم · '+esc(date),selectField('اختر القرار','outcome',[['','اختر القرار'],...opts],outcome)+scope,
 async(data,form)=>{
   const groups=form.getAll('groups');
   if(!data.outcome)throw Error('اختر القرار');
   if(!target&&!groups.length&&!form.has('all'))throw Error('اختر المجموعة');
   const result=await api('dayNotice',{day:date,reason:data.reason,outcome:data.outcome,groups,...(target?{target}:{})});
   return 'عدد الموظفين المشمولين · '+result.affected+'\n'+result.skipped.map(x=>x.name+' #'+x.eid+' · '+x.reason).join('\n');
 });
 const all=root.querySelector('dialog [name=all]');
 if(all){
   const boxes=root.querySelectorAll('dialog [name=groups]');
   all.onchange=()=>{if(all.checked)boxes.forEach(x=>x.checked=false);};
   boxes.forEach(x=>x.onchange=()=>{if(x.checked)all.checked=false;});
 }
}
function sheet(title,fields,save){
 const dialog=document.createElement('dialog');
 dialog.innerHTML='<form><h2>'+title+'</h2>'+fields+input('السبب','reason')+'<button class="save">تأكيد</button>'+button('إلغاء','dismiss')+'</form>';
 root.append(dialog);openDialog(dialog);
 dialog.onclose=()=>dialog.remove();
 const category=dialog.querySelector('[name=category]');
 if(category){
   const part=dialog.querySelector('[name=part]'),doc=dialog.querySelector('[name=document]');
   const refresh=()=>{
    const policy=state.balance[category.value];
    part.value='full';
    for(const option of part.options)if(option.value!=='full')option.disabled=!policy?.half;
    doc.required=!!policy?.evidence;
   };
   category.onchange=refresh;refresh();
 }
 const start=dialog.querySelector('[name="day"]'),until=dialog.querySelector('[name="until"]');
 if(start&&until)start.onchange=()=>{if(until.value<start.value)until.value=start.value;};
 dialog.querySelector('form').onsubmit=async ev=>{
   ev.preventDefault();if(busy)return;
   const form=new FormData(ev.target),data=Object.fromEntries(form);
   await run(async()=>{const message=await save(data,form);dialog.close();await load();alert(ui(typeof message==='string'?message:'تم حفظ العملية'));});
 };
}
function request(type,e='',ref='',key='0-in'){
 const [slot,movement]=key.split('-');
 const fields=input('التاريخ','day','date',e?date:ref?state.day.d:state.today)+
 (type==='correction'?choose('الحركة','movement',[...new Set([movement,'in','out','exit','return',...Array.from({length:Math.min(9,state.leaveInfo?.limits.daily||1)-1},(_,i)=>['exit'+(i+2),'return'+(i+2)]).flat()])])+input('الوقت','clock','time',time(state.now)):'')+
 (type==='permission'?'<p>'+(state.leaveInfo?permitRules(state.leaveInfo):'')+'</p>'+selectField('نوع المغادرة','purpose',state.leaveInfo?.permits.map(p=>[p.id,p.name+(p.pay==='unpaid'?' · مخصومة':'')])||Object.entries(purposes),'personal')+input('من','start','time')+input('إلى','finish','time'):'')+
 (['permission','correction'].includes(type)?(state.day.slots.length>1||Number(slot)>0?input('رقم الفترة (الأولى 0)','slot','number',slot,'min="0"'):'<input type="hidden" name="slot" value="0">'):'')+
 (type==='leave'?input('حتى تاريخ','until','date',state.today)+selectField('نوع الإجازة','category',Object.entries(state.balance).map(([k,b])=>[k,leaveLabel(k)+' · '+(b.classification==='duty'?'مهمة رسمية':b.classification==='unpaid'||(b.over==='unpaid'&&b.available<=0)?'مخصومة من الأجر':b.open?'رصيد مفتوح':'متاح '+b.available)+(b.evidence?' · وثيقة مطلوبة':'')]),'')+selectField('مدة الإجازة','part',Object.entries(parts),'full')+'<label>وثيقة خاصة · PNG أو JPEG<input type="file" name="document" accept="image/png,image/jpeg"></label>':'')+
 (type==='overtime'?input('الدقائق','minutes','number','','min="1"'):'');
 if(type==='leave'&&!Object.keys(state.balance).length)throw Error('لم تُحدّد أنواع الإجازة لهذا الحساب. راجع شؤون الموظفين.');
 sheet(L(type),fields,async data=>{
   if(type==='leave'){
     if(data.part!=='full'&&data.day!==data.until)throw Error('حدد يوماً واحداً لإجازة نصف اليوم');
     data.document=await attach(data.document);
   }
   if(['leave','permission'].includes(type)){
     // The server prices the request first. The employee confirms any effect on pay.
     const p=await api('request',{type,...data,document:'',preview:true});
     const text=type==='leave'?
       'إجازة '+p.name+' · '+p.total+' يوم عمل'+(p.classification==='duty'?'':p.unpaid?'\nمدفوعة '+p.paid+' · مخصومة من الأجر '+p.unpaid:'\nمدفوعة بالكامل'):
       p.convert?'ستتحول المغادرة إلى '+p.convert.units+' يوم '+p.convert.name+(p.convert.unpaid?'\nمخصوم من الأجر '+p.convert.unpaid+' يوم':'\nتُحتسب من الرصيد'):p.pay==='unpaid'?'تُخصم مدة هذه المغادرة من الأجر':'';
     if(text&&!confirm(ui(text)))throw Error('لم يُرسل الطلب. عدّل البيانات أو أغلق النافذة.');
   }
   const result=await api('request',{type,...data,...(e?{employee:e}:{}),ref});
   return 'تم استلام الطلب · '+(Array.isArray(result)?result.join('، '):result);
 });
}
async function submitPunch(key,confirmed){
 const movement=key||state.day.actions[0]?.key,day=state.day.d,owner=state.person.eid;
 try{return await punch(key,confirmed);}
 catch(error){
   if([403,409].includes(error.status)||!error.status){
     try{await load();}catch{}
   }
   if(error.recorded)return punchFeedback(true,error.message);
   const recorded=state.person?.eid===owner&&state.day?.d===day&&state.day.events?.[movement];
   if(recorded)return punchFeedback(true,tr('تم التسجيل مسبقاً الساعة ','Already recorded at ')+clockLabel(recorded));
   punchFeedback(false,tr('تعذر تأكيد التسجيل · ','Could not confirm punch · ')+error.message,button(tr('تحديث السجل','Refresh records'),'reload'));
 }
}
async function punch(key,confirmed=false){
 const a=key?state.day.actions.find(item=>item.key===key):state.day.actions[0];
 const now=(Date.now()+offset)/1000;
 if(!a||navigator.onLine===false)return phone.connection();
 if(a.earlyUntil>now&&!confirmed){
   return phone.earlySheet(phone.early(a,state.day.slots[a.key.split('-')[0]],now),
     ()=>run(()=>submitPunch(a.key,true)),()=>request('permission','','',a.key));
 }
 const attempt=await api('begin',{day:state.day.d,key:a.key,interface:'full'});
 const location=attempt.gps?await new Promise(resolve=>phone.acquire(attempt,resolve)):{};
 const result=await new Promise((resolve,reject)=>phone.verifyPunch({token:attempt.token,...location},(err,data)=>err?reject(err):resolve(data)));
 const message=phone.help(result.outcome,location.reading?.accuracy,attempt.accuracy,result.detail);
 if(!['inside','escort'].includes(result.outcome)){
   if(result.outcome==='cancelled')return punchFeedback(false,tr('أُلغيت المحاولة ولم يُسجّل الدوام','Attempt cancelled. No punch recorded.'),button(tr('إعادة المحاولة','Retry'),'punch',a.key));
   const previous=recentFailure;
   const first=previous?.key===a.key&&previous.day===state.day.d&&previous.owner===state.person.eid?previous.ref:result.ref;
   recentFailure={owner:state.person.eid,day:state.day.d,key:a.key,at:Date.now(),ref:first,denied:result.outcome==='denied',
     message:tr('لم يتم التسجيل · ','Punch failed · ')+message+phone.distance(result)+' · '+tr('محاولة رقم ','Attempt #')+result.ref+
       (first!==result.ref?tr(' · أول محاولة رقم ',' · First attempt #')+first:'')};
   showFailure();
   return;
 }
 recentFailure=null;
 try{navigator.vibrate?.(60);}catch{}
 const [slot,movement]=a.key.split('-');
 const confirmation=tr('تم تسجيل ','Recorded · ')+actionTitle(a).replace(/^تسجيل /,'');
 const day=state.day.d;
 try{await load();}
 catch{
   punchFeedback(true,confirmation+tr(' · تعذر تحديث السجل',' · Could not refresh records'),button(tr('تحديث','Refresh'),'reload'));
   return;
 }
 const stamp=state.day.d===day&&(state.day.events?.[a.key]||state.day.slots[slot]?.[movement]);
 punchFeedback(true,confirmation+(stamp?' · '+clockLabel(stamp):''));
 if(stamp&&root.querySelector('.oa-face.on,.oa-face.done,.oa-face.away')&&['in','out','exit'].includes(movement))
   root.querySelector('#oa-punch-feedback').className='sr';
}
async function download(){
 const visible=filteredItems().filter(u=>u.row||u.totals).map(u=>u.eid);
 const filter=root.querySelector('[name=reportType]')?.value||'all';
 const data=await api('export',{day:date,visible,filter});
 const csv=[['التاريخ','الاسم','الرقم','العمل بالدقائق','العجز','الإضافي المعتمد','الإصدار','Asia/Amman'],...data.staff.map(u=>{
 const r=u.row||u.totals;return [date,u.name,"'"+u.eid,r.worked/60,r.deficit/60,r.approved/60,u.version,new Date(data.cutoff*1000).toISOString()];
 })].map(row=>row.map(v=>'"'+String(v).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n');
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv'}));link.download='attendance-'+date+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
async function run(fn){
 if(busy)return;busy=true;root.setAttribute('aria-busy','true');
 try{await fn();}catch(e){
   const form=root.querySelector('dialog form');
   if(form){
     let problem=form.querySelector('[role=alert]');
     if(!problem){problem=document.createElement('div');problem.className='oa-failed';problem.setAttribute('role','alert');form.insertBefore(problem,form.querySelector('.save'));}
     problem.textContent=ui(e.message);problem.scrollIntoView({block:'nearest'});
   }else if(root.querySelector('header,.sky,.oa-side'))alert(ui(e.message));
   else root.innerHTML=card('<p role="alert">'+esc(e.message)+'</p>'+button('إعادة المحاولة','reload')+phone.modeLink());
 }
 finally{busy=false;root.removeAttribute('aria-busy');}
}
root.onclick=ev=>{
 const b=ev.target.closest('button[data-op]');if(!b||b.closest?.('.preview'))return;
 const value=b.dataset.value,[e,ref,status]=value.split('|');
 run(async()=>{
 if(['preview','period','correct','trip','manual'].includes(b.dataset.op))b.closest('.mdetail')?.close();
 switch(b.dataset.op){
 case 'theme':{
   theme(root.dataset.theme!=='night');
   try{localStorage.setItem('oa-theme',root.dataset.theme);}catch{}
   root.querySelector('[data-op=theme]').outerHTML=appearance();return;
 }
 case 'tab':page=value;date=state.today;area='today';clearFilters();break;
 case 'area':case 'resetList':
   if(value)area=value==='todayLeave'?'staff':value;
   inboxFilter='all';
   if(area==='month'&&!report.month&&has('view'))report.month=await api(query('monthSummary',{day:date}));
   if(area==='finance')report.finance=await api('leaveReport',{day:date});

   clearFilters();if(value==='todayLeave')kind='leave';root.querySelector('.body').innerHTML=monitor();renderList();return;
 case 'seeIssue':area='issues';clearFilters();search=value;root.querySelector('.body').innerHTML=monitor();renderList();return;
 case 'inspectDay':date=e;area='today';clearFilters();await load();return noticeSheet('',value.slice(11));
 case 'inboxFilter':inboxFilter=value;renderList();return;
 case 'bulk':{
   const ids=Array.from(root.querySelectorAll('[name=bulk]:checked'),el=>el.value);
   if(!ids.length)return queueMessage('اختر طلباً مؤهلاً أولاً',true);
   const failures=[];
   for(const id of ids){
     const r=report.queue.find(x=>String(x.id)===id);
     try{await api('decide',{employee:r.eid,day:r.day,ref:id,bulk:true,status:'approved',reason:'اعتماد جماعي بعد المراجعة'});}
     catch(err){failures.push('#'+id+' '+err.message);}
   }
   await load();queueMessage('تم اعتماد '+(ids.length-failures.length)+' · '+failures.join(' · '),!!failures.length);return;
 }
 case 'notice':return noticeSheet(value);
 case 'singleNotice':b.closest('dialog').close();return noticeSheet('','',value);
 case 'credit':{
   const ids=Array.from(root.querySelectorAll('[name=credit'+value+']:checked'),x=>x.value);
   if(!ids.length)throw Error('حدّد الموظفين بعد مراجعة محاولاتهم');
   return sheet(value==='0'?'احتساب ساعات الدوام المقررة':'إلغاء احتساب الساعات',
    '<p>'+esc(date)+' · '+ids.map(id=>esc(report.staff.find(x=>x.eid===id).name)).join('، ')+'</p>',
    async data=>'عدد الموظفين المشمولين · '+await api('outageCredit',{day:date,reason:data.reason,credit:value==='0',employees:ids}));
 }
 case 'queueStatus':
   queueStatus=value;sheetPage=0;renderList();return;
 case 'queueDecide':
   if(ev.detail>1)return;
   return queueDecision(b,e,ref,status);
 case 'queueBack':{
   const cell=b.closest('td');
   cell.querySelector('form').remove();cell.querySelector('.q-buttons').hidden=false;
   const scope=cell.querySelector('select');if(scope)scope.disabled=false;
   return;
 }
 case 'issueFilter':
   issueFilter=issueFilter===value?'all':value;sheetPage=0;
   root.querySelectorAll('[data-op=issueFilter]').forEach(el=>el.classList.toggle('selected',el.dataset.value===issueFilter));
   renderList();return;
 case 'metric':{
   const select=root.querySelector('[name=reportType]');
   select.value=kind===value?'all':value;
   root.querySelector('#oafilter').value='';
   filterReport();return;
 }
 case 'turn':sheetPage=Number(value);renderList();root.querySelector('.mpanel').scrollIntoView({block:'start'});return;
 case 'staffInfo':{
   staffInfo(value);
   if(area==='profiles'||area==='month'){
     const target=root.querySelector('.mdetail .mhistory');
     if(target){
       target.previousElementSibling.hidden=true;target.textContent='جارٍ تحميل الكشف…';
       const data=await api(query('monitor',{day:date,employee:value}));
       target.innerHTML=employee.file(data)+(data.accounts||[]).map(x=>balances(x.balance)).join('')+month(data.staff[0]?.history||[]);
     }
   }
   return;
 }
 case 'preview':{
   const u=report.staff.find(u=>u.eid===value);
   const dialog=document.createElement('dialog');
   const view={...state,person:u,day:u.row,eligible:true,device:'approved',now:report.cutoff||state.now};
   dialog.innerHTML=button('إغلاق','dismiss')+'<p>معاينة للقراءة فقط · '+esc(date)+' · بافتراض متصفح معتمد</p><div class="preview" inert>'+home(view)+'</div>';
   dialog.querySelector('.preview').dataset.state=employee.phase(view);
   dialog.querySelector('.preview .stamp-clock').textContent=stampClock(view.now);
   dialog.querySelectorAll('.preview button').forEach(el=>el.disabled=true);
   dialog.onclose=()=>dialog.remove();root.append(dialog);openDialog(dialog);return;
 }
 case 'profile':{
   const data=await api(query('monitor',{day:date,employee:value}));
   b.nextElementSibling.innerHTML=employee.file(data)+(data.accounts||[]).map(x=>balances(x.balance)).join('')+month(data.staff[0]?.history||[])||'لا توجد بيانات';
   b.hidden=true;return;
 }
 case 'logout':location.assign(oaPortal.logout);return;
 case 'print':window.print();return;
 case 'export':return download();
 case 'verdict':{
   const [employee,day,subject,outcome,units]=value.split('|');
   return sheet(verdictNames[outcome]+' · '+esc(day),'<p>'+({unexcused:'يُخصم يوم من الأجر ويظهر في تقرير الأثر المالي.',excused:'يُغلق اليوم دون خصم.',confirmed:'يُحتسب من الرصيد، أو يُخصم من الأجر إذا لم يكفِ الرصيد.',waived:'لا يتحول إلى إجازة، ويبقى الوقت الزائد ظاهراً كعجز.'})[outcome]+'</p>',data=>api('verdict',{employee,day,subject,outcome,units:Number(units),...data}));
 }
 case 'financeExport':{
   report.finance=await api('leaveReport',{day:date,export:true});
   return saveCsv([['الشهر','الاسم','الرقم','السياسة','أيام إجازة مدفوعة','أيام إجازة مخصومة','أيام غياب دون عذر','أيام محوّلة من مغادرات','دقائق المغادرات','دقائق مخصومة','حالات بانتظار القرار','حالة الشهر'],...financeRows().map(u=>[date.slice(0,7),u.name,"'"+u.eid,u.policy,u.paid,u.unpaid,u.absent,u.converted,Math.round(u.away/60),Math.round(u.seconds/60),u.open,labels[u.stage]||u.stage])],'leave-'+date.slice(0,7)+'.csv');
 }
 case 'explain':return sheet('توضيح يوم دون تسجيل · '+esc(value),'<p>يُرسل التوضيح للمراجعة ولا يُسجّل حضوراً تلقائياً.</p>',data=>api('request',{...data,day:value,type:'objection'}));
 case 'objection':return sheet('اعتراض على كشف الدوام',selectField('اليوم','day',state.history.filter(x=>x.d<=state.today).map(x=>[x.d,x.d]),date)+'<p>يراجع المسؤول الاعتراض. أي تصحيح يحتاج إلى اعتماد مستقل.</p>',data=>api('request',{...data,type:'objection'}));
 case 'punch':return submitPunch(value);
 case 'failedCorrection':return request('correction','',e,ref);
 case 'missed':return request('correction','','',state.day.missedAction);
 case 'checkDevice':return phone.readiness();
 case 'registerCheck':return phone.readiness(()=>run(async()=>{
   await api('enroll',{});
   await load();
   if(state.device==='unknown'){phone.report('cookieMissing');punchFeedback(false,tr('لم يتعرف الموقع على المتصفح. تأكد من السماح بملفات تعريف الارتباط واستخدم نافذة عادية في المتصفح نفسه قبل إعادة الطلب.','Browser not recognized. Check that cookies are allowed and use a regular window in the same browser before requesting approval again.'));}
 }));
 case 'form':return request(value);
 case 'correct':return request('correction',e);
 case 'decision':case 'browser':return sheet(L(status),b.dataset.op==='browser'&&status==='approved'?'<p>'+requestNumber(ref)+'</p>'+input(tr('رمز المطابقة على الهاتف (6 أرقام)','Phone code (6 digits)'),'code','text','','inputmode="numeric" dir="ltr" autocomplete="off"'):value.endsWith('|range')?selectField('نطاق القرار','range',[['one','اليوم المحدد فقط'],['all','كل الأيام بنفس الحالة في الطلب']],'one'):'',data=>api(b.dataset.op==='browser'?'browser':'decide',{employee:e,ref,status,...data}));
 case 'period':{
   const payload={employee:e,day:date,stage:ref};
   const gaps=ref==='prepare'?(await api('period',{...payload,preview:true})).gaps:[];
   const warning=gaps.length?'<p>أيام بلا جدول لن تحسب كغياب</p><bdi>'+esc(gaps.join(', '))+'</bdi><label><input type="checkbox" required name="reviewedDates" value="'+esc(gaps.join(','))+'">راجعت التواريخ وأؤكد عدم وجود تكليف</label>':'';
   return sheet(L(ref)+' · '+date.slice(0,7),warning,data=>api('period',{...payload,...data}));
 }
 case 'refreshRecipients':case 'removeRecipients':case 'leave':case 'cal':case 'panel':case 'all':case 'none':case 'addPlan':case 'holiday':case 'removePlan':case 'draft':case 'publish':case 'year':case 'policy':case 'destination':return editor.click(b,value,e,ref);
 case 'trip':case 'manual':return tripForm(value,b.dataset.op==='manual');
 case 'replace':case 'cancel':case 'cancelSeries':{
   const t=report.board.find(x=>String(x.id)===value),operation=b.dataset.op;
   const replace=operation==='replace';
   const choices=report.staff.filter(u=>u.eid!==t.employee).map(u=>[u.eid,u.name]);
   if(replace&&!choices.length)throw Error('اختر عرض الجميع للوصول إلى البدلاء');
   return sheet(b.textContent+' · '+date,replace?selectField('البديل','employee',choices,'')+input('الوقت','clock','time',t.clock)+input('هامش التسجيل','window','number',t.window||30):'<p>حافلة '+esc(t.bus)+' · '+esc(t.name)+'</p>',data=>api('trip',{...t,...data,version:t.id,day:date,operation}));
 }
 case 'ledger':{
  const data=await api(query('ledger',{employee:value,day:date}));
  const names={saturday:tr('خصم تكليف السبت','Saturday deduction'),excluded:'مستثناة من الاحتساب',reserved:'حجز',consumed:'استخدام',released:'تحرير',reversed:'عكس',recommended:'توصية',adjusted:'تسوية',converted:'تحويل مغادرة'};
  nameLeaves(data.balance);
  const dialog=document.createElement('dialog');
  dialog.innerHTML=button('إغلاق','dismiss')+'<h2>حركات الرصيد · '+esc(data.period.label)+'</h2>'+balances(data.balance)+data.entries.map(x=>card('<b>'+names[x.operation]+' · '+esc(ui(x.name))+' · '+x.units+tr(' يوم',' days')+(x.over?' · '+tr('مخصوم ','Deducted ')+x.over:'')+'</b><p>'+esc(x.day)+(x.ref?' · #'+x.ref:'')+'</p>')).join('');
  dialog.onclose=()=>dialog.remove();root.append(dialog);openDialog(dialog);return;
 }
 case 'rounds':{
  const list=await api(query('rounds',{day:date}));
  const dialog=document.createElement('dialog');
  dialog.innerHTML=button('إغلاق','dismiss')+'<h2>الجولات · '+esc(date.slice(0,7))+'</h2>'+
    '<p>التكليفات '+list.length+' · البدلاء '+list.filter(x=>x.replacement).length+' · تسجيلات فعلية '+list.filter(x=>x.actual).length+'</p>'+
    list.map(t=>card('<b>'+esc(t.day)+' · '+esc(t.name)+'</b><p>حافلة '+esc(t.bus)+' · '+L(t.direction)+' · '+esc(t.status)+'</p><p>'+tr('المقرر ','Scheduled ')+esc(t.clock)+' · '+tr('الفعلي ','Actual ')+time(t.actual)+'</p>')).join('');
  dialog.onclose=()=>dialog.remove();root.append(dialog);openDialog(dialog);return;
 }
 case 'milestone':{
  const t=report.board.find(x=>String(x.id)===value);
  return sheet('توثيق وقت فعلي · '+esc(t.name),input('وقت الحركة','clock','time'),data=>api('milestone',{employee:t.employee,day:date,version:t.id,direction:t.direction,...data}));
 }
 case 'adjust':{
   const account=report.accounts.find(a=>a.eid===e);
   const category=Object.keys(account.balance)[Number(ref)];
   return sheet(esc(account.name)+' · '+esc(leaveLabel(category)),input('أيام التسوية الموجبة أو السالبة','amount','number','','step="0.5"')+(has('overtime')?input('رقم اعتماد الإضافي للتحويل التعويضي فقط','overtime','number').replace(' required',''):''),data=>api('adjust',{...data,category,employee:e,day:date}));
 }
 case 'evidence':{
   const doc=await api('evidence',{employee:e,ref});
   const link=document.createElement('a');link.href='data:'+doc.mime+';base64,'+doc.body;
   link.download='leave-'+ref+(doc.mime==='image/png'?'.png':'.jpg');link.click();return;
 }
 case 'digest':{const r=await api(query('monitor',{day:date,cutoff:'08:00'}));const titles={missing:'غير مؤكد',leave:'إجازة',late:'تأخر بعد السماح',boarding:'صعود غير مسجل'};
 const dialog=document.createElement('dialog');
 dialog.innerHTML='<h2>التقرير الصباحي · '+time(r.cutoff)+'</h2><b>الحضور '+r.arrived+' من '+r.due+'</b>'+Object.entries(r.digest).map(([k,names])=>card(titles[k]+' ('+names.length+')<p>'+esc(names.join('، '))+'</p>')).join('')+button('إغلاق','dismiss');
 root.append(dialog);openDialog(dialog);dialog.onclose=()=>dialog.remove();return;}
 case 'dismiss':b.closest('dialog').close();return;
 }
 await load();
 });
};
root.onchange=ev=>{
 const t=ev.target;
 if(t.name==='queueType'||t.name==='queueOrder'){
   if(t.name==='queueType')queueType=t.value;else queueOrder=t.value;
   sheetPage=0;renderList();return;
 }
 if(t.name==='issueVersion'){
   issueVersion=t.value;issueFilter='all';sheetPage=0;
   root.querySelector('.body').innerHTML=monitor();renderList();return;
 }
 if(page==='settings'&&t.name==='cal-employee')return run(editor.showEmployee);
 if(page==='settings')editor.change(t);
 if(t.name==='reportType')filterReport();
 if(ev.target.id==='oadate'&&ev.target.value){date=ev.target.value;sheetPage=0;run(load);}};
root.oninput=ev=>{
 if(ev.target.id==='calSearch'){
   root.querySelectorAll('.cal-members tr[data-person]').forEach(el=>{
     el.hidden=!normalizeName(el.dataset.person).includes(normalizeName(ev.target.value.trim()));
   });
 }
 if(ev.target.id==='personSearch')root.querySelectorAll('.people label').forEach(el=>el.hidden=!el.textContent.includes(ev.target.value));
 if(ev.target.id==='oafilter')filterReport();};
setInterval(tick,1000);
document.addEventListener('visibilitychange',refreshHome);
window.addEventListener('pageshow',ev=>{if(ev.persisted)refreshHome();});
setInterval(()=>{if(navigator.onLine!==false&&(page==='home'||(page==='monitor'&&date===state.today&&['today','staff'].includes(area)&&!search&&kind==='all'&&!root.querySelector('.monitor input:focus,.monitor select:focus,.monitor button:focus-visible')))&&!document.hidden&&!root.querySelector('dialog,#oa-check'))run(load);},60000);
window.addEventListener('online',()=>{if(!root.querySelector('header,.sky,.oa-side'))run(load);else refreshHome();});
phone.started=true;
run(load);
})();

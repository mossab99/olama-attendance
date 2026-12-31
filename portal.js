(()=>{
'use strict';
const root=document.getElementById('oa');
if(!root)return;
const ui=text=>window.olamaLocale?.translate?.(text) ?? text;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const tr=(ar,en)=>oaPortal.language==='en'?en:ar;
const leaveLabel=k=>k==='annual'?tr('إجازة سنوية','Annual leave'):ui(k);
const dateLocale=tr('ar-JO-u-nu-latn','en-GB');
const time=t=>t?new Date(t*1000).toLocaleTimeString('en-GB',{timeZone:'Asia/Amman',hour:'2-digit',minute:'2-digit'}):'—';
const dur=t=>Math.floor(t/3600)+':'+String(Math.floor(t/60)%60).padStart(2,'0');
const labels={recommended:'توصية',morning:'صباحية',afternoon:'مسائية',in:'تسجيل الحضور',out:'تسجيل الانصراف',exit:'بدء المغادرة',return:'تسجيل العودة',pending:'قيد المراجعة',approved:'معتمد',rejected:'مرفوض',unknown:'غير مسجل',suspended:'موقوف',revoked:'ملغى',expired:'منتهي',withdrawn:'مسحوب',cancelled:'ملغى',leave:'إجازة',permission:'مغادرة',correction:'تصحيح',overtime:'وقت إضافي',open:'مفتوح',prepare:'تحضير',approve:'اعتماد',close:'إقفال',reopen:'إعادة فتح',inside:'تم التسجيل',escort:'تم تسجيل إقرار المرافقة',outside:'خارج نطاق المدرسة',boundary:'قرب حدود المدرسة',invalid:'تعذر تحديد الموقع',inaccurate:'دقة الموقع غير كافية',stale:'قراءة قديمة'};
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
const L=k=>labels[k]?esc(ui(labels[k])):esc(k);
const icons={home:'M3 10L12 2 21 10V21H15V14H9V21H3Z',clock:'M12 3A9 9 0 1 0 12.1 3M12 7V12L16 15',file:'M5 4H19V22H5ZM9 2H15V6H9ZM9 11H15M9 16H15',user:'M12 2A4 4 0 1 0 12.1 2M4 21Q4 13 12 13T20 21Z',calendar:'M3 5H21V21H3ZM3 10H21M7 2V7M17 2V7',pen:'M3 21L4 16 17 3 21 7 8 20ZM14 6L18 10',bell:'M3 18Q6 15 6 9A6 6 0 0 1 18 9Q18 15 21 18ZM10 21H14',school:'M2 21H22M5 21V10L12 5 19 10V21M10 21V15H14V21M12 5V1H17V4H12'};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>';
const button=(text,op,data='',cls='')=>'<button type="button" class="'+cls+'" data-op="'+op+'" data-value="'+esc(data)+'">'+text+'</button>';
const input=(label,name,type='text',value='',more='')=>'<label>'+label+'<input required name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+more+'></label>';
const choose=(label,name,vals)=>'<label>'+label+'<select required name="'+name+'">'+vals.map(v=>'<option value="'+esc(v)+'">'+L(v)+'</option>').join('')+'</select></label>';
const card=s=>'<section>'+s+'</section>';
let state,page=oaPortal.admin?'settings':'home',date,report,settings,busy=false,offset=0;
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
function refreshHome(){
 if(page==='home'&&navigator.onLine!==false&&!document.hidden&&!busy&&!root.querySelector('dialog,#oa-check'))return run(load);
}
let refreshAt=Infinity;
function tick(){
 const t=root.querySelector('.body time');
 if(page!=='home')return;
 const now=Math.floor((Date.now()+offset)/1000);
 if(t)t.textContent=clockLabel(now);
 const countdown=root.querySelector('[data-opens]');
 if(countdown)countdown.textContent=phone.duration(Number(countdown.dataset.opens)-now);
 if(root.querySelectorAll)root.querySelectorAll('[data-work-start]').forEach(el=>{
   el.textContent=elapsed(now-Number(el.dataset.workStart));
 });
 if(now>=refreshAt)refreshHome();
}
const dayTypes={inactive:'خارج الخدمة',gap:'بلا جدول',holiday:'عطلة رسمية',rest:'راحة أسبوعية',duty:'مهمة رسمية',present:'حاضر',incomplete:'تسجيل غير مكتمل',away:'في مغادرة',working:'على رأس العمل',awaiting:'بانتظار الحضور',scheduled:'مجدول',leave:'إجازة',conflict:'تعارض'};
function status(r,now=state.now){
 if(r.status&&dayTypes[r.status])return dayTypes[r.status]+(r.status==='holiday'?' · '+esc(r.calendar.name):'');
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
function summary(r){
 return '<b>'+esc(r.d)+' · '+esc(ui(status(r)))+'</b>'+r.slots.map(s=>'<p>'+tr('المقرر ','Scheduled ')+time(s.start)+' – '+time(s.finish)+'　 '+tr('الفعلي ','Actual ')+time(s.in)+' – '+time(s.out)+'</p>').join('')+'<small>'+tr('العمل ','Worked ')+dur(r.worked)+(r.running?' · '+tr('جارٍ ','In progress ')+dur(r.running):'')+' · '+tr('التأخر ','Late ')+dur(r.late)+' · '+tr('بعد السماح ','After grace period ')+dur(r.beyond)+' · '+tr('الرصيد المحتسب ','Credited ')+dur(r.credit)+' · '+tr('العجز ','Shortfall ')+(r.missing?tr('قيد المراجعة','Under review'):dur(r.deficit))+' · '+tr('إضافي معتمد ','Approved overtime ')+dur(r.approved)+'</small>'+
 (r.permissionStats||[]).map(p=>'<p>'+esc(ui(purposes[p.purpose]))+' · '+tr('المسموح ','Allowed ')+dur(p.allowed)+' · '+tr('الفعلي ','Actual ')+dur(p.actual)+' · '+tr('المحتسب ','Counted ')+dur(p.credited)+' · '+tr('التجاوز ','Excess ')+dur(p.excess)+'</p>').join('')+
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
   const start=slot.in,end=slot.out,exit=r.events?.[i+'-exit'],back=r.events?.[i+'-return'];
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
     return '<div class="oa-stamp '+key+(stamp?' recorded':'')+'"><span>'+title+'</span>'+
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
    (exit||back?'<div class="line oa-break"><span>'+tr('المغادرة ','Exit ')+clockLabel(exit)+'</span><span>'+tr('العودة ','Return ')+clockLabel(back)+'</span></div>':'')+duration+'</section>';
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
 return '<div class="greet"><strong>'+(Number(time(view.now).slice(0,2))<12?tr('صباح الخير، ','Good morning, '):tr('مساء الخير، ','Good evening, '))+esc(view.person.name.split(' ')[0])+'</strong><span>'+new Date(view.now*1000).toLocaleDateString(dateLocale,{timeZone:'Asia/Amman',weekday:'long',day:'numeric',month:'long'})+'</span></div>'+
 (view===state?phone.notices():'')+
 '<div class="oa-stage">'+(view===state?'<div id="oa-punch-feedback" aria-live="polite"></div>':'')+
 '<div class="hero oa-main'+(view.device==='approved'&&view.eligible&&!r.conflict&&!r.leave?phone.face(view,clockLabel,true):'')+'">'+
 (view.eligible&&view.device==='approved'&&!r.conflict&&!r.leave&&r.slots.length?phone.face(view,clockLabel):
 '<div class="line"><b>'+icon('school')+'دوام المدرسة</b><small>'+status(r,view.now)+'</small></div><time dir="ltr"></time>')+
 (bus?'<div>مرافقة جولة · حافلة '+esc(bus.bus)+'</div>':'')+
 (op?button(main,op):main?'<strong>'+main+'</strong>':'')+(hint?'<div class="hint">'+hint+'</div>':'')+'</div></div>'+
 punchCards(view)+
 '<div class="trust"><span>'+(view.device==='approved'?'✓ ':'') +tr('متصفح ','Browser ')+L(view.device)+'</span><span>'+(a&&!a.gps?'إقرار حسب التكليف':'التحقق عند التسجيل')+'</span></div>'+
 (view===state?'<div class="oa-tools">'+button(tr('فحص جاهزية الجهاز','Device readiness'),'checkDevice')+phone.modeLink()+'</div>':'')+
 card('<b>'+icon('calendar')+tr('الدوام المقرر','Scheduled hours')+'</b>'+r.slots.map((s,i)=>(r.slots.length>1?'<h3>'+tr('الفترة ','Shift ')+(i+1)+'</h3>':'')+[[s.morning?'الجولة الصباحية':'بداية الدوام',s.authorizedStart||s.start],...(s.morning?[['بداية المدرسة',s.campusStart]]:[]),...(s.afternoon?[['نهاية المدرسة',s.campusEnd]]:[]),[s.afternoon?'الوصول للمنزل':'نهاية الدوام',s.authorizedFinish||s.finish]].map(([title,t])=>'<div class="line step">'+esc(ui(title))+'<b dir="ltr">'+clockLabel(t)+'</b></div>').join('')).join('')+(!s?tr(' · لا يوجد جدول',' · No schedule'):''))+
 (r.partial?card('إجازة معتمدة · '+esc(parts[r.partial])):'')+
 (s?.morning||s?.afternoon?'<div class="rounds">'+[s.morning,s.afternoon].map((t,i)=>t?'<span>'+L(i?'afternoon':'morning')+' · حافلة '+esc(t.bus)+' · جولة '+esc(t.round)+(t.replacement?' · بديل':'')+'</span>':'').join('')+'</div>':'')+
 '<h3>خدمات سريعة</h3><div class="quick">'+['leave','permission','correction'].map((v,i)=>button(icon(['calendar','clock','pen'][i])+L(v),'form',v)).join('')+'</div>';
}
const purposes={personal:'مغادرة شخصية',medical:'موعد طبي',official:'مغادرة رسمية',outside:'مهمة خارجية مع عودة',late:'إذن تأخر',early:'انصراف مبكر'};
const permissionFields={minutes:'الحد لكل طلب بالدقائق',total:'الدقائق الشهرية',count:'العدد الشهري',lead:'مهلة التقديم بالدقائق',retro:'مهلة الأثر الرجعي بالأيام'};
const parts={full:'يوم كامل',first:'النصف الأول',last:'النصف الثاني'};
const kinds={paid:'مدفوعة',unpaid:'غير مدفوعة',duty:'مهمة رسمية'};
function policyEditor(c){
 const items=Object.entries(c.balances[balanceUser]||{});
 const optional=(label,k,v)=>input(label,k,'date',v||'').replace(' required','');
 return selectField('الموظف','balanceUser',settings.staff.map(u=>[u.uid?u.eid:'',u.name]),balanceUser)+
 '<p>أيام الاستحقاق السنوي · يبدأ الاستحقاق الشهري في أول الشهر. حدّد بداية الأهلية بعد انتهاء فترة التجربة.</p>'+
 items.map(([k,n],i)=>{
   const r=c.leaveRules?.[balanceUser]?.[k]||{};
   const num=(title,key,v,max=366,step=1)=>input(title,key+i,'number',v,'min="0" step="'+step+'" max="'+max+'"');
   const toggle=(label,key)=>'<label><input type="checkbox" name="'+key+i+'" '+(r[key]?'checked':'')+'>'+label+'</label>';
   return '<details><summary>'+esc(leaveLabel(k))+' · '+n+tr(' يوم',' days')+'</summary><div class="pair">'+
    num('الرصيد الافتتاحي','balance',n)+num('المكتسب شهرياً','monthly',r.monthly??0,31,.5)+
    num('سنة الترحيل','carryYear',r.carryYear??Number(state.today.slice(0,4)),2200)+num('المرحل لهذا العام','carry',r.carry??0,366,.5)+num('آخر شهر لاستخدام المرحّل','expires',r.expires??12,12)+
    optional('بداية الأهلية','eligible'+i,r.eligible)+optional('نهاية الأهلية','until'+i,r.until)+
    num('أقصى مدة متصلة · 0 بلا حد','limit',r.limit??0)+num('أيام الأثر الرجعي','retro',r.retro??0,36600)+
    selectField('التصنيف','classification'+i,Object.entries(kinds),r.classification||'paid')+num('تنبيه التأخير بالساعات','sla',r.sla??48,8760)+
    selectField('مفوّض مؤقت بصلاحية المراجعة','delegate'+i,[[0,'دون تفويض'],...settings.staff.filter(u=>u.eid!==balanceUser).map(u=>[u.uid,u.name])],r.delegate||0)+
    optional('حتى تاريخ','delegateEnd'+i,r.delegateEnd)+num('حفظ الوثيقة بالأيام','retain',r.retain??90,3650)+
    '</div><div class="days">'+toggle('السماح بنصف يوم','half')+toggle('احتساب العطل','calendar')+toggle('توصية قبل الاعتماد','recommend')+toggle('وثيقة إلزامية','evidence')+'</div></details>';
 }).join('')+button('إضافة نوع إجازة','category');
}
function collectPolicies(c,data){
 c.leaveRules={...c.leaveRules};
 const rules=c.leaveRules[balanceUser]={...c.leaveRules[balanceUser]};
 Object.keys(c.balances[balanceUser]||{}).forEach((k,i)=>{
   const r={};
   for(const key of ['monthly','carryYear','carry','expires','limit','retro','sla','retain','delegate'])r[key]=Number(data.get(key+i));
   for(const key of ['eligible','until','classification','delegateEnd'])r[key]=data.get(key+i);
   for(const key of ['half','recommend','calendar','evidence'])r[key]=data.has(key+i);
   c.balances[balanceUser][k]=Number(data.get('balance'+i));rules[k]=r;
 });
}
function balances(data,e=''){
 return Object.entries(data).map(([k,b],i)=>card('<div class="line"><b>'+esc(leaveLabel(k))+'</b><span class="badge">'+(b.classification==='duty'?'مهمة رسمية':tr('متاح '+b.available+' يوم',b.available+' days available'))+'</span></div>'+
 '<p>'+tr('افتتاحي ','Opening ')+b.opening+' · '+tr('مكتسب ','Earned ')+b.earned+' · '+tr('مرحّل ','Carried over ')+b.carry+' · '+tr('منتهي ','Expired ')+b.expired+' · '+tr('تسويات ','Adjustments ')+b.adjusted+'</p><small>'+tr('محجوز ','Reserved ')+b.pending+' · '+tr('مستخدم ','Used ')+b.approved+'</small>'+
 (e?button('تسوية الرصيد','adjust',e+'|'+i):''))).join('')||'<p>لم تُحدّد أرصدة. راجع شؤون الموظفين.</p>';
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
   selectField('<span class="sr">نوع الطلب</span>','queueType',[['all','كل الأنواع'],...['correction','leave','permission','overtime'].map(k=>[k,L(k)])],queueType)+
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
function requestInfo(r){
 if(r.type==='leave')return esc(leaveLabel(r.category))+' · '+esc(parts[r.part||'full'])+
   (r.classification?' · '+esc(kinds[r.classification]):'')+
   (r.batch&&r.from!==r.until?'<small><bdi>'+esc(r.from)+' – '+esc(r.until)+'</bdi></small>':'');
 if(r.type==='permission')return esc(purposes[r.purpose])+' <bdi dir="ltr">'+time(r.start)+' – '+time(r.finish)+'</bdi>';
 if(r.type==='correction')return L(r.key.split('-')[1])+' <bdi dir="ltr">'+time(r.effective)+'</bdi>';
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
     report=await api(query('monitor',{day:date}));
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
 return card('<div class="line"><b>'+esc(r.name)+' '+L(r.type)+' '+esc(r.category||purposes[r.purpose])+'</b><span class="badge">'+(pending&&needs?'بانتظار التوصية':L(r.status))+'</span></div>'+
 '<p>#'+esc(r.id)+' · '+esc(r.day)+' · '+(r.type==='leave'?(r.batch&&r.from!==r.until?'('+esc(r.from)+' — '+esc(r.until)+') ':'')+esc(parts[r.part||'full'])+' · '+esc(kinds[r.classification]||''):r.key?L(r.key.split('-')[1])+' '+time(r.effective):r.start?time(r.start)+' – '+time(r.finish):esc(r.minutes))+'</p>'+
 (pending&&r.deadline<state.now?'<strong class="urgent">تجاوز مهلة المراجعة</strong>':'')+
 '<p>'+esc(r.reason)+'</p>'+(r.evidence?button('تنزيل الوثيقة','evidence',key):'')+
 (r.history||[]).map(h=>'<p>'+L(h.status)+' · '+new Date(h.stamp*1000).toLocaleDateString(dateLocale)+' · '+esc(h.reason)+'</p>').join('')+
 (pending?decision('withdrawn','سحب'):''));
}
const datePicker=()=>'<input aria-label="التاريخ" type="date" id="oadate" value="'+esc(date)+'">';
function month(rows){
 if(!rows.length)return '';
 const total=k=>dur(rows.reduce((t,r)=>t+r[k],0));
 return card('<b>ملخص الشهر</b><p>أيام الدوام '+rows.filter(r=>r.slots.length&&!r.leave).length+' · أيام العمل المسجلة '+rows.filter(r=>r.worked).length+' · إجازة '+rows.filter(r=>r.leave).length+'</p><p>'+tr('العمل ','Worked ')+total('worked')+' · '+tr('بعد السماح ','After grace period ')+total('beyond')+' · '+tr('إضافي معتمد ','Approved overtime ')+total('approved')+'</p><div class="matrix">'+rows.map(r=>'<a href="#oa-'+r.d+'" title="'+status(r)+'" class="'+(r.conflict||r.pending?'warn':r.leave?'vac':r.worked?'done':'')+'">'+Number(r.d.slice(-2))+'</a>').join('')+'</div>')+
 rows.map(r=>'<div id="oa-'+r.d+'">'+card(summary(r))+'</div>').join('');
}
let area='staff', search='', kind='all', sheetPage=0;
const pageSize=12;
function clearFilters(){queueStatus='pending';queueType='all';queueOrder='oldest';issueVersion='all';issueFilter='all';search='';kind='all';sheetPage=0;}
const reportTypes={all:'كل الحالات',attention:'تحتاج متابعة',exit:'خروج غير مسجّل',present:'سجّل الحضور',missing:'دخول غير مسجّل',late:'تأخر بعد السماح',leave:'إجازة',open:'دوام جارٍ',pending:'طلبات معلّقة',conflict:'تعارض التكليف',extra:'وقت إضافي',none:'بلا جدول'};
function flags(r){
 const due=r.leave?[]:r.slots.filter(s=>(s.authorizedStart||s.start)<=report.cutoff);
 const missing=due.some(s=>!s.in);
 const exit=r.slots.some(s=>s.in&&!s.out&&(s.authorizedFinish||s.finish)<report.cutoff);
 return {attention:r.status==='gap'||missing||exit||r.conflict||r.pending>0,exit,present:!!due[0]?.in&&due[0].in<=report.cutoff,missing,late:r.beyond>0,leave:r.leave,
 open:r.slots.some(s=>s.in&&!s.out),pending:r.pending>0,conflict:r.conflict,extra:r.extra>0,none:!r.slots.length&&!r.leave};
}
function dayLabel(r){
 const f=flags(r);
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
 const links=[
 ['staff',has('view')?'السجل اليومي':has('final_reports')?'الكشوف الشهرية':'الموظفون',has('view')||has('final_reports')||has('transport')],
 ['queue','الطلبات',has('review')||has('leave')||has('overtime'),queue.filter(r=>r.status==='pending').length],
 ['devices','الأجهزة',has('manage_browsers'),devices.filter(b=>b.status==='pending').length],
 ['board','الجولات',has('transport'),urgent],
 ['accounts','أرصدة الإجازات',has('leave')],
 ['morning','التقرير الصباحي',has('view')],['issues','سجل المشاكل التقنية',has('audit'),(report.issues||[]).filter(u=>u.open).length],['audit','التدقيق',has('audit')]
 ].filter(x=>x[2]);
 if(!links.some(x=>x[0]===area)){area=links[0][0];clearFilters();}
 const daily=area==='staff'&&has('view');
 const counts=daily?staff.map(u=>flags(u.row)):[];
 const rate=report.due?Math.round(report.arrived*100/report.due):null;
 const metrics=[['present','سجّل الحضور','green'],['missing','دخول غير مسجّل','red'],['late','تأخر بعد السماح','amber'],['leave','إجازة','purple']];
 return `<div class="monitor">
 <div class="mbar"><h2>متابعة الدوام</h2><div class="mtools">${datePicker()}${button('تحديث','reload')}</div></div>
 <div class="mlinks">${links.map(([id,label,,n])=>button(label+(n?' <span>'+n+'</span>':''),'area',id,id===area?'current':'')).join('')}</div>
 ${urgent&&has('transport')&&area!=='board'?button('جولات تحتاج إلى متابعة فورية · '+urgent,'area','board','urgent'):''}
 ${daily?`<div class="mstats"><div class="mrate"><span>نسبة الحضور</span><strong>${rate===null?'—':rate+'%'}</strong><progress max="100" value="${rate||0}"></progress><small>${rate===null?'لا يوجد دوام مستحق':report.arrived+tr(' من أصل ',' of ')+report.due+tr(' حتى الآن',' so far')}</small></div>${metrics.map(([id,label,color])=>button('<span>'+label+'</span><strong>'+counts.filter(f=>f[id]).length+'</strong><small>عرض الأسماء ←</small>','metric',id,color)).join('')}</div>`:''}
 ${area==='issues'?issueMetrics():''}
 <div class="mpanel${area==='queue'?' q-panel':''}">${area==='queue'?queueControls():`<div class="mbar">
 ${area==='board'?'':`<input type="search" id="oafilter" aria-label="بحث بالاسم أو الرقم" placeholder="${area==='morning'?'بحث بالاسم':'بحث بالاسم أو الرقم'}" value="${esc(search)}">`}
 ${daily?selectField('<span class="sr">الحالة</span>','reportType',Object.entries(reportTypes),kind)+button('تحتاج متابعة · '+counts.filter(f=>f.attention).length,'metric','attention','attention'):''}
 <div class="mtools">${button('طباعة','print')}${area==='staff'&&has('export')&&(has('view')||has('final_reports'))?button('تصدير CSV','export'):''}</div></div>`}
 <div id="mresults"></div></div></div>`;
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
 <td class="condition"><span class="pill ${color}">${esc(ui(label))}</span>${r.calendar?.name?'<small>'+esc(r.calendar.name)+'</small>':''}${(r.flags||[]).map(k=>'<small>'+({late:'متأخر',early:'خروج مبكر',pending:'قيد المراجعة',partial:'إجازة جزئية',permission:'إذن'}[k]||'')+'</small>').join('')}${flag?'<small class="oa-review">'+flag+'</small>':''}</td>`;
 }else if(has('final_reports'))cells=['worked','deficit','approved'].map((k,i)=>'<td class="punch" data-title="'+esc(ui(headers[i+1]))+'">'+(t?dur(t[k]):'—')+'</td>').join('');
 return `<tr><th scope="row">${esc(u.name)} <small dir="ltr">#${esc(u.eid)}</small></th>${cells}<td class="more">${button('تفاصيل<span class="sr"> '+esc(u.name)+'</span>','staffInfo',u.eid)}</td></tr>`;
 }).join('')}</tbody></table>`;
}
function itemHtml(u){
 switch(area){
 case 'issues':return issueCard(u);
 case 'devices':return card('<div class="line"><b>'+esc(u.name)+'</b>'+L(u.status)+'</div>'+requestNumber(u.ref)+' · '+new Date(u.stamp*1000).toLocaleDateString(dateLocale,{timeZone:'Asia/Amman'})+' '+clockLabel(u.stamp)+' '+({pending:['approved','rejected'],approved:['suspended','revoked'],suspended:['revoked']}[u.status]||[]).map(v=>button(L(v),'browser',u.eid+'|'+u.ref+'|'+v)).join(''));
 case 'accounts':return '<details><summary>'+esc(u.name)+'</summary>'+button('حركات الرصيد','ledger',u.eid)+balances(u.balance,u.eid)+'</details>';
 case 'morning':return card(esc(u.name)+' · '+({present:'حضور',missing:'غير مؤكد',boarding:'صعود غير مسجل',leave:'إجازة',late:'متأخر'})[u.group]);
 case 'audit':if(u.kind==='result')return card(esc(u.name)+' · '+time(u.stamp)+' · '+tr('محاولة تسجيل رقم ','Punch attempt #')+esc(u.ref)+' · '+esc(releaseName(u.release||'unknown'))+' · <b>'+L(u.outcome)+'</b>'+(u.interface?' · '+(u.interface==='lite'?tr('مبسّط','Basic'):tr('كامل','Full')):''));
 return card(esc(u.name)+' · '+time(u.stamp)+' · '+esc(u.kind)+' #'+u.id+' · '+esc(u.actor)+' '+L(u.status||u.outcome));
 }
}
function renderList(printing=false){
 const target=root.querySelector('#mresults');
 if(!target)return;
 if(area==='queue')return renderQueue(target,printing);
 if(area==='board'){target.innerHTML=transportBoard();return;}
 const all=filteredItems(),total=all.length;
 sheetPage=Math.min(sheetPage,Math.max(0,Math.ceil(total/pageSize)-1));
 const start=printing?0:sheetPage*pageSize;
 const items=printing?all:all.slice(start,start+pageSize);
 const note={staff:has('view')?tr('آخر تحديث ','Last updated ')+time(report.cutoff)+(report.later?tr(' · فترات لاحقة فائتة ',' · Later missed periods ')+report.later:''):'',morning:'التقرير المحفوظ · 08:00'}[area]||'';
 const filtered=kind!=='all'||search||issueFilter!=='all'||issueVersion!=='all';
 const count=total?(start+1)+' – '+(start+items.length)+tr(' من ',' of ')+total:'0 نتائج';
 target.innerHTML=(printing?'<h3>'+esc(root.querySelector('.mlinks .current').textContent)+' · '+esc(date)+' · '+esc(reportTypes[kind])+' '+esc(search)+'</h3>':'')+'<div class="mbar minfo"><span role="status">'+count+'</span>'+note+(filtered?button('مسح الفلاتر','resetList'):'')+(area==='morning'?button('عرض تقرير 08:00','digest'):'')+'</div>'+
 (items.length?(area==='staff'?staffTable(items):items.map(itemHtml).join('')):'<p class="mempty">'+(filtered?'لا توجد نتائج مطابقة.':area==='morning'?'لا يوجد تقرير محفوظ لهذا الحساب في التاريخ المحدد.':'لا توجد سجلات لعرضها.')+'</p>')+
 (total>pageSize&&!printing?'<div class="mpages">'+(start?button('السابق','turn',sheetPage-1):'')+tr(' صفحة ',' Page ')+(sheetPage+1)+tr(' من ',' of ')+Math.ceil(total/pageSize)+' '+(start+pageSize<total?button('التالي','turn',sheetPage+1):'')+'</div>':'');
 root.querySelectorAll('[data-op=metric]').forEach(b=>b.setAttribute('aria-pressed',String(kind===b.dataset.value)));
}
function filterReport(){
 kind=root.querySelector('[name=reportType]')?.value||'all';
 search=root.querySelector('#oafilter')?.value||'';
 sheetPage=0;renderList();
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
 (has('correct')?button('تصحيح','correct',id):'')+
 (has('transport')?button('تكليف جولة','trip',id)+button('تكليف يدوي','manual',id):'')+
 (u.stage?'<h3>'+esc(date.slice(0,7))+' · '+L(u.stage)+'</h3>'+(next[u.stage]||[]).filter(has).map(v=>button(L(v),'period',id+'|'+v)).join(''):'')+
 (u.row?button('عرض سجل الشهر','profile',id)+'<div class="mhistory"></div>':'');
 root.append(dialog);dialog.onclose=()=>dialog.remove();openDialog(dialog);
}
window.addEventListener('beforeprint',()=>renderList(true));
window.addEventListener('afterprint',()=>renderList());
let model, panel=0, selectedPlan=0, scopeUser='', balanceUser='';
let calendarEditor;
function calendarLinks(c){
 const cal=c.calendarRules;
 if(!cal)return 0;
 return cal.rules.length+cal.groups.filter(g=>g.template).length+cal.individuals.length+cal.holidays.length+cal.duties.length;
}
const sections=['الموقع والتسجيل','الجداول والعطل','سياسات الدوام','التجربة المحدودة','صلاحيات المتابعة','أرصدة الإجازات','التقرير الصباحي','تقويم الموظفين','المراجعة والنشر'];
const modes={off:'غير مفعّل',pilot:'تجربة محدودة',active:'تفعيل عام',suspended:'إيقاف مؤقت'};
function newPlan(){
 const year=settings.calendar.find(y=>y.start<=state.today&&y.end>=state.today);
 const end=new Date(state.today);end.setUTCFullYear(end.getUTCFullYear()+1);
 return {name:'الدوام المدرسي',from:state.today,to:year?.end||end.toISOString().slice(0,10),days:[0,1,2,3,4],priority:0,staff:[],shifts:[['07:30','14:30','school']]};
}
const cloneSettings=value=>JSON.parse(JSON.stringify(value));
function initModel(){
 panel=0;
 model=cloneSettings(settings.draft||(settings.version?settings.settings:{mode:'off',validity:365,late:10,early:5,window:90,pilot:[],scope:{},balances:{},sites:{},plans:[]}));
 for(const k of ['sites','scope','balances'])model[k]={...model[k]};
 if(model.clockTolerance==null)model.clockTolerance=120;
 model.sites.school={radius:100,accuracy:35,...model.sites.school,...settings.campus};
 calendarEditor=window.OlamaCalendar?.({esc,button,selectField,api,settings,today:state.today,staff:settings.staff,model});
 model.plans.forEach((p,i)=>p.name=p.name??tr('جدول ','Schedule ')+(i+1));selectedPlan=0;scopeUser=String(settings.staff[0]?.uid||'');balanceUser=settings.staff[0]?.eid||'';
}
function selectField(label,name,options,value){
 return '<label>'+label+'<select name="'+name+'">'+options.map(([k,v])=>'<option value="'+esc(k)+'" '+(String(value)===String(k)?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>';
}
function recipientGroups(){
 const selected=model.digest||[];
 const roster=new Map(settings.staff.map(u=>[u.eid,u]));
 const eligible=[],missing=[],unscoped=[],invalid=[];
 for(const u of settings.staff){
  if(u.digestAccess==='admin')eligible.push(u);
  else if(u.digestAccess!=='view')missing.push(u);
  else if(!(model.scope[u.uid]||[]).some(id=>roster.has(id)))unscoped.push(u);
  else eligible.push(u);
 }
 for(const id of selected){
  const person=roster.get(id);
  if(!eligible.includes(person))invalid.push({id,name:person?.name||'موظف',reason:!person?'حساب غير نشط أو غير مرتبط':missing.includes(person)?'صلاحية متابعة الدوام غير متاحة':'حدّد نطاق المتابعة في الخطوة 5'});
 }
 return {eligible,missing,unscoped,invalid};
}
function recipientWarning(invalid){
 if(!invalid.length)return '';
 return '<div role="alert" class="urgent" tabindex="-1"><b>تعذّر اعتماد المستلمين التاليين</b><ul>'+
 invalid.map(u=>'<li>'+esc(u.name)+' ('+esc(u.id)+') — '+u.reason+'</li>').join('')+
 '</ul>امنح صلاحية متابعة الدوام في Olama Users، ثم حدّث الصلاحيات. يمكنك أيضاً إزالة غير المؤهلين من التقرير فقط.</div>';
}
function recipientPanel(){
 const {eligible,missing,unscoped,invalid}=recipientGroups();
 const list=(title,users)=>users.length?'<details><summary>'+title+' ('+users.length+')</summary><ul>'+users.map(u=>'<li>'+esc(u.name)+' ('+esc(u.eid)+')</li>').join('')+'</ul></details>':'';
 return '<p>يُعرض تقرير الساعة 08:00 بتوقيت عمّان للمستلمين المحددين داخل المنصة. اترك القائمة فارغة لإيقافه.</p>'+
 recipientWarning(invalid)+button('تحديث الصلاحيات','refreshRecipients')+
 (invalid.length?button('إزالة غير المؤهلين من التقرير','removeRecipients'):'')+
 '<h3>'+tr('المستلمون المؤهلون (','Eligible recipients (')+eligible.length+')</h3>'+
 (eligible.length?people(model.digest||[],eligible):'<p>لا يوجد مستلمون مؤهلون حالياً.</p>')+
 list(tr('بلا صلاحية متابعة الدوام في إدارة المستخدمين','No attendance monitoring permission in User access'),missing)+list('بلا نطاق متابعة في الخطوة 5',unscoped);
}
function recipientReview(){
 const {eligible,invalid}=recipientGroups();
 const names=eligible.filter(u=>model.digest?.includes(u.eid)).map(u=>esc(u.name)+' ('+esc(u.eid)+')');
 return '<p>'+tr('مستلمو التقرير الصباحي · ','Morning report recipients · ')+names.length+'</p><p>'+names.join('، ')+'</p>'+
 recipientWarning(invalid)+(invalid.length?button('مراجعة المستلمين','panel',6):'');
}
async function refreshRecipients(){
 const fresh=await api('settings');
 settings.staff=fresh.staff;
}
function people(ids,staff=settings.staff){
 return '<div class="line"><input type="search" id="personSearch" placeholder="ابحث بالاسم أو الرقم">'+button('تحديد الظاهر','all')+button('إلغاء التحديد','none')+'</div><div class="people">'+staff.map(u=>'<label><input type="checkbox" name="member" value="'+esc(u.eid)+'" '+(ids.includes(u.eid)?'checked':'')+'>'+esc(u.name)+' <small>'+esc(u.eid)+'</small></label>').join('')+'</div>';
}
function fields(){
 const c=model,p=c.plans[selectedPlan],site=c.sites.school;
 const num=(title,k,val,max,min=0)=>input(title,k,'number',val,'min="'+min+'" max="'+max+'"');
 switch(panel){
 case 0:return selectField('حالة التسجيل عند النشر','mode',Object.entries(modes),c.mode)+
 '<div class="campus">'+icon('school')+' <b>أكاديمية علماء المستقبل</b><p>موقع المدرسة الثابت</p><bdi dir="ltr">'+esc(site.lat)+', '+esc(site.lng)+'</bdi></div><div class="pair">'+num('نصف القطر بالمتر','radius',site.radius,5000,1)+num('أقصى خطأ بالمتر','accuracy',site.accuracy,500,1)+'</div>'+
 selectField(tr('التسامح مع اختلاف توقيت الجهاز','Device clock tolerance'),'clockTolerance',
   [[30,tr('صارم · 30 ثانية','Strict · 30 seconds')],[60,tr('متوازن · 60 ثانية','Balanced · 60 seconds')],[120,tr('مرن · 120 ثانية (الافتراضي)','Flexible · 120 seconds (default)')]],c.clockTolerance)+
 '<p>'+tr('ينطبق على فرق الساعة فقط. يجب أن تكون قراءة الموقع خلال آخر 30 ثانية. يُعتمد وقت الخادم لتسجيل الدوام.','Only the clock difference is compensated. Location must be at most 30 seconds old. Attendance uses server time.')+'</p>';
 case 7:return calendarEditor.render();
 case 1:if(!p)return button('تقويم الموظفين والنماذج','panel',7)+button('＋ جدول مباشر','addPlan')+button('＋ عطلة','holiday');
 return selectField('الجدول','plan',c.plans.map((x,i)=>[i,x.name||tr('جدول ','Schedule ')+(i+1)]),selectedPlan)+button('＋ جدول جديد','addPlan')+button('＋ عطلة','holiday')+(c.plans.length?button('حذف الجدول','removePlan'):'')+
 '<div class="pair">'+input('اسم المجموعة أو المناسبة','title','text',p.name||tr('جدول ','Schedule ')+(selectedPlan+1))+num('الأولوية · الأعلى يُطبّق أولاً','priority',p.priority??0,999)+input('من','from','date',p.from)+input('إلى','to','date',p.to)+'</div>'+
 '<div class="days">'+['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'].map((n,i)=>'<label><input type="checkbox" name="weekday" value="'+i+'" '+(p.days.includes(i)?'checked':'')+'>'+n+'</label>').join('')+'</div>'+
 (p.shifts.length?p.shifts.map(([a,b],i)=>'<div class="pair">'+input('بداية الفترة '+(i+1),'start','time',a)+input('النهاية','finish','time',b)+'</div>').join(''):'<p>عطلة بلا فترات عمل</p>')+button('إضافة فترة','addShift')+(p.shifts.length?button('حذف آخر فترة','removeShift'):'')+'<h3>الموظفون المشمولون</h3>'+people(p.staff);
 case 2:return '<div class="pair">'+num('سماح الحضور بالدقائق','late',c.late,120)+num('سماح الانصراف بالدقائق','early',c.early,120)+num('نافذة التسجيل بالدقائق','window',c.window,240,1)+num('مدة الاعتماد على الخادم بالأيام','validity',c.validity,730,1)+'</div><p>قد يحذف المتصفح ملف الاعتماد قبل انتهاء المدة، وقد يلزم طلب اعتماد جديد. يحدّ Chrome صلاحية الملف إلى 400 يوم.</p><h3>المغادرات</h3><p>اترك الحقل فارغاً دون حد.</p><div class="pair">'+Object.entries(permissionFields).map(([k,title])=>num(title,k,c.permissions?.[k]??'',44640).replace(' required','')).join('')+'</div>';
 case 3:return '<p>اختر موظفين لهم جدول عمل. يسري الاختيار في وضع التجربة فقط.</p>'+people(c.pilot);
 case 4:return selectField('المسؤول','scopeUser',settings.staff.map(u=>[u.uid,u.name]),scopeUser)+'<p>حدّد الموظفين الذين يحق للمسؤول متابعتهم ضمن صلاحيات دوره في إدارة المستخدمين.</p>'+people(c.scope[scopeUser]||[]);
 case 5:return policyEditor(c);
 case 6:return recipientPanel();
 case 8:return button('تقويم الموظفين وفحص التغطية','panel',7)+'<p>تكليفات التقويم والعطل · '+calendarLinks(c)+'</p>'+recipientReview()+'<h3>'+modes[c.mode]+'</h3><p>'+tr('نطاق المدرسة ','School radius ')+esc(site.radius)+tr(' م · الدقة ',' m · Accuracy ')+esc(site.accuracy)+tr(' م · فرق الساعة ±',' m · Clock tolerance ±')+esc(c.clockTolerance)+tr(' ث · المشاركون في التجربة ',' s · Pilot participants ')+c.pilot.length+'</p>'+c.plans.map(x=>card('<b>'+esc(x.name||tr('جدول','Schedule'))+' · '+x.staff.length+tr(' موظف',' staff')+'</b><p>'+esc(x.from)+' — '+esc(x.to)+'</p><bdi>'+esc(x.shifts.map(a=>a.slice(0,2).join(' – ')).join(' / ')||'عطلة')+'</bdi>')).join('')+'<p>تسري التغييرات فور النشر. راجع الجداول قبل التفعيل.</p>'+button('نشر الإعدادات','publish','','save');
 }
}
function collect(){
 const f=root.querySelector('#oaeditor');if(!f)return;
 const data=new FormData(f),c=model,p=c.plans[selectedPlan];
 const number=k=>data.get(k)===''?null:Number(data.get(k));
 if(panel===0){c.mode=data.get('mode');c.clockTolerance=number('clockTolerance');for(const k of ['radius','accuracy'])c.sites.school[k]=number(k);}
 if(panel===7)calendarEditor.collect(f);
 if(panel===1&&p)Object.assign(p,{name:data.get('title'),priority:number('priority'),from:data.get('from'),to:data.get('to'),days:data.getAll('weekday').map(Number),staff:data.getAll('member'),shifts:data.getAll('start').map((a,i)=>[a,data.getAll('finish')[i],p.shifts[i]?.[2]||'school'])});
 if(panel===2)for(const k of ['late','early','window','validity'])c[k]=number(k);
 if(panel===2)c.permissions=Object.fromEntries(Object.keys(permissionFields).filter(k=>data.get(k)!=='').map(k=>[k,number(k)]));
 if(panel===6){
  // Keep stale selections until the administrator explicitly removes them.
  const stale=recipientGroups().invalid.map(u=>u.id);
  c.digest=[...new Set([...data.getAll('member'),...stale])];
 }
 if(panel===3)c.pilot=data.getAll('member');
 if(panel===4&&scopeUser)c.scope[scopeUser]=data.getAll('member');
 if(panel===5&&balanceUser)collectPolicies(c,data);

}
function setup(){
 return '<div class="heading"><div><small>إدارة الدوام والإجازات</small><h2>إعدادات الدوام</h2></div><span class="badge">'+esc(ui(modes[settings.settings.mode]))+' · '+tr('الإصدار ','Version ')+esc(settings.version)+(settings.published?' · '+new Date(settings.published*1000).toLocaleDateString(dateLocale,{timeZone:'Asia/Amman'})+' · '+tr('حساب ','Account ')+esc(settings.author):'')+'</span></div>'+
 '<div class="workspace"><aside>'+sections.map((s,i)=>button((i+1)+'　'+s,'panel',i,i===panel?'selected':'')).join('')+'</aside><section>'+
 selectField('الانتقال إلى','jump',sections.map((s,i)=>[i,s]),panel)+'<progress max="9" value="'+(panel+1)+'"></progress><h2>'+sections[panel]+'</h2><form id="oaeditor">'+fields()+'</form><p id="feedback" role="status">'+(settings.revision?'مسودة خاصة محفوظة · لم تُنشر بعد':'')+'</p><div class="line">'+button('حفظ مسودة','draft')+(panel<8?button('التالي ←','panel',panel+1,'save'):button('السابق','panel',7))+'</div></section></div>';
}
function redraw(){
 root.querySelector('.body').innerHTML=setup();
 root.querySelector('#oaeditor').onsubmit=ev=>ev.preventDefault();
}
function validateModel(){
 const c=model,s=c.sites.school;
 for(const [k,min,max] of [['validity',1,730],['window',1,240],['late',0,120],['early',0,120]]){
  if(!Number.isInteger(c[k])||c[k]<min||c[k]>max)return [2,'أدخل قيماً صحيحة لسياسات الدوام'];
 }
 if(![30,60,120].includes(c.clockTolerance))return [0,tr('تحقق من فرق توقيت الجهاز','Check device clock tolerance')];
 if(!(s.radius>=1&&s.radius<=5000&&s.accuracy>=1&&s.accuracy<=500))return [0,'تحقق من نصف القطر ودقة الموقع'];
 for(const [i,p] of c.plans.entries()){
  if(!p.name||!p.from||!p.to||p.to<p.from||!p.days.length||!p.staff.length||p.shifts.some(([a,b])=>!a||!b||a===b)){
    selectedPlan=i;return [1,'أكمل اسم الجدول والتواريخ والأيام والموظفين وتحقق من الفترات'];
  }
 }
 if(!calendarLinks(c)&&c.mode==='pilot'&&(!c.pilot.length||c.pilot.some(id=>!c.plans.some(p=>p.shifts.length&&p.staff.includes(id)))))return [3,'اختر مشاركين لديهم جداول عمل'];
}
async function load(){
 refreshAt=Infinity;
 state=await api(query('state',page==='history'||page==='requests'?{day:date||state.today,month:1}:{_ts:Date.now()}));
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
 if(!available.includes(page))page=available[0];
 if(page==='settings'){settings=await api('settings');initModel();}
 if(page==='monitor')report=await api(query('monitor',{day:date}));
 const contents={home,settings:setup,monitor,history:()=>datePicker()+month(state.history),requests:()=>datePicker()+(state.notices||[]).map(n=>card(esc(n.day)+' · '+esc(ui(n.text))+' '+L(n.status))).join('')+button('طلب وقت إضافي','form','overtime')+state.requests.map(r=>req(r)).join(''),account:()=>card('<h2>'+esc(state.person.name)+'</h2>'+tr('متصفح ','Browser ')+L(state.device)+' '+esc(state.code)+' '+requestNumber(state.browserRef)+'<h3>رصيد الإجازات</h3>'+button('حركات الرصيد','ledger',state.person.eid)+balances(state.balance)+'<p>نطلب موقعك عند التسجيل المدرسي فقط. يحتفظ المسؤولون المخولون بنتيجة التحقق، دون إحداثياتك. يمكنك طلب تصحيح عند تعذر التسجيل.</p>'+button('تسجيل الخروج','logout'))};
 root.className=['settings','monitor'].includes(page)?'wide':'';
 root.innerHTML='<header><b>'+icon('school')+' علماء المستقبل</b>'+(state.person&&!root.className?'<span class="avatar">'+esc(state.person.name[0])+'</span>':'')+(root.className==='wide'?'<a class="stafflink" href="'+esc(oaPortal.portal)+'" target="_blank" rel="noopener">فتح بوابة دوامي ↗</a>':'')+(state.person?button(icon('bell')+'<span class="sr">الطلبات</span>','tab','requests'):'')+'</header><div class="body">'+(contents[page]?.()||'لا توجد صلاحية عرض')+'</div><nav>'+available.map(k=>button(icon(tabs[k][1])+tabs[k][0],'tab',k,page===k?'selected':'')).join('')+'</nav>';
 if(page==='home'){showFailure();phone.connection();}
 if(page==='monitor')renderList();
 if(page==='settings')root.querySelector('#oaeditor').onsubmit=ev=>ev.preventDefault();
 tick();
}
function openDialog(dialog){
 if(typeof dialog.showModal==='function')return dialog.showModal();
 dialog.classList.add('legacy-dialog');
 dialog.setAttribute('role','dialog');
 dialog.setAttribute('open','');
 dialog.close=()=>dialog.remove();
 dialog.querySelector('input,select,button')?.focus();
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
 (type==='correction'?choose('الحركة','movement',[movement,...['in','out','exit','return'].filter(v=>v!==movement)])+input('الوقت','clock','time',time(state.now)):'')+
 (type==='permission'?selectField('نوع المغادرة','purpose',Object.entries(purposes),'personal')+input('من','start','time')+input('إلى','finish','time'):'')+
 (['permission','correction'].includes(type)?input('رقم الفترة (الأولى 0)','slot','number',slot,'min="0"'):'')+
 (type==='leave'?input('حتى تاريخ','until','date',state.today)+selectField('نوع الإجازة','category',Object.entries(state.balance).map(([k,b])=>[k,k+' · '+(b.classification==='duty'?'مهمة رسمية':'متاح '+b.available)+(b.evidence?' · وثيقة مطلوبة':'')]),'')+selectField('مدة الإجازة','part',Object.entries(parts),'full')+'<label>وثيقة خاصة · PNG أو JPEG<input type="file" name="document" accept="image/png,image/jpeg"></label>':'')+
 (type==='overtime'?input('الدقائق','minutes','number','','min="1"'):'');
 if(type==='leave'&&!Object.keys(state.balance).length)throw Error('لم تُحدّد أنواع الإجازة لهذا الحساب. راجع شؤون الموظفين.');
 sheet(L(type),fields,async data=>{
   if(type==='leave'){
     if(data.part!=='full'&&data.day!==data.until)throw Error('حدد يوماً واحداً لإجازة نصف اليوم');
     data.document=await attach(data.document);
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
   }else if(root.querySelector('header'))alert(ui(e.message));
   else root.innerHTML=card('<p role="alert">'+esc(e.message)+'</p>'+button('إعادة المحاولة','reload')+phone.modeLink());
 }
 finally{busy=false;root.removeAttribute('aria-busy');}
}
root.onclick=ev=>{
 const b=ev.target.closest('button[data-op]');if(!b)return;
 const value=b.dataset.value,[e,ref,status]=value.split('|');
 run(async()=>{
 if(['preview','period','correct','trip','manual'].includes(b.dataset.op))b.closest('.mdetail')?.close();
 switch(b.dataset.op){
 case 'tab':page=value;date=state.today;area='staff';clearFilters();break;
 case 'area':case 'resetList':
   if(value)area=value;
   clearFilters();root.querySelector('.body').innerHTML=monitor();renderList();return;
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
 case 'staffInfo':return staffInfo(value);
 case 'preview':{
   const u=report.staff.find(u=>u.eid===value);
   const dialog=document.createElement('dialog');
   const view={...state,person:u,day:u.row,eligible:true,device:'approved',now:report.cutoff||state.now};
   dialog.innerHTML=button('إغلاق','dismiss')+'<p>معاينة للقراءة فقط · '+esc(date)+' · بافتراض متصفح معتمد</p><div class="preview" inert>'+home(view)+'</div>';
   const clock=dialog.querySelector('time');if(clock)clock.textContent=clockLabel(view.now);
   dialog.querySelectorAll('.preview button').forEach(el=>el.disabled=true);
   dialog.onclose=()=>dialog.remove();root.append(dialog);openDialog(dialog);return;
 }
 case 'profile':{
   const data=await api(query('monitor',{day:date,employee:value}));
   b.nextElementSibling.innerHTML=month(data.staff[0]?.history||[])||'لا توجد بيانات';
   b.hidden=true;return;
 }
 case 'logout':location.assign(oaPortal.logout);return;
 case 'print':window.print();return;
 case 'export':return download();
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
 case 'refreshRecipients':collect();await refreshRecipients();redraw();return;
 case 'removeRecipients':{
   collect();
   const allowed=new Set(recipientGroups().eligible.map(u=>u.eid));
   model.digest=model.digest.filter(id=>allowed.has(id));
   redraw();return;
 }
 case 'cal':collect();await calendarEditor.act(e,ref);redraw();return;
 case 'panel':collect();panel=Number(value);redraw();return;
 case 'all':case 'none':
   root.querySelectorAll('.people label:not([hidden]) input').forEach(el=>el.checked=b.dataset.op==='all');return;
 case 'addPlan':case 'holiday':{
   collect();const p=newPlan();
   if(b.dataset.op==='holiday')Object.assign(p,{name:'عطلة',to:p.from,priority:100,days:[0,1,2,3,4,5,6],shifts:[]});
   selectedPlan=model.plans.push(p)-1;redraw();return;
 }
 case 'removePlan':if(confirm(ui('حذف الجدول من المسودة؟'))){model.plans.splice(selectedPlan,1);selectedPlan=0;redraw();}return;
 case 'addShift':case 'removeShift':{
   collect();const shifts=model.plans[selectedPlan].shifts;
   if(b.dataset.op==='addShift')shifts.push(['','','school']);else shifts.pop();
   redraw();return;
 }
 case 'category':{
   collect();const name=prompt(ui('نوع الإجازة · سنوية، مرضية، طارئة، دون راتب، أمومة، أبوة، وفاة، زواج، مهمة رسمية أو تعويضية'))?.trim();
   if(name&&balanceUser){const a=model.balances[balanceUser]={...model.balances[balanceUser]};if(!(name in a))a[name]=0;redraw();}
   return;
 }
 case 'draft':{
   collect();const r=await api('draft',{settings:model,version:settings.version,revision:settings.revision||0});
   settings.revision=r.revision;settings.draft=cloneSettings(model);if(panel===7)redraw();root.querySelector('#feedback').textContent='تم حفظ المسودة دون تغيير الدوام المنشور';return;
 }
 case 'publish':{
   if(model.digest?.length){
     await refreshRecipients();
     if(recipientGroups().invalid.length){
       panel=6;redraw();root.querySelector('[role="alert"]').focus();return;
     }
   }
   const error=validateModel();
   if(error){panel=error[0];redraw();const msg=root.querySelector('#feedback');msg.textContent=error[1];msg.scrollIntoView({block:'center'});return;}
   let review='';
   if(calendarLinks(model)||model.calendarRules?.service.length){
     const preview=await calendarEditor.check(state.today.slice(0,7));
     const gaps=preview.rows.filter(r=>r.gaps.some(d=>d>=state.today));
     review='<p>تكليفات التقويم · '+calendarLinks(model)+' · موظفون بلا تغطية من اليوم حتى نهاية الشهر · '+gaps.length+'</p>';
     if(gaps.length)review+='<p role="alert">راجع تقويم الموظفين. تتطلب الأيام بلا جدول مراجعة عند تجهيز الشهر عند تطبيق التكليفات.</p>';
   }
   return sheet('تأكيد النشر · '+modes[model.mode],review+'<p>الجداول المباشرة · '+model.plans.length+'</p>',data=>api('publish',{version:settings.version,revision:settings.revision||0,settings:model,...data}));
 }
 case 'trip':case 'manual':return tripForm(value,b.dataset.op==='manual');
 case 'replace':case 'cancel':case 'cancelSeries':{
   const t=report.board.find(x=>String(x.id)===value),operation=b.dataset.op;
   const replace=operation==='replace';
   const choices=report.staff.filter(u=>u.eid!==t.employee).map(u=>[u.eid,u.name]);
   if(replace&&!choices.length)throw Error('اختر عرض الجميع للوصول إلى البدلاء');
   return sheet(b.textContent+' · '+date,replace?selectField('البديل','employee',choices,'')+input('الوقت','clock','time',t.clock)+input('هامش التسجيل','window','number',t.window||30):'<p>حافلة '+esc(t.bus)+' · '+esc(t.name)+'</p>',data=>api('trip',{...t,...data,version:t.id,day:date,operation}));
 }
 case 'ledger':{
  const year=date.slice(0,4);
  const data=await api(query('ledger',{employee:value,day:date}));
  const names={reserved:'حجز',consumed:'استخدام',released:'تحرير',reversed:'عكس',recommended:'توصية',adjusted:'تسوية'};
  const dialog=document.createElement('dialog');
  dialog.innerHTML=button('إغلاق','dismiss')+'<h2>حركات الرصيد · '+esc(year)+'</h2>'+balances(data.balance)+data.entries.map(x=>card('<b>'+names[x.operation]+' · '+esc(leaveLabel(x.category))+' · '+x.units+tr(' يوم',' days')+'</b><p>'+esc(x.day)+' · #'+x.ref+'</p>')).join('');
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
   return sheet(esc(account.name)+' · '+esc(category),input('أيام التسوية الموجبة أو السالبة','amount','number','','step="0.5"')+(has('overtime')?input('رقم اعتماد الإضافي للتحويل التعويضي فقط','overtime','number').replace(' required',''):''),data=>api('adjust',{...data,category,employee:e,day:date}));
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
 if(page==='settings'&&panel===7&&t.name.startsWith('cal-off')){collect();redraw();return;}
 if(page==='settings'&&panel===7&&t.name==='cal-index'){
   collect();calendarEditor.act('index',t.value);redraw();return;
 }
 if(page==='settings'&&panel===7&&['cal-month','cal-employee'].includes(t.name)){
   collect();calendarEditor.act('tab','preview');redraw();return;
 }
 if(t.name==='reportType')filterReport();
 if(page==='settings'&&['plan','scopeUser','balanceUser','jump'].includes(t.name)){
  collect();
  if(t.name==='plan')selectedPlan=Number(t.value);
  if(t.name==='jump')panel=Number(t.value);
  if(t.name==='scopeUser')scopeUser=t.value;
  if(t.name==='balanceUser')balanceUser=t.value;
  redraw();return;
 }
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
setInterval(()=>{if(navigator.onLine!==false&&(page==='home'||(page==='monitor'&&date===state.today&&area==='staff'&&!search&&kind==='all'&&!root.querySelector('.monitor input:focus,.monitor select:focus,.monitor button:focus-visible')))&&!document.hidden&&!root.querySelector('dialog,#oa-check'))run(load);},60000);
window.addEventListener('online',()=>{if(!root.querySelector('header'))run(load);else refreshHome();});
phone.started=true;
run(load);
})();

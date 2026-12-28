(()=>{
'use strict';
const root=document.getElementById('oa');
if(!root)return;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const time=t=>t?new Date(t*1000).toLocaleTimeString('en-GB',{timeZone:'Asia/Amman',hour:'2-digit',minute:'2-digit'}):'—';
const dur=t=>Math.floor(t/3600)+':'+String(Math.floor(t/60)%60).padStart(2,'0');
const labels={morning:'صباحية',afternoon:'مسائية',in:'تسجيل الحضور',out:'تسجيل الانصراف',exit:'بدء المغادرة',return:'تسجيل العودة',pending:'قيد المراجعة',approved:'معتمد',rejected:'مرفوض',unknown:'غير مسجل',suspended:'موقوف',revoked:'ملغى',expired:'منتهي',withdrawn:'مسحوب',cancelled:'ملغى',leave:'إجازة',permission:'مغادرة',correction:'تصحيح',overtime:'وقت إضافي',open:'مفتوح',prepare:'تحضير',approve:'اعتماد',close:'إقفال',reopen:'إعادة فتح',inside:'تم التسجيل',escort:'تم تسجيل إقرار المرافقة',outside:'خارج نطاق المدرسة',boundary:'قرب حدود المدرسة',invalid:'تعذر تحديد الموقع',inaccurate:'دقة الموقع غير كافية',stale:'قراءة قديمة'};
const L=k=>labels[k]||esc(k);
const icons={home:'M3 10L12 2 21 10V21H15V14H9V21H3Z',clock:'M12 3A9 9 0 1 0 12.1 3M12 7V12L16 15',file:'M5 4H19V22H5ZM9 2H15V6H9ZM9 11H15M9 16H15',user:'M12 2A4 4 0 1 0 12.1 2M4 21Q4 13 12 13T20 21Z',calendar:'M3 5H21V21H3ZM3 10H21M7 2V7M17 2V7',pen:'M3 21L4 16 17 3 21 7 8 20ZM14 6L18 10',bell:'M3 18Q6 15 6 9A6 6 0 0 1 18 9Q18 15 21 18ZM10 21H14',school:'M2 21H22M5 21V10L12 5 19 10V21M10 21V15H14V21M12 5V1H17V4H12'};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>';
const button=(text,op,data='',cls='')=>'<button type="button" class="'+cls+'" data-op="'+op+'" data-value="'+esc(data)+'">'+text+'</button>';
const input=(label,name,type='text',value='',more='')=>'<label>'+label+'<input required name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+more+'></label>';
const choose=(label,name,vals)=>'<label>'+label+'<select required name="'+name+'">'+vals.map(v=>'<option value="'+esc(v)+'">'+L(v)+'</option>').join('')+'</select></label>';
const card=s=>'<section>'+s+'</section>';
let state,page=oaPortal.admin?'settings':'home',date,employee='',report,settings,busy=false,offset=0;
const has=k=>state.caps.includes(k);
const tabs={home:['دوامي','home'],history:['السجل','clock'],requests:['طلباتي','file'],account:['حسابي','user'],monitor:['المتابعة','calendar'],settings:['الإعدادات','pen']};
async function api(path,data){
 const res=await fetch(oaPortal.url+path,{method:data?'POST':'GET',cache:'no-store',headers:{'X-WP-Nonce':oaPortal.nonce,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});
 let json;
 try{json=await res.json();}
 catch{
   throw Error(res.redirected?'انتهت جلسة الدخول. حدّث الصفحة وسجّل الدخول مجدداً.':
    'تعذر قراءة رد خادم الدوام ('+res.status+'). حدّث الصفحة. إذا استمرت المشكلة، راجع سجل أخطاء ووردبريس.');
 }
 if(!res.ok)throw Error(json.message||'تعذر الاتصال');
 return json;
}
const query=(path,params)=>path+(oaPortal.url.includes('?')?'&':'?')+new URLSearchParams(params);
function clockLabel(stamp){
 const [hour,minute]=time(stamp).split(':');
 return String(+hour%12||12).padStart(2,'0')+':'+minute+' '+(+hour<12?'ص':'م');
}
function tick(){const t=root.querySelector('.body time');if(t)t.textContent=clockLabel((Date.now()+offset)/1000);}
function status(r){
 if(r.conflict)return 'تعارض يتطلب مراجعة';
 if(r.leave)return 'إجازة معتمدة';
 if(!r.slots.length)return 'لا يوجد دوام';
 if(r.pending)return 'طلب قيد المراجعة';
 if(!r.missing)return 'مكتمل';
 if(r.slots.some(s=>s.in&&!s.out))return 'بدأ الدوام';
 return r.slots[0].start>state.now?'قبل الدوام':'لم يسجّل بعد';
}
function summary(r){
 return '<b>'+esc(r.d)+' · '+status(r)+'</b>'+r.slots.map(s=>'<p>المقرر '+time(s.start)+' – '+time(s.finish)+'　 الفعلي '+time(s.in)+' – '+time(s.out)+'</p>').join('')+'<small>العمل '+dur(r.worked)+(r.running?' · جارٍ '+dur(r.running):'')+' · التأخر '+dur(r.late)+' · بعد السماح '+dur(r.beyond)+' · الرصيد المحتسب '+dur(r.credit)+' · العجز '+(r.missing?'قيد المراجعة':dur(r.deficit))+' · إضافي معتمد '+dur(r.approved)+'</small>';
}
function home(view=state){
 const r=view.day,a=r.actions[0],s=r.slots[Number(a?.key.split('-')[0]||0)],bus=a&&!a.gps?(a.key.endsWith('in')?s.morning:s.afternoon):(!a&&(s?.morning||s?.afternoon));
 let main='لا يوجد إجراء الآن',op='';
 if(!view.eligible)main='التسجيل غير مفعّل';
 else if(view.device==='unknown'||['expired','rejected','revoked'].includes(view.device)){main='طلب اعتماد هذا المتصفح';op='enroll';}
 else if(view.device!=='approved')main=L(view.device)+' '+esc(view.code);
 else if(a){
   op='punch';main=a.gps?L(a.key.split('-')[1]):a.key.endsWith('in')?'تسجيل الصعود للحافلة':'تسجيل الوصول للمنزل';
 }
 return '<div class="greet"><strong>'+(Number(time(view.now).slice(0,2))<12?'صباح الخير، ':'مساء الخير، ')+esc(view.person.name.split(' ')[0])+'</strong><span>'+new Date(view.now*1000).toLocaleDateString('ar-JO',{timeZone:'Asia/Amman',weekday:'long',day:'numeric',month:'long'})+'</span></div>'+
 '<div class="hero"><div class="line"><b>'+icon('school')+(bus?'مرافقة جولة · حافلة '+esc(bus.bus):'دوام المدرسة')+'</b><small>'+status(r)+'</small></div><time dir="ltr"></time><div class="scene '+(bus?'bus':'')+'"></div>'+(op?button(main,op):'<strong>'+main+'</strong>')+'</div>'+
 '<div class="trust"><span>'+(view.device==='approved'?'✓ ':'')+'متصفح '+L(view.device)+'</span><span>'+(a&&!a.gps?'إقرار حسب التكليف':'التحقق عند التسجيل')+'</span></div>'+
 card('<b>'+icon('calendar')+' جدول اليوم</b>'+r.slots.map(s=>[[s.morning?'الجولة الصباحية':'بداية الدوام',s.start],...(s.morning?[['بداية المدرسة',s.campusStart]]:[]),...(s.afternoon?[['نهاية المدرسة',s.campusEnd]]:[]),[s.afternoon?'الوصول للمنزل':'نهاية الدوام',s.finish]].map(([title,t])=>'<div class="line step">'+title+'<b dir="ltr">'+clockLabel(t)+'</b></div>').join('')).join('')+(!s?' · لا يوجد جدول':''))+
 '<h3>خدمات سريعة</h3><div class="quick">'+['leave','permission','correction'].map((v,i)=>button(icon(['calendar','clock','pen'][i])+L(v),'form',v)).join('')+'</div>';
}
function req(r,admin=false){
 const key=r.eid+'|'+r.id;
 return card('<b>'+esc(r.name)+' '+L(r.type)+' '+esc(r.category)+' · '+L(r.status)+'</b><p>'+esc(r.day)+' '+(r.key?L(r.key.split('-')[1])+' '+time(r.effective):r.start?time(r.start)+' – '+time(r.finish):esc(r.minutes))+'</p><p>'+esc(r.reason)+'</p>'+esc(r.decision?.reason)+
 (admin?(r.status==='pending'?button('اعتماد','decision',key+'|approved')+button('رفض','decision',key+'|rejected'):r.status==='approved'?button('إلغاء','decision',key+'|cancelled'):''):r.status==='pending'?button('سحب','decision',state.person.eid+'|'+r.id+'|withdrawn'):''));
}
const datePicker=()=>'<input aria-label="التاريخ" type="date" id="oadate" value="'+esc(date)+'">';
function month(rows){
 if(!rows.length)return '';
 const total=k=>dur(rows.reduce((t,r)=>t+r[k],0));
 return card('<b>ملخص الشهر</b><p>أيام الدوام '+rows.filter(r=>r.slots.length&&!r.leave).length+' · أيام العمل المسجلة '+rows.filter(r=>r.worked).length+' · إجازة '+rows.filter(r=>r.leave).length+'</p><p>العمل '+total('worked')+' · بعد السماح '+total('beyond')+' · إضافي معتمد '+total('approved')+'</p><div class="matrix">'+rows.map(r=>'<a href="#oa-'+r.d+'" title="'+status(r)+'" class="'+(r.conflict||r.pending?'warn':r.leave?'vac':r.worked?'done':'')+'">'+Number(r.d.slice(-2))+'</a>').join('')+'</div>')+
 rows.map(r=>'<div id="oa-'+r.d+'">'+card(summary(r))+'</div>').join('');
}
function monitor(){
 const {due,arrived,later,staff,devices,queue,audit}=report;
 return '<h2>مركز متابعة الدوام</h2>'+datePicker()+button('تحديث','reload')+(employee?button('الجميع','profile'):'')+button('طباعة','print')+(has('export')?button('تصدير CSV','export'):'')+
 (has('view')?'<div class="metrics">'+[['نسبة الحضور',due?(100*arrived/due).toFixed(1)+'%':'—'],['الحضور المستحق',arrived+' / '+due],['غير مؤكد',due-arrived],['فترات فائتة',later]].map(([k,v])=>card(k+'<strong dir="ltr">'+v+'</strong>')).join('')+'</div>'+button('التقرير الصباحي · 08:00','digest'):'')+
 (report.morning&&Object.keys(report.morning).length?'<details open><summary>التقرير المحفوظ · 08:00</summary>'+Object.entries(report.morning).map(([k,names])=>'<p><b>'+({present:'الحضور',missing:'غير مؤكد',boarding:'صعود غير مسجل',leave:'إجازة',late:'متأخر'})[k]+' ('+names.length+')</b> · '+esc(names.join('، '))+'</p>').join('')+'</details>':'')+
 '<details '+(devices.length?'open':'')+'><summary>إدارة أجهزة الموظفين ('+devices.length+')</summary>'+devices.map(b=>card(esc(b.name)+' · '+L(b.status)+' · '+new Date(b.stamp*1000).toLocaleDateString('ar-JO')+' '+({pending:['approved','rejected'],approved:['suspended','revoked'],suspended:['revoked']}[b.status]||[]).map(v=>button(L(v),'browser',b.eid+'|'+b.ref+'|'+v)).join(''))).join('')+'</details>'+
 '<details open><summary>الطلبات ('+queue.length+')</summary>'+queue.map(r=>req(r,true)).join('')+'</details>'+
 '<h3>سجل الموظفين</h3>'+(has('view')?selectField('نوع التقرير','reportType',[['all','السجل اليومي'],['missing','لم يسجّل بعد'],['late','التأخر بعد السماح'],['leave','الإجازات'],['pending','الطلبات المعلقة'],['conflict','تعارض التكليف'],['open','دوام جارٍ'],['extra','ساعات إضافية']],'all'):'')+'<input type="search" id="oafilter" placeholder="بحث بالاسم أو الحالة">'+staff.map(u=>'<article data-eid="'+esc(u.eid)+'">'+card('<h3>'+esc(u.name)+' · '+esc(u.eid)+'</h3>'+(u.row?summary(u.row)+button('الشهر','profile',u.eid)+button('معاينة دوامي','preview',u.eid):u.totals?'العمل '+dur(u.totals.worked)+' · العجز '+dur(u.totals.deficit)+' · الإضافي '+dur(u.totals.approved):'')+
 (has('transport')?button('تكليف جولة','trip',u.eid):'')+(has('correct')?button('تصحيح','correct',u.eid):'')+
 (u.stage?'<p>الشهر · '+L(u.stage)+' '+['prepare','approve','close','reopen'].filter(has).map(v=>button(L(v),'period',u.eid+'|'+v)).join('')+'</p>':'')+month(u.history||[]))+'</article>').join('')+
 (audit.length?'<details><summary>سجل التدقيق</summary>'+audit.map(r=>'<p>'+esc(r.name)+' · '+time(r.stamp)+' · '+esc(r.kind)+' #'+r.id+' · '+esc(r.actor)+' '+L(r.status||r.outcome)+'</p>').join('')+'</details>':'');
}
let model, panel=0, selectedPlan=0, scopeUser='', balanceUser='';
const sections=['الموقع والتسجيل','الجداول والعطل','سياسات الدوام','التجربة المحدودة','صلاحيات المتابعة','أرصدة الإجازات','التقرير الصباحي','المراجعة والنشر'];
const modes={off:'غير مفعّل',pilot:'تجربة محدودة',active:'تفعيل عام',suspended:'إيقاف مؤقت'};
function newPlan(){
 const year=settings.calendar.find(y=>y.start<=state.today&&y.end>=state.today);
 const end=new Date(state.today);end.setUTCFullYear(end.getUTCFullYear()+1);
 return {name:'الدوام المدرسي',from:state.today,to:year?.end||end.toISOString().slice(0,10),days:[0,1,2,3,4],priority:0,staff:[],shifts:[['07:30','14:30','school']]};
}
function initModel(){
 panel=0;
 model=structuredClone(settings.draft||(settings.version?settings.settings:{mode:'off',validity:365,late:10,early:5,window:90,pilot:[],scope:{},balances:{},sites:{},plans:[]}));
 for(const k of ['sites','scope','balances'])model[k]={...model[k]};
 model.sites.school={radius:100,accuracy:35,...model.sites.school,...settings.campus};
 if(!model.plans.length)model.plans.push(newPlan());
 model.plans.forEach((p,i)=>p.name??='جدول '+(i+1));selectedPlan=0;scopeUser=String(settings.staff[0]?.uid||'');balanceUser=settings.staff[0]?.eid||'';
}
function selectField(label,name,options,value){
 return '<label>'+label+'<select name="'+name+'">'+options.map(([k,v])=>'<option value="'+esc(k)+'" '+(String(value)===String(k)?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>';
}
function people(ids){
 return '<div class="line"><input type="search" id="personSearch" placeholder="ابحث بالاسم أو الرقم">'+button('تحديد الظاهر','all')+button('إلغاء التحديد','none')+'</div><div class="people">'+settings.staff.map(u=>'<label><input type="checkbox" name="member" value="'+esc(u.eid)+'" '+(ids.includes(u.eid)?'checked':'')+'>'+esc(u.name)+' <small>'+esc(u.eid)+'</small></label>').join('')+'</div>';
}
function fields(){
 const c=model,p=c.plans[selectedPlan],site=c.sites.school;
 const num=(title,k,val,max,min=0)=>input(title,k,'number',val,'min="'+min+'" max="'+max+'"');
 switch(panel){
 case 0:return selectField('حالة التسجيل عند النشر','mode',Object.entries(modes),c.mode)+
 '<div class="campus">'+icon('school')+' <b>أكاديمية علماء المستقبل</b><p>موقع المدرسة الثابت</p><bdi dir="ltr">'+esc(site.lat)+', '+esc(site.lng)+'</bdi></div><div class="pair">'+num('نصف القطر بالمتر','radius',site.radius,5000,1)+num('أقصى خطأ بالمتر','accuracy',site.accuracy,500,1)+'</div>';
 case 1:return selectField('الجدول','plan',c.plans.map((x,i)=>[i,x.name||'جدول '+(i+1)]),selectedPlan)+button('＋ جدول جديد','addPlan')+button('＋ عطلة','holiday')+(c.plans.length>1?button('حذف الجدول','removePlan'):'')+
 '<div class="pair">'+input('اسم المجموعة أو المناسبة','title','text',p.name||'جدول '+(selectedPlan+1))+num('الأولوية · الأعلى يُطبّق أولاً','priority',p.priority??0,999)+input('من','from','date',p.from)+input('إلى','to','date',p.to)+'</div>'+
 '<div class="days">'+['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'].map((n,i)=>'<label><input type="checkbox" name="weekday" value="'+i+'" '+(p.days.includes(i)?'checked':'')+'>'+n+'</label>').join('')+'</div>'+
 (p.shifts.length?p.shifts.map(([a,b],i)=>'<div class="pair">'+input('بداية الفترة '+(i+1),'start','time',a)+input('النهاية','finish','time',b)+'</div>').join(''):'<p>عطلة بلا فترات عمل</p>')+button('إضافة فترة','addShift')+(p.shifts.length?button('حذف آخر فترة','removeShift'):'')+'<h3>الموظفون المشمولون</h3>'+people(p.staff);
 case 2:return '<div class="pair">'+num('سماح الحضور بالدقائق','late',c.late,120)+num('سماح الانصراف بالدقائق','early',c.early,120)+num('نافذة التسجيل بالدقائق','window',c.window,240,1)+num('صلاحية المتصفح بالأيام','validity',c.validity,730,1)+'</div>';
 case 3:return '<p>اختر موظفين لهم جدول عمل. يسري الاختيار في وضع التجربة فقط.</p>'+people(c.pilot);
 case 4:return selectField('المسؤول','scopeUser',settings.staff.map(u=>[u.uid,u.name]),scopeUser)+'<p>حدّد الموظفين الذين يحق للمسؤول متابعتهم ضمن صلاحيات دوره في Olama Users.</p>'+people(c.scope[scopeUser]||[]);
 case 5:return selectField('الموظف','balanceUser',settings.staff.map(u=>[u.eid,u.name]),balanceUser)+'<p>رصيد افتتاحي سنوي بالأيام. لا يتم تعيين استحقاقات تلقائياً.</p>'+Object.entries(c.balances[balanceUser]||{}).map(([k,n],i)=>num(esc(k),'balance'+i,n,366)).join('')+button('إضافة نوع إجازة','category');
 case 6:return '<p>حدد مستلمي التقرير داخل المنصة الساعة 08:00 بتوقيت عمّان. يجب منح صلاحية المتابعة وتحديد النطاق لكل مستلم. اترك القائمة فارغة لإيقاف التقارير.</p>'+people(c.digest||[]);
 case 7:return '<p>مستلمو التقرير الصباحي · '+(c.digest||[]).length+'</p><h3>'+modes[c.mode]+'</h3><p>نطاق المدرسة '+esc(site.radius)+' م · الدقة '+esc(site.accuracy)+' م · المشاركون في التجربة '+c.pilot.length+'</p>'+c.plans.map(x=>card('<b>'+esc(x.name||'جدول')+' · '+x.staff.length+' موظف</b><p>'+esc(x.from)+' — '+esc(x.to)+'</p><bdi>'+esc(x.shifts.map(a=>a.slice(0,2).join(' – ')).join(' / ')||'عطلة')+'</bdi>')).join('')+'<p>تسري التغييرات فور النشر. راجع الجداول قبل التفعيل.</p>'+button('نشر الإعدادات','publish','','save');
 }
}
function collect(){
 const f=root.querySelector('#oaeditor');if(!f)return;
 const data=new FormData(f),c=model,p=c.plans[selectedPlan];
 const number=k=>data.get(k)===''?null:Number(data.get(k));
 if(panel===0){c.mode=data.get('mode');for(const k of ['radius','accuracy'])c.sites.school[k]=number(k);}
 if(panel===1)Object.assign(p,{name:data.get('title'),priority:number('priority'),from:data.get('from'),to:data.get('to'),days:data.getAll('weekday').map(Number),staff:data.getAll('member'),shifts:data.getAll('start').map((a,i)=>[a,data.getAll('finish')[i],p.shifts[i]?.[2]||'school'])});
 if(panel===2)for(const k of ['late','early','window','validity'])c[k]=number(k);
 if(panel===6)c.digest=data.getAll('member');
 if(panel===3)c.pilot=data.getAll('member');
 if(panel===4&&scopeUser)c.scope[scopeUser]=data.getAll('member');
 if(panel===5&&balanceUser)Object.keys(c.balances[balanceUser]||{}).forEach((k,i)=>c.balances[balanceUser][k]=number('balance'+i));
}
function setup(){
 return '<div class="heading"><div><small>إدارة الدوام والإجازات</small><h2>إعدادات الدوام</h2></div><span class="badge">'+modes[settings.settings.mode]+' · الإصدار '+esc(settings.version)+(settings.published?' · '+new Date(settings.published*1000).toLocaleDateString('ar-JO',{timeZone:'Asia/Amman'})+' · حساب '+esc(settings.author):'')+'</span></div>'+
 '<div class="workspace"><aside>'+sections.map((s,i)=>button((i+1)+'　'+s,'panel',i,i===panel?'selected':'')).join('')+'</aside><section>'+
 selectField('الانتقال إلى','jump',sections.map((s,i)=>[i,s]),panel)+'<progress max="8" value="'+(panel+1)+'"></progress><h2>'+sections[panel]+'</h2><form id="oaeditor">'+fields()+'</form><p id="feedback" role="status">'+(settings.revision?'مسودة خاصة محفوظة · لم تُنشر بعد':'')+'</p><div class="line">'+button('حفظ مسودة','draft')+(panel<7?button('التالي ←','panel',panel+1,'save'):button('السابق','panel',6))+'</div></section></div>';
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
 if(!(s.radius>=1&&s.radius<=5000&&s.accuracy>=1&&s.accuracy<=500))return [0,'تحقق من نصف القطر ودقة الموقع'];
 for(const [i,p] of c.plans.entries()){
  if(!p.name||!p.from||!p.to||p.to<p.from||!p.days.length||!p.staff.length||p.shifts.some(([a,b])=>!a||!b||a===b)){
    selectedPlan=i;return [1,'أكمل اسم الجدول والتواريخ والأيام والموظفين وتحقق من الفترات'];
  }
 }
 if(c.mode==='pilot'&&(!c.pilot.length||c.pilot.some(id=>!c.plans.some(p=>p.shifts.length&&p.staff.includes(id)))))return [3,'اختر مشاركين لديهم جداول عمل'];
}
async function load(){
 state=await api(query('state',page==='history'||page==='requests'?{day:date||state.today,month:1}:{}));
 offset=state.now*1000-Date.now();
 date=date||state.today;
 const available=Object.keys(tabs).filter(k=>k==='settings'?['configure','manage_sites','manage_schedules'].every(has):k==='monitor'?['view','review','transport','manage_browsers','leave','overtime','final_reports'].some(has):state.person);
 if(!oaPortal.admin&&!state.person&&page==='home'){
  root.innerHTML=card('<h2>بوابة دوامي</h2><p>يتطلب التسجيل حساب موظف نشط مرتبطاً بدليل الموظفين مع صلاحية دوامي. راجع مسؤول الحسابات.</p>'+(available.length?button('الانتقال إلى الإدارة','tab',available[0]):'')+button('تسجيل الخروج','logout'));return;
 }
 if(!available.includes(page))page=available[0];
 if(page==='settings'){settings=await api('settings');initModel();}
 if(page==='monitor')report=await api(query('monitor',{day:date,employee}));
 const contents={home,settings:setup,monitor,history:()=>datePicker()+month(state.history),requests:()=>datePicker()+(state.notices||[]).map(n=>card(esc(n.day)+' · '+esc(n.text)+' '+L(n.status))).join('')+button('طلب وقت إضافي','form','overtime')+state.requests.map(r=>req(r)).join(''),account:()=>card('<h2>'+esc(state.person.name)+'</h2>متصفح '+L(state.device)+' '+esc(state.code)+'<h3>رصيد الإجازات</h3>'+Object.entries(state.balance).map(([k,b])=>'<p>'+esc(k)+' · متاح '+b.available+' · محجوز '+b.pending+' · مستخدم '+b.approved+'</p>').join('')+'<p>نطلب موقعك عند التسجيل المدرسي فقط. يحتفظ المسؤولون المخولون بنتيجة التحقق، دون إحداثياتك. يمكنك طلب تصحيح عند تعذر التسجيل.</p>'+button('تسجيل الخروج','logout'))};
 root.className=['settings','monitor'].includes(page)?'wide':'';
 root.innerHTML='<header><b>'+icon('school')+' علماء المستقبل</b>'+(state.person&&!root.className?'<span class="avatar">'+esc(state.person.name[0])+'</span>':'')+(root.className==='wide'?'<a class="stafflink" href="'+esc(oaPortal.portal)+'" target="_blank" rel="noopener">فتح بوابة دوامي ↗</a>':'')+(state.person?button(icon('bell')+'<span class="sr">الطلبات</span>','tab','requests'):'')+'</header><div class="body">'+(contents[page]?.()||'لا توجد صلاحية عرض')+'</div><nav>'+available.map(k=>button(icon(tabs[k][1])+tabs[k][0],'tab',k,page===k?'selected':'')).join('')+'</nav>';
 if(page==='settings')root.querySelector('#oaeditor').onsubmit=ev=>ev.preventDefault();
 tick();
}
function sheet(title,fields,save){
 const dialog=document.createElement('dialog');
 dialog.innerHTML='<form><h2>'+title+'</h2>'+fields+input('السبب','reason')+'<button class="save">تأكيد</button>'+button('إلغاء','dismiss')+'</form>';
 root.append(dialog);dialog.showModal();
 dialog.onclose=()=>dialog.remove();
 const start=dialog.querySelector('[name="day"]'),until=dialog.querySelector('[name="until"]');
 if(start&&until)start.onchange=()=>{if(until.value<start.value)until.value=start.value;};
 dialog.querySelector('form').onsubmit=async ev=>{
   ev.preventDefault();if(busy)return;
   const data=Object.fromEntries(new FormData(ev.target));
   await run(async()=>{await save(data);dialog.close();await load();alert('تم حفظ العملية');});
 };
}
function request(type,e='',ref='',key='0-in'){
 const [slot,movement]=key.split('-');
 const fields=input('التاريخ','day','date',e?date:ref?state.day.d:state.today)+
 (type==='correction'?choose('الحركة','movement',[movement,...['in','out','exit','return'].filter(v=>v!==movement)])+input('الوقت','clock','time',time(state.now)):'')+
 (type==='permission'?input('من','start','time')+input('إلى','finish','time'):'')+
 (['permission','correction'].includes(type)?input('رقم الفترة (الأولى 0)','slot','number',slot,'min="0"'):'')+
 (type==='leave'?input('حتى تاريخ','until','date',state.today)+choose('نوع الإجازة', 'category',Object.keys(state.balance)):'')+
 (type==='overtime'?input('الدقائق','minutes','number','','min="1"'):'');
 sheet(L(type),fields,data=>api('request',{type,...data,...(e?{employee:e}:{}),ref}));
}
async function punch(){
 const a=state.day.actions[0],attempt=await api('begin',{day:state.day.d,key:a.key});
 let reading;
 if(attempt.gps&&navigator.geolocation)reading=await new Promise(resolve=>navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy,timestamp:p.timestamp}),()=>resolve(null),{maximumAge:0,timeout:12000,enableHighAccuracy:true}));
 const result=await api('verify',{token:attempt.token,reading});
 alert(L(result.outcome));
 if(!['inside','escort'].includes(result.outcome))return request('correction','',result.ref,a.key);
 await load();
}
function filterReport(){
 const key=root.querySelector('[name=reportType]')?.value||'all';
 const q=root.querySelector('#oafilter').value.trim();
 root.querySelectorAll('article').forEach((el,i)=>{
   const r=report.staff[i].row;
   const show=key==='all'||(r&&({
     missing:!r.leave&&r.slots.some(s=>s.start<=report.cutoff&&!s.in),
     late:r.beyond>0,leave:r.leave,pending:r.pending>0,conflict:r.conflict,
     open:r.slots.some(s=>s.in&&!s.out),extra:r.extra>0
   })[key]);
   el.hidden=!show||!el.textContent.includes(q);
 });
}
async function download(){
 const visible=Array.from(root.querySelectorAll('article:not([hidden])'),el=>el.dataset.eid);
 const filter=root.querySelector('[name=reportType]')?.value||'all';
 const data=await api('export',{day:date,employee,visible,filter});
 const csv=[['التاريخ','الاسم','الرقم','العمل بالدقائق','العجز','الإضافي المعتمد','الإصدار','Asia/Amman'],...data.staff.map(u=>{
 const r=u.row||u.totals;return [date,u.name,"'"+u.eid,r.worked/60,r.deficit/60,r.approved/60,u.version,new Date(data.cutoff*1000).toISOString()];
 })].map(row=>row.map(v=>'"'+String(v).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n');
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv'}));link.download='attendance-'+date+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
async function run(fn){
 if(busy)return;busy=true;root.setAttribute('aria-busy','true');
 try{await fn();}catch(e){
   if(root.querySelector('header'))alert(e.message);
   else root.innerHTML=card('<p role="alert">'+esc(e.message)+'</p>'+button('إعادة المحاولة','reload'));
 }
 finally{busy=false;root.removeAttribute('aria-busy');}
}
root.onclick=ev=>{
 const b=ev.target.closest('button[data-op]');if(!b)return;
 const value=b.dataset.value,[e,ref,status]=value.split('|');
 run(async()=>{
 switch(b.dataset.op){
 case 'tab':page=value;date=state.today;employee='';break;
 case 'preview':{
   const u=report.staff.find(u=>u.eid===value);
   const dialog=document.createElement('dialog');
   const view={...state,person:u,day:u.row,eligible:true,device:'approved',now:report.cutoff||state.now};
   dialog.innerHTML=button('إغلاق','dismiss')+'<p>معاينة للقراءة فقط · '+esc(date)+' · بافتراض متصفح معتمد</p><div class="preview" inert>'+home(view)+'</div>';
   dialog.querySelector('time').textContent=clockLabel(view.now);
   dialog.querySelectorAll('.preview button').forEach(el=>el.disabled=true);
   dialog.onclose=()=>dialog.remove();root.append(dialog);dialog.showModal();return;
 }
 case 'profile':employee=value;break;
 case 'logout':location.assign(oaPortal.logout);return;
 case 'print':window.print();return;
 case 'export':return download();
 case 'punch':return punch();
 case 'enroll':await api('enroll',{});break;
 case 'form':return request(value);
 case 'correct':return request('correction',e);
 case 'decision':case 'browser':return sheet(L(status),b.dataset.op==='browser'&&status==='approved'?input('رمز المطابقة على الهاتف','code'):'',data=>api(b.dataset.op==='browser'?'browser':'decide',{employee:e,ref,status,...data}));
 case 'period':return sheet(L(ref)+' · '+date.slice(0,7),'',data=>api('period',{employee:e,day:date,stage:ref,...data}));
 case 'panel':collect();panel=Number(value);redraw();return;
 case 'all':case 'none':
   root.querySelectorAll('.people label:not([hidden]) input').forEach(el=>el.checked=b.dataset.op==='all');return;
 case 'addPlan':case 'holiday':{
   collect();const p=newPlan();
   if(b.dataset.op==='holiday')Object.assign(p,{name:'عطلة',to:p.from,priority:100,days:[0,1,2,3,4,5,6],shifts:[]});
   selectedPlan=model.plans.push(p)-1;redraw();return;
 }
 case 'removePlan':if(confirm('حذف الجدول من المسودة؟')){model.plans.splice(selectedPlan,1);selectedPlan=0;redraw();}return;
 case 'addShift':case 'removeShift':{
   collect();const shifts=model.plans[selectedPlan].shifts;
   if(b.dataset.op==='addShift')shifts.push(['','','school']);else shifts.pop();
   redraw();return;
 }
 case 'category':{
   collect();const name=prompt('اسم نوع الإجازة')?.trim();
   if(name&&balanceUser){const a=model.balances[balanceUser]={...model.balances[balanceUser]};if(!(name in a))a[name]=0;redraw();}
   return;
 }
 case 'draft':{
   collect();const r=await api('draft',{settings:model,version:settings.version,revision:settings.revision||0});
   settings.revision=r.revision;root.querySelector('#feedback').textContent='تم حفظ المسودة دون تغيير الدوام المنشور';return;
 }
 case 'publish':{
   const error=validateModel();
   if(error){panel=error[0];redraw();const msg=root.querySelector('#feedback');msg.textContent=error[1];msg.scrollIntoView({block:'center'});return;}
   return sheet('تأكيد النشر · '+modes[model.mode],'<p>سيتم تطبيق '+model.plans.length+' جدول فوراً.</p>',data=>api('publish',{version:settings.version,revision:settings.revision||0,settings:model,...data}));
 }
 case 'trip':{
   const list=await api(query('trips',{day:date}));
   if(!list.length)throw Error('لا توجد جولات منشورة لهذا التاريخ');
   return sheet('تكليف الدوام · '+date,selectField('الجولة المنشورة','choice',list.map((t,i)=>[i,L(t.direction)+' · حافلة '+t.bus+' · جولة '+t.round]),0)+input('وقت التسجيل','clock','time'),data=>api('trip',{employee:value,day:date,...list[data.choice],...data}));
 }
 case 'digest':{const r=await api(query('monitor',{day:date,cutoff:'08:00'}));const titles={missing:'غير مؤكد',leave:'إجازة',late:'تأخر بعد السماح',boarding:'صعود غير مسجل'};
 const dialog=document.createElement('dialog');
 dialog.innerHTML='<h2>التقرير الصباحي · '+time(r.cutoff)+'</h2><b>الحضور '+r.arrived+' من '+r.due+'</b>'+Object.entries(r.digest).map(([k,names])=>card(titles[k]+' ('+names.length+')<p>'+esc(names.join('، '))+'</p>')).join('')+button('إغلاق','dismiss');
 root.append(dialog);dialog.showModal();dialog.onclose=()=>dialog.remove();return;}
 case 'dismiss':b.closest('dialog').close();return;
 }
 await load();
 });
};
root.onchange=ev=>{
 const t=ev.target;
 if(t.name==='reportType')filterReport();
 if(page==='settings'&&['plan','scopeUser','balanceUser','jump'].includes(t.name)){
  collect();
  if(t.name==='plan')selectedPlan=Number(t.value);
  if(t.name==='jump')panel=Number(t.value);
  if(t.name==='scopeUser')scopeUser=t.value;
  if(t.name==='balanceUser')balanceUser=t.value;
  redraw();return;
 }
 if(ev.target.id==='oadate'&&ev.target.value){date=ev.target.value;run(load);}};
root.oninput=ev=>{
 if(ev.target.id==='personSearch')root.querySelectorAll('.people label').forEach(el=>el.hidden=!el.textContent.includes(ev.target.value));
 if(ev.target.id==='oafilter')filterReport();};
setInterval(tick,1000);
setInterval(()=>{if(page==='home'&&!document.hidden&&!root.querySelector('dialog'))run(load);},60000);
run(load);
})();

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
function tick(){const t=root.querySelector('time');if(t)t.textContent=time((Date.now()+offset)/1000);}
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
 return '<b>'+esc(r.d)+' · '+status(r)+'</b>'+r.slots.map(s=>'<p>المقرر '+time(s.start)+' – '+time(s.finish)+'　 الفعلي '+time(s.in)+' – '+time(s.out)+'</p>').join('')+'<small>العمل '+dur(r.worked)+' · التأخر '+dur(r.late)+' · بعد السماح '+dur(r.beyond)+' · الرصيد المحتسب '+dur(r.credit)+' · العجز '+dur(r.deficit)+' · إضافي معتمد '+dur(r.approved)+'</small>';
}
function home(){
 const r=state.day,s=r.slots[0],a=r.actions[0],bus=s?.morning||s?.afternoon;
 let main='لا يوجد إجراء الآن',op='';
 if(!state.eligible)main='التسجيل غير مفعّل';
 else if(state.device==='unknown'||['expired','rejected','revoked'].includes(state.device)){main='طلب اعتماد هذا المتصفح';op='enroll';}
 else if(state.device!=='approved')main=L(state.device)+' '+esc(state.code);
 else if(a){
   op='punch';main=a.gps?L(a.key.split('-')[1]):a.key.endsWith('in')?'تسجيل الصعود للحافلة':'تسجيل الوصول للمنزل';
 }
 return '<div class="greet"><strong>مرحباً، '+esc(state.person.name.split(' ')[0])+'</strong><span>'+new Date(state.now*1000).toLocaleDateString('ar-JO',{timeZone:'Asia/Amman',weekday:'long',day:'numeric',month:'long'})+'</span></div>'+
 '<div class="hero"><div class="line"><b>'+icon('school')+(bus?'مرافقة جولة · حافلة '+esc(bus.bus):'دوام المدرسة')+'</b><small>'+status(r)+'</small></div><time dir="ltr"></time><div class="scene '+(bus?'bus':'')+'"></div>'+(op?button(main,op):'<strong>'+main+'</strong>')+'</div>'+
 '<div class="trust"><span>✓ متصفح '+L(state.device)+'</span><span>'+(a&&!a.gps?'إقرار حسب التكليف':'التحقق عند التسجيل')+'</span></div>'+
 card('<b>'+icon('calendar')+' جدول اليوم</b>'+r.slots.map(s=>[[s.morning?'الجولة الصباحية':'بداية الدوام',s.start],...(s.morning?[['بداية المدرسة',s.campusStart]]:[]),...(s.afternoon?[['نهاية المدرسة',s.campusEnd]]:[]),[s.afternoon?'الوصول للمنزل':'نهاية الدوام',s.finish]].map(([title,t])=>'<div class="line step">'+title+'<b dir="ltr">'+time(t)+'</b></div>').join('')).join('')+(!s?' · لا يوجد جدول':''))+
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
 (has('view')?card('<b>الحضور '+arrived+' من '+due+' · '+(due?(100*arrived/due).toFixed(1)+'%':'—')+'</b><p>غير مؤكد '+(due-arrived)+' · فترات لاحقة فائتة '+later+'</p>'+button('معاينة 08:00','digest')):'')+
 '<details '+(devices.length?'open':'')+'><summary>إدارة أجهزة الموظفين ('+devices.length+')</summary>'+devices.map(b=>card(esc(b.name)+' · '+L(b.status)+' · '+new Date(b.stamp*1000).toLocaleDateString('ar-JO')+' '+({pending:['approved','rejected'],approved:['suspended','revoked'],suspended:['revoked']}[b.status]||[]).map(v=>button(L(v),'browser',b.eid+'|'+b.ref+'|'+v)).join(''))).join('')+'</details>'+
 '<details open><summary>الطلبات ('+queue.length+')</summary>'+queue.map(r=>req(r,true)).join('')+'</details>'+
 '<h3>سجل الموظفين</h3><input type="search" id="oafilter" placeholder="بحث بالاسم أو الحالة">'+staff.map(u=>'<article>'+card('<h3>'+esc(u.name)+' · '+esc(u.eid)+'</h3>'+(u.row?summary(u.row)+button('الشهر','profile',u.eid):u.totals?'العمل '+dur(u.totals.worked)+' · العجز '+dur(u.totals.deficit)+' · الإضافي '+dur(u.totals.approved):'')+
 (has('transport')?button('تكليف جولة','trip',u.eid):'')+(has('correct')?button('تصحيح','correct',u.eid):'')+
 (u.stage?'<p>الشهر · '+L(u.stage)+' '+['prepare','approve','close','reopen'].filter(has).map(v=>button(L(v),'period',u.eid+'|'+v)).join('')+'</p>':'')+month(u.history||[]))+'</article>').join('')+
 (audit.length?'<details><summary>سجل التدقيق</summary>'+audit.map(r=>'<p>'+esc(r.name)+' · '+time(r.stamp)+' · '+esc(r.kind)+' #'+r.id+' · '+esc(r.actor)+' '+L(r.status||r.outcome)+'</p>').join('')+'</details>':'');
}
function editor(c){
 const site=Object.keys(c.sites)[0]||'school',s=c.sites[site]||{};
 const plan=c.plans[0]||{},slot=plan.shifts?.[0]||['07:30','14:30'];
 const people=(name,ids)=>settings.staff.map(u=>'<label class="check"><input type="checkbox" name="'+name+'" value="'+esc(u.eid)+'" '+(ids?.includes(u.eid)?'checked':'')+'>'+esc(u.name)+' · '+esc(u.eid)+'</label>').join('');
 const group=(title,content)=>'<details><summary>'+title+'</summary>'+content+'</details>';
 return '<form id="oaeditor"><label>حالة التسجيل<select name="mode">'+Object.entries({off:'غير مفعّل',pilot:'تجربة محدودة',active:'تفعيل',suspended:'إيقاف مؤقت'}).map(([v,t])=>'<option value="'+v+'" '+(c.mode===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+
 group('١ · الموقع الرئيسي '+esc(site),input('خط العرض','lat','number',s.lat,'step="any" min="-90" max="90"')+input('خط الطول','lng','number',s.lng,'step="any" min="-180" max="180"')+input('نصف القطر بالمتر','radius','number',s.radius||100)+input('أقصى خطأ بالمتر','accuracy','number',s.accuracy||35))+
 group('٢ · الجدول الأول',input('من','from','date',plan.from||state.today)+input('إلى','to','date',plan.to||state.today)+input('بداية الفترة الأولى','start','time',slot[0])+input('نهاية الفترة الأولى','end','time',slot[1])+
 ['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'].map((n,i)=>'<label class="check"><input type="checkbox" name="days" value="'+i+'" '+(plan.days?.includes(i)?'checked':'')+'>'+n+'</label>').join('')+'<h3>الموظفون</h3>'+people('staff',plan.staff))+
 group('٣ · السياسات',input('سماح الحضور بالدقائق','late','number',c.late??10)+input('سماح الانصراف بالدقائق','early','number',c.early??5)+input('نافذة التسجيل قبل وبعد الموعد بالدقائق','window','number',c.window||90)+input('صلاحية المتصفح بالأيام','validity','number',c.validity||365))+
 group('٤ · المشاركون في التجربة',people('pilot',c.pilot))+button('مراجعة وحفظ النموذج','apply','','save')+'</form>';
}
function readEditor(){
 const f=root.querySelector('#oaeditor'),data=new FormData(f);
 const c=JSON.parse(root.querySelector('#oaconfig').value);
 const site=Object.keys(c.sites)[0]||'school';
 c.mode=data.get('mode');
 for(const k of ['window','validity','late','early'])c[k]=Number(data.get(k));
 if(Array.isArray(c.sites))c.sites={};
 c.sites[site]??={};
 for(const k of ['lat','lng','accuracy','radius'])c.sites[site][k]=data.get(k)===''?null:Number(data.get(k));
 c.pilot=data.getAll('pilot');
 c.plans[0]??={shifts:[]};
 const plan=c.plans[0];
 Object.assign(plan,{from:data.get('from'),to:data.get('to'),days:data.getAll('days').map(Number),staff:data.getAll('staff')});
 plan.shifts[0]=[data.get('start'),data.get('end'),site];
 root.querySelector('#oaconfig').value=JSON.stringify(c,null,2);
}
function setup(){
 const c=settings.settings;
 const sample={mode:'off',validity:365,late:10,early:5,window:90,pilot:[],scope:{},balances:{},sites:{school:{lat:null,lng:null,radius:100,accuracy:35}},plans:[{from:state.today,to:state.today.slice(0,4)+'-12-31',days:[0,1,2,3,4],priority:0,staff:[],shifts:[['07:30','14:30','school']]}]};
 return '<h2>إعدادات الدوام</h2>'+editor(settings.version?c:sample)+card('الإصدار '+settings.version+' · '+esc(c.mode)+'<p>حدّد إحداثيات المدرسة وأرقام الموظفين كنصوص في staff و pilot. اختر pilot للتجربة المحدودة. الأيام تبدأ بالأحد (0). النسخة الجديدة تطبّق على الفترات المفتوحة.</p><details><summary>السنوات والفصول الدراسية</summary>'+settings.calendar.map(y=>'<p>'+esc(y.id)+' · '+esc(y.start)+' – '+esc(y.end)+'<br>'+esc(y.terms.join(' / '))+'</p>').join('')+'</details><details><summary>دليل الموظفين • رقم الحساب / رقم الموظف</summary>'+settings.staff.map(s=>'<p>'+s.uid+' / '+esc(s.eid)+' '+esc(s.name)+'</p>').join('')+'</details><textarea id="oaconfig" dir="ltr" aria-label="إعدادات JSON" rows="24">'+esc(JSON.stringify(settings.version?c:sample,null,2))+'</textarea>'+button('نشر التعديلات من JSON فقط','publish'));
}
async function load(){
 state=await api(query('state',page==='history'||page==='requests'?{day:date||state.today,month:1}:{}));
 offset=state.now*1000-Date.now();
 date=date||state.today;
 const available=Object.keys(tabs).filter(k=>k==='settings'?['configure','manage_sites','manage_schedules'].every(has):k==='monitor'?['view','review','transport','manage_browsers','leave','overtime','final_reports'].some(has):state.person);
 if(!available.includes(page))page=available[0];
 if(page==='settings')settings=await api('settings');
 if(page==='monitor')report=await api(query('monitor',{day:date,employee}));
 const contents={home,settings:setup,monitor,history:()=>datePicker()+month(state.history),requests:()=>datePicker()+(state.notices||[]).map(n=>card(esc(n.day)+' · '+esc(n.text)+' '+L(n.status))).join('')+button('طلب وقت إضافي','form','overtime')+state.requests.map(r=>req(r)).join(''),account:()=>card('<h2>'+esc(state.person.name)+'</h2>متصفح '+L(state.device)+' '+esc(state.code)+'<h3>رصيد الإجازات</h3>'+Object.entries(state.balance).map(([k,b])=>'<p>'+esc(k)+' · متاح '+b.available+' · محجوز '+b.pending+' · مستخدم '+b.approved+'</p>').join('')+'<p>نطلب موقعك عند التسجيل المدرسي فقط. يحتفظ المسؤولون المخولون بنتيجة التحقق، دون إحداثياتك. يمكنك طلب تصحيح عند تعذر التسجيل.</p>'+button('تسجيل الخروج','logout'))};
 root.className=['settings','monitor'].includes(page)?'wide':'';
 root.innerHTML='<header><b>'+icon('school')+' علماء المستقبل</b>'+(state.person?button(icon('bell')+'<span class="sr">الطلبات</span>','tab','requests'):'')+'</header><div class="body">'+(contents[page]?.()||'لا توجد صلاحية عرض')+'</div><nav>'+available.map(k=>button(icon(tabs[k][1])+tabs[k][0],'tab',k,page===k?'selected':'')).join('')+'</nav>';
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
async function download(){
 const data=await api('export',{day:date,employee});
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
 case 'trip':return sheet('تكليف الدوام لهذا اليوم فقط',input('رقم العام الدراسي','year','number')+input('رقم الجولة المنشورة','trip','number')+choose('الاتجاه','direction',['morning','afternoon'])+input('الوقت','clock','time'),data=>api('trip',{employee:e,day:date,...data}));
 case 'apply':readEditor();
 case 'publish':{
 const config=JSON.parse(root.querySelector('#oaconfig').value);
 return sheet('نشر الإعدادات · '+esc(config.mode),'',data=>api('publish',{version:settings.version,settings:config,...data}));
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
root.onchange=ev=>{if(ev.target.id==='oadate'&&ev.target.value){date=ev.target.value;run(load);}};
root.oninput=ev=>{if(ev.target.id==='oafilter')root.querySelectorAll('article').forEach(el=>el.hidden=!el.textContent.includes(ev.target.value));};
setInterval(tick,1000);
setInterval(()=>{if(page==='home'&&!document.hidden&&!root.querySelector('dialog'))run(load);},60000);
run(load);
})();

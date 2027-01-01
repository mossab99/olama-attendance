window.OlamaSettings=function({sidebar=links=>links,root,state,settings,esc,ui,tr,api,icon,input,selectField,card,button,sheet,dateLocale}){

let model, panel=0, selectedPlan=0, scopeUser='';
let calendarEditor, leaveEditor;
function calendarLinks(c){
 const cal=c.calendarRules;
 if(!cal)return 0;
 return cal.rules.length+cal.groups.filter(g=>g.template).length+cal.individuals.length+cal.holidays.length+cal.duties.length;
}
const sections=['الموقع والتسجيل','الجداول والعطل','سياسات الدوام','التجربة المحدودة','صلاحيات المتابعة','الإجازات والمغادرات','التقرير الصباحي','تقويم الموظفين','المراجعة والنشر'];
const modes={off:'غير مفعّل',pilot:'تجربة محدودة',active:'تفعيل عام',suspended:'إيقاف مؤقت'};
function newPlan(){
 const year=settings.calendar.find(y=>y.start<=state.today&&y.end>=state.today);
 const end=new Date(state.today);end.setUTCFullYear(end.getUTCFullYear()+1);
 return {name:'الدوام المدرسي',from:state.today,to:year?.end||end.toISOString().slice(0,10),days:[0,1,2,3,4],priority:0,staff:[],shifts:[['07:30','14:30','school']]};
}
const cloneSettings=value=>JSON.parse(JSON.stringify(value));
function initModel(draft){
 panel=9;
 model=cloneSettings(draft||(settings.version?settings.settings:{mode:'off',validity:365,late:10,early:5,window:90,pilot:[],scope:{},balances:{},sites:{},plans:[]}));
 model.reviewStart??=settings.reviewStart||state.today;
 for(const k of ['sites','scope','balances'])model[k]={...model[k]};
 if(model.clockTolerance==null)model.clockTolerance=120;
 model.sites.school={radius:100,accuracy:35,...model.sites.school,...settings.campus};
 calendarEditor=window.OlamaCalendar?.({ui,tr,esc,button,selectField,api,settings,today:state.today,staff:settings.staff,model});
 for(const [e,types] of Object.entries(model.balances))model.balances[e]={...types};
 leaveEditor=window.OlamaLeave?.({esc,button,selectField,api,settings,today:state.today,staff:settings.staff,model});
 model.plans.forEach((p,i)=>p.name=p.name??tr('جدول ','Schedule ')+(i+1));selectedPlan=0;scopeUser=String(settings.staff[0]?.uid||'');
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
  if(!eligible.includes(person))invalid.push({id,name:person?.name||'موظف',reason:!person?'حساب غير نشط أو غير مرتبط':missing.includes(person)?'صلاحية متابعة الدوام غير متاحة':'حدّد نطاق المتابعة في الصلاحيات والتنبيهات'});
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
 list(tr('بلا صلاحية متابعة الدوام في إدارة المستخدمين','No attendance monitoring permission in User access'),missing)+list('بلا نطاق متابعة',unscoped);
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
 case 9:return overview();
 case 0:return input('تاريخ بدء احتساب الغياب الرسمي','reviewStart','date',c.reviewStart)+selectField('حالة التسجيل عند النشر','mode',Object.entries(modes),c.mode)+
 '<div class="campus">'+icon('school')+' <b>أكاديمية علماء المستقبل</b><p>موقع المدرسة الثابت</p><bdi dir="ltr">'+esc(site.lat)+', '+esc(site.lng)+'</bdi></div><div class="pair">'+num('نصف القطر بالمتر','radius',site.radius,5000,1)+num('أقصى خطأ بالمتر','accuracy',site.accuracy,500,1)+'</div>'+
 selectField(tr('التسامح مع اختلاف توقيت الجهاز','Device clock tolerance'),'clockTolerance',
   [[30,tr('صارم · 30 ثانية','Strict · 30 seconds')],[60,tr('متوازن · 60 ثانية','Balanced · 60 seconds')],[120,tr('مرن · 120 ثانية (الافتراضي)','Flexible · 120 seconds (default)')]],c.clockTolerance)+
 '<p>'+tr('ينطبق على فرق الساعة فقط. يجب أن تكون قراءة الموقع خلال آخر 30 ثانية. يُعتمد وقت الخادم لتسجيل الدوام.','Only the clock difference is compensated. Location must be at most 30 seconds old. Attendance uses server time.')+'</p>';
 case 7:return calendarEditor.current()==='year'?timeline():calendarEditor.render(destination);
 case 1:if(!p)return button('تقويم الموظفين والنماذج','panel',7)+button('＋ جدول مباشر','addPlan')+button('＋ عطلة','holiday');
 return selectField('الجدول','plan',c.plans.map((x,i)=>[i,x.name||tr('جدول ','Schedule ')+(i+1)]),selectedPlan)+button('＋ جدول جديد','addPlan')+button('＋ عطلة','holiday')+(c.plans.length?button('حذف الجدول','removePlan'):'')+
 '<div class="pair">'+input('اسم المجموعة أو المناسبة','title','text',p.name||tr('جدول ','Schedule ')+(selectedPlan+1))+num('الأولوية · الأعلى يُطبّق أولاً','priority',p.priority??0,999)+input('من','from','date',p.from)+input('إلى','to','date',p.to)+'</div>'+
 '<div class="days">'+['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'].map((n,i)=>'<label><input type="checkbox" name="weekday" value="'+i+'" '+(p.days.includes(i)?'checked':'')+'>'+n+'</label>').join('')+'</div>'+
 (p.shifts.length?p.shifts.map(([a,b])=>'<div class="pair">'+input('بداية الدوام','start','time',a)+input('نهاية الدوام','finish','time',b)+'</div>').join(''):'<p>عطلة</p>')+'<h3>الموظفون المشمولون</h3>'+people(p.staff);
 case 2:{
   const policies=[
     ['late','سماح الحضور بالدقائق',120,0,'يُحتسب التأخير الزائد بعد مرور هذه الدقائق من بداية الدوام.'],
     ['early','سماح الانصراف بالدقائق',120,0,'لا يُعدّ الانصراف مبكرًا ضمن هذه الدقائق قبل نهاية الدوام.'],
     ['window','نافذة التسجيل بالدقائق',240,1,'تفتح نافذة الحضور قبل بداية الدوام بهذه المدة وتستمر نافذة الانصراف بعدها حتى هذه المدة من نهاية الدوام.'],
     ['validity','مدة اعتماد المتصفح بالأيام',730,1,'مدة الاعتماد على الخادم. قد يحذف المتصفح ملف الاعتماد مبكرًا، ويحدّ Chrome صلاحيته إلى 400 يوم.']
   ];
   return '<div class="cal-scroll policy-list"><table><thead><tr>'+['اسم السياسة','القيمة','الشرح'].map(x=>'<th>'+ui(x)+'</th>').join('')+'</tr></thead><tbody>'+
     policies.map(([key,name,max,min,help])=>'<tr><th scope="row">'+ui(name)+'</th><td>'+num('<span class="sr">'+ui(name)+'</span>',key,c[key],max,min)+'</td><td>'+ui(help)+'</td></tr>').join('')+
     '</tbody></table></div>'+button(ui('حدود المغادرات في الإجازات والمغادرات'),'panel',5);
 }
 case 3:return '<p>اختر موظفين لهم جدول عمل. يسري الاختيار في وضع التجربة فقط.</p>'+people(c.pilot);
 case 4:return selectField('المسؤول','scopeUser',settings.staff.map(u=>[u.uid,u.name]),scopeUser)+'<p>حدّد الموظفين الذين يحق للمسؤول متابعتهم ضمن صلاحيات دوره في إدارة المستخدمين.</p>'+people(c.scope[scopeUser]||[]);
 case 5:return leaveEditor.render();
 case 6:return recipientPanel();
 case 8:return selectField('وضع التسجيل','mode',Object.entries(modes),c.mode)+button('المشاركون في التجربة','panel',3)+button('تقويم الموظفين وفحص التغطية','panel',7)+'<p>تكليفات التقويم والعطل · '+calendarLinks(c)+'</p>'+leaveEditor.overview()+recipientReview()+'<h3>'+modes[c.mode]+'</h3><p>'+tr('نطاق المدرسة ','School radius ')+esc(site.radius)+tr(' م · الدقة ',' m · Accuracy ')+esc(site.accuracy)+tr(' م · فرق الساعة ±',' m · Clock tolerance ±')+esc(c.clockTolerance)+tr(' ث · المشاركون في التجربة ',' s · Pilot participants ')+c.pilot.length+'</p>'+c.plans.map(x=>card('<b>'+esc(x.name||tr('جدول','Schedule'))+' · '+x.staff.length+tr(' موظف',' staff')+'</b><p>'+esc(x.from)+' — '+esc(x.to)+'</p><bdi>'+esc(x.shifts.map(a=>a.slice(0,2).join(' – ')).join(' / ')||'عطلة')+'</bdi>')).join('')+'<p>تسري التغييرات فور النشر. راجع الجداول قبل التفعيل.</p>'+button('نشر الإعدادات','publish','','save');
 }
}
let signature;
function formValues(f){
 return JSON.stringify([...new FormData(f)].filter(([name])=>!['plan','scopeUser','jump','cal-index','lv-index','lv-employee'].includes(name)));
}
function mounted(){
 const f=root.querySelector('#oaeditor');
 f.onsubmit=ev=>ev.preventDefault();
 if(panel===5){
   f.oninput=()=>leaveEditor.updateSummary(f);
   leaveEditor.updateSummary(f);
 }
 if(panel===7&&calendarEditor.current()==='holidays')f.oninput=()=>{
   const pane=f.querySelector('.cal-duty:not([hidden])');
   if(pane)pane.querySelector('.warn').hidden=!pane.querySelector('[value=season]:checked')||!!pane.querySelector('[type=checkbox]:checked');
 };
 if(f.querySelector('#cal-staff-search')){
   calendarEditor.filterStaff(f);
   f.oninput=ev=>{if(ev.target.id==='cal-staff-search')calendarEditor.filterStaff(f);};
 }
 signature=formValues(f);
}
function collect(){
 const f=root.querySelector('#oaeditor');if(!f)return;
 if(formValues(f)===signature)return;
 signature=formValues(f);
 const data=new FormData(f),c=model,p=c.plans[selectedPlan];
 const number=k=>data.get(k)===''?null:Number(data.get(k));
 if(panel===0){c.reviewStart=data.get('reviewStart');c.mode=data.get('mode');c.clockTolerance=number('clockTolerance');for(const k of ['radius','accuracy'])c.sites.school[k]=number(k);}
 if(panel===9)model.calendarRules.groups.forEach((g,i)=>{
   const plan=data.get('groupPlan'+i),policy=data.get('groupLeave'+i);
   if(plan!==null&&plan!==(g.template||''))g.template=plan;
   if(policy!==null)for(const p of model.leave.policies){
     if(p.id===policy&&!p.groups.includes(g.id))p.groups.push(g.id);
     if(p.id!==policy&&p.groups.includes(g.id))p.groups=p.groups.filter(id=>id!==g.id);
   }
 });
 if(panel===8)c.mode=data.get('mode');
 if(panel===7&&calendarEditor.current()!=='year')calendarEditor.collect(f);
 if(panel===1&&p)Object.assign(p,{name:data.get('title'),priority:number('priority'),from:data.get('from'),to:data.get('to'),days:data.getAll('weekday').map(Number),staff:data.getAll('member'),shifts:data.getAll('start').map((a,i)=>[a,data.getAll('finish')[i],p.shifts[i]?.[2]||'school'])});
 if(panel===2)for(const k of ['late','early','window','validity'])c[k]=number(k);
 if(panel===6){
  // Keep stale selections until the administrator explicitly removes them.
  const stale=recipientGroups().invalid.map(u=>u.id);
  c.digest=[...new Set([...data.getAll('member'),...stale])];
 }
 if(panel===3)c.pilot=data.getAll('member');
 if(panel===4&&scopeUser)c.scope[scopeUser]=data.getAll('member');
 if(panel===5)leaveEditor.collect(f);

}
let destination='overview',year=Number(state.today.slice(0,4));
const folders=[
 ['overview','نظرة عامة',[9]],['people','الموظفون',[7]],['schedule','الدوام والعطل',[7,2]],
 ['leaves','الإجازات والمغادرات',[5]],['punch','التسجيل',[0,3]],['reports','الصلاحيات والتنبيهات',[4,6]]
];
let base;
function changeCount(){
 const normalize=x=>JSON.parse(window.OlamaSettings.normalized(x));
 const a=normalize(model),b=normalize(base);
 const keys=new Set([...Object.keys(a),...Object.keys(b)]);
 return [...keys].filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k])).length;
}
function overview(){
 const cal=model.calendarRules;
 const rows=cal.groups.map((g,i)=>{
   const policy=model.leave.policies.find(p=>p.groups.includes(g.id));
   const opts=[['','غير محدد'],...cal.templates.filter(t=>t.from||t.id===g.template).map(t=>[t.id,t.name])];
   const holidays=cal.holidays.filter(h=>!h.groups?.length||h.groups.includes(g.id));
   return '<tr><th>'+esc(g.name)+'<small>'+g.staff.length+' موظف</small></th><td>'+selectField('<span class="sr">نموذج الدوام</span>','groupPlan'+i,opts,g.template)+'</td>'+
    '<td>'+button(holidays.length+' عطل','destination','7|schedule|holidays')+'</td><td>'+
    selectField('<span class="sr">سياسة الإجازات</span>','groupLeave'+i,[['','غير محددة'],...model.leave.policies.map(p=>[p.id,p.name])],policy?.id)+'</td><td>'+button(esc(policy?.limits?.daily??model.permissions?.daily??'تحديد')+' / يوم','policy',policy?.id)+'</td></tr>';
 }).join('');
 return '<p>تطبّق خيارات الموظف الفردية قبل إعدادات مجموعته.</p><div class="oa-scroll"><table><thead><tr><th>المجموعة</th><th>نموذج الدوام</th><th>العطل</th><th>سياسة الإجازات</th><th>المغادرات</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
 button(rows?'تعديل المجموعات':'أنشئ مجموعة للبدء','destination','7|people')+button('نماذج الدوام','destination','7|schedule|templates')+button('سياسات الإجازات','policy');
}
function timeline(){
 const cal=model.calendarRules,start=Date.UTC(year,0),end=Date.UTC(year+1,0);
 function band(x,color){
   const a=Math.max(start,Date.parse(x.from)),b=Math.min(end,Date.parse(x.to)+86400000);
   if(!(a<b))return '';
   const label=esc(x.name+' · '+x.from+' – '+x.to);
   return '<span title="'+label+'" aria-label="'+label+'" class="band-'+color+'" style="inset-inline-start:'+100*(a-start)/(end-start)+'%;width:'+100*(b-a)/(end-start)+'%"></span>';
 }
 return '<div class="line">'+button('السابق','year',-1)+'<b>'+year+'</b>'+button('التالي','year',1)+'</div><div class="year-track"><b>المجموعة</b><div>'+Array.from({length:12},(_,i)=>'<bdi>'+(i+1)+'</bdi>').join('')+'</div></div>'+
 cal.groups.map(g=>{
  const t=cal.templates.find(x=>x.id===g.template);
  return '<div class="year-track"><b>'+esc(g.name)+'</b><div>'+(t?band(t,'action'):'')+
    cal.holidays.filter(h=>!h.groups?.length||h.groups.includes(g.id)).map(h=>band(h,h.kind==='season'?'season':'official')).join('')+
    cal.duties.filter(x=>x.group===g.id).map(x=>x.saturday?calendarEditor.dutyDates(x,year).map(d=>band({...x,from:d,to:d},'leave')).join(''):band(x,'leave')).join('')+'</div></div>';
 }).join('')+'<p class="swatches">'+[['action','نموذج الدوام'],['official','عطلة رسمية'],['season','عطلة مرصودة'],['leave','تكليف']].map(([k,v])=>'<i class="band-'+k+'"></i>'+ui(v)).join('')+'</p>';
}
function setup(){
 const current=folders.find(x=>x[0]===destination);
 const nav=folders.map(([id,name,panels])=>button(name,'destination',panels[0]+'|'+id,id===destination?'selected':'')).join('');
 const sub=destination==='schedule'?'<div class="oa-sub oa-schedule-tabs">'+
   button('التقويم','destination','7|schedule',panel===7&&calendarEditor.current()==='year'?'current':'')+
   calendarEditor.navigation(destination,panel===7)+button('سياسات الدوام','destination','2|schedule',panel===2?'current':'')+'</div>':current?.[2].length>1?'<div class="oa-sub">'+current[2].map(i=>button(sections[i],'destination',i+'|'+destination,panel===i?'current':'')).join('')+'</div>':'';
 return '<div class="workspace oa-settings">'+sidebar('<div class="mlinks">'+nav+'</div>')+'<section><div class="oa-head"><h2>'+esc(current?.[1]||sections[panel])+'</h2><div class="oa-save"><span>الإصدار '+esc(settings.version)+' · <b id="changes">'+changeCount()+'</b> حقول غير منشورة</span>'+button('حفظ مسودة','draft')+button('مراجعة ونشر','panel',8,'save')+'</div></div>'+sub+
 '<form id="oaeditor">'+fields()+'</form><p id="feedback" role="status">'+(settings.revision?'مسودة محفوظة':'')+'</p>'+
 '</section></div>';
}
function redraw(){
 root.querySelector('.body').innerHTML=setup();
 mounted();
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
    selectedPlan=i;return [1,'أكمل اسم الجدول والتواريخ والأيام والموظفين وتحقق من ساعات الدوام'];
  }
 }
 if(!calendarLinks(c)&&c.mode==='pilot'&&(!c.pilot.length||c.pilot.some(id=>!c.plans.some(p=>p.shifts.length&&p.staff.includes(id)))))return [3,'اختر مشاركين لديهم جداول عمل'];
}

function blockedDeparture(){
 const policy=leaveEditor.invalidPolicy();
 if(!policy)return false;
 destination='leaves';panel=5;leaveEditor.focusPolicy(policy.id);redraw();
 const field=root.querySelector('[name="lv-l-daily"]');
 field.focus();
 root.querySelector('#lv-error').scrollIntoView({block:'center'});
 return true;
}

async function click(b,value,e,ref){
 switch(b.dataset.op){
 case 'refreshRecipients':collect();await refreshRecipients();redraw();return;
 case 'removeRecipients':{
   collect();
   const allowed=new Set(recipientGroups().eligible.map(u=>u.eid));
   model.digest=model.digest.filter(id=>allowed.has(id));
   redraw();return;
 }
 case 'leave':collect();if(e==='check'&&blockedDeparture())return;await leaveEditor.act(e,ref);redraw();return;
 case 'cal':
   if(e==='detail'){
     const pane=root.querySelector('.month-detail');pane.open=true;
     pane.querySelectorAll('[data-date]').forEach(row=>row.setAttribute('aria-selected',String(row.dataset.date===ref)));
     pane.querySelector('[aria-selected=true]')?.scrollIntoView({block:'center'});return;
   }
   collect();
   if(e==='choose')return calendarEditor.chooseDates(root,redraw);
   await calendarEditor.act(e,ref);redraw();
   if(e==='add'||e==='index')root.querySelector('.cal-duty:not([hidden]) [name^=cal-name]')?.focus();
   return;
 case 'year':collect();year+=Number(value);redraw();return;
 case 'policy':collect();destination='leaves';panel=5;leaveEditor.focusPolicy(value);redraw();return;
 case 'destination':case 'panel':{
   collect();panel=Number(e);destination=panel===8?'review':ref||(panel===7?'schedule':'')||folders.find(x=>x[2].includes(panel))?.[0]||'overview';
   if(panel===7)await calendarEditor.act('tab',ref==='people'?'groups':value.split('|')[2]||'year');
   redraw();return;
 }
 case 'all':case 'none':
   root.querySelectorAll('.people label:not([hidden]) input').forEach(el=>el.checked=b.dataset.op==='all');return;
 case 'addPlan':case 'holiday':{
   collect();const p=newPlan();
   if(b.dataset.op==='holiday')Object.assign(p,{name:'عطلة',to:p.from,priority:100,days:[0,1,2,3,4,5,6],shifts:[]});
   selectedPlan=model.plans.push(p)-1;redraw();return;
 }
 case 'removePlan':if(confirm(ui('حذف الجدول من المسودة؟'))){model.plans.splice(selectedPlan,1);selectedPlan=0;redraw();}return;
 case 'draft':{
   collect();const r=await api('draft',{settings:model,version:settings.version,revision:settings.revision||0});
   settings.revision=r.revision;settings.draft=cloneSettings(model);if([5,7].includes(panel))redraw();root.querySelector('#feedback').textContent='تم حفظ المسودة دون تغيير الدوام المنشور';return;
 }
 case 'publish':{
   collect();if(blockedDeparture())return;
   if(model.digest?.length){
     await refreshRecipients();
     if(recipientGroups().invalid.length){
       panel=6;destination='reports';redraw();root.querySelector('[role="alert"]').focus();return;
     }
   }
   const error=validateModel();
   if(error){panel=error[0];destination=folders.find(x=>x[2].includes(panel))?.[0];redraw();const msg=root.querySelector('#feedback');msg.textContent=error[1];msg.scrollIntoView({block:'center'});return;}
   let review='';
   if(calendarLinks(model)||model.calendarRules?.service.length){
     const preview=await calendarEditor.check(state.today.slice(0,7));
     const gaps=preview.rows.filter(r=>r.gaps.some(d=>d>=state.today));
     review='<p>تكليفات التقويم · '+calendarLinks(model)+' · موظفون بلا تغطية من اليوم حتى نهاية الشهر · '+gaps.length+'</p>';
     if(gaps.length)review+='<p role="alert">راجع تقويم الموظفين. تتطلب الأيام بلا جدول مراجعة عند تجهيز الشهر عند تطبيق التكليفات.</p>';
   }
   return sheet('تأكيد النشر · '+modes[model.mode],review+'<p>الجداول المباشرة · '+model.plans.length+'</p>',data=>api('publish',{version:settings.version,revision:settings.revision||0,settings:model,...data}));
 }

 }
}
function change(t){
 if(t.closest('#oaeditor')&&!(panel===5&&leaveEditor.redraws(t.name))){
   collect();root.querySelector('#changes').textContent=changeCount();
 }
 if(panel===5&&leaveEditor.redraws(t.name)){
   leaveEditor.change(t,root.querySelector('#oaeditor'),formValues(root.querySelector('#oaeditor'))!==signature);redraw();return;
 }
 if(panel===7&&/^cal-(saturday|firstMonth|lastMonth)/.test(t.name)){
   const choose=t.value==='chosen'||(t.name.startsWith('cal-firstMonth')&&t.closest('.cal-duty').querySelector('[name^=cal-saturday]').value==='chosen');
   redraw();if(choose)calendarEditor.chooseDates(root,redraw);return;
 }
 if(panel===7&&t.closest('.cal-duty')){calendarEditor.refreshListing(root.querySelector('#oaeditor'));return;}
 if(panel===7&&t.name.startsWith('cal-off')){collect();redraw();return;}
 if(panel===7&&t.name==='cal-index'){
   collect();calendarEditor.act('index',t.value);redraw();return;
 }
 if(panel===7&&['cal-month','cal-employee'].includes(t.name)){
   collect();calendarEditor.act('tab','preview');redraw();return;
 }
 if(['plan','scopeUser','jump'].includes(t.name)){
  collect();
  if(t.name==='plan')selectedPlan=Number(t.value);
  if(t.name==='jump')panel=Number(t.value);
  if(t.name==='scopeUser')scopeUser=t.value;
  redraw();return;
 }

}
initModel();
base=cloneSettings(model);
if(settings.draft)initModel(settings.draft);
async function showEmployee(){
 collect();
 await calendarEditor.act('check');
 redraw();
}
return {setup,click,change,mounted,showEmployee};
};

// Compare effective values without rewriting the submitted configuration.
window.OlamaSettings.normalized=function(value){
 function canonical(x){
   if(Array.isArray(x))return x.length?x.map(canonical):null;
   if(!x||typeof x!=='object')return x;
   const pairs=[];
   for(const k of Object.keys(x).sort()){
     const v=canonical(x[k]);
     if(v===null||v===undefined||v===''||k==='_version'||k==='_published')continue;
     pairs.push([k,v]);
   }
   return pairs.length?Object.fromEntries(pairs):null;
 }
 return JSON.stringify(canonical({clockTolerance:120,...value})||{});
};

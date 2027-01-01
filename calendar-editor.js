// HR editor. Only the PHP resolver decides which shifts actually apply.
window.OlamaCalendar = function({ui=x=>x,tr=a=>a,esc,button,selectField,api,settings,today,staff,model}){
 const names={groups:'تعريف المجموعات',members:'ربط الموظفين',types:'أنواع الدوام',templates:'نماذج الدوام',holidays:'عطل الموظفين',duties:'التكليفات',service:'فترات الخدمة',preview:'تقويم الشهر'};
 const kinds={weekly:'دوام اعتيادي',season:'موسمي',holiday:'عطلة رسمية',exception:'دوام استثنائي'};
 const days=['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
 const types={work:'دوام',gap:'بلا جدول',inactive:'خارج الخدمة',holiday:'عطلة',rest:'راحة'};
 const rules=model.calendarRules||(model.calendarRules={});
 for(const list of ['groups','templates','rules','service','individuals','holidays','duties'])if(!rules[list])rules[list]=[];
 const employees=staff.map(x=>[x.eid,x.name+' · '+x.eid]);
 if(rules.rules.length)names.rules='ارتباطات سابقة';
 if(!rules.types)rules.types=['مدرسي','عطلة الشتاء','عطلة الصيف'].map((name,i)=>({id:'type'+i,name}));
 const labels={types:'نوع دوام',templates:'نموذج دوام',holidays:'عطلة',duties:'تكليف',service:'فترة خدمة',rules:'ارتباط سابق'};
 const templateOptions=label=>[['',label],...rules.templates.map(t=>[t.id,t.name])];
 let tab='groups',index=0,month=today.slice(0,7),eid=staff[0]?.eid||'',result=null;
 const btn=(label,action,value='')=>button(label,'cal',action+'|'+value);
 const field=(label,key,value,type='text')=>'<label>'+label+'<input type="'+type+'" name="cal-'+key+'" value="'+esc(value)+'"></label>';
 const select=(label,key,options,value)=>selectField(label,'cal-'+key,options,value);
 const person=id=>employees.find(x=>x[0]===id)?.[1]||id;
 function create(){
   const id='r'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
   const week=days.map((_,n)=>n<5?[['07:30','14:30','school']]:[]);
   return {groups:{id,name:'',staff:[],template:''},templates:{id,name:'',week,type:rules.types[0]?.id||'',from:today,to:''},
     types:{id,name:''},holidays:{name:'',from:today,to:today,kind:'official',groups:[]},
     duties:{name:'',from:today,to:today,group:'',eid:'',start:'08:00',finish:'12:00'},
     rules:{name:'',from:today,to:today,kind:'weekly',group:'',template:'',priority:10},
     service:{eid:'',from:'',to:''}}[tab];
 }
 const groups=rules.groups;
 groups.forEach(g=>delete g.job);
 const paused=new Map();
 const legacyTemplates=new Set(rules.templates.filter(t=>!t.from&&!t.to&&!t.type).map(t=>t.id));
 const linked=id=>groups.filter(g=>g.staff.includes(id));
 const savedGroups=()=>(settings.draft||settings.settings)?.calendarRules?.groups||[];
 function lockReason(g){
   if(g.staff.length)return 'مرتبطة بموظفين';
   if([...rules.rules,...rules.duties].some(r=>r.group===g.id))return 'مرتبطة بتكليف';
   if(rules.holidays.some(h=>h.groups?.includes(g.id)))return 'مرتبطة بعطلة';
   if(model.leave?.policies?.some(p=>p.groups.includes(g.id)))return 'مرتبطة بسياسة إجازات';
   if(savedGroups().some(x=>x.id===g.id&&x.staff.length))return 'احفظ فك الربط كمسودة أولاً';
   return '';
 }
 function groupTable(){
   return '<div class="cal-new">'+field('اسم المجموعة الجديدة','newGroup','')+btn('+ إضافة مجموعة','newGroup')+'</div>'+
     '<p>عدّل الاسم ونموذج الدوام داخل الجدول. اربط الأسماء من تبويب «ربط الموظفين».</p>'+
     '<div class="cal-scroll"><table><thead><tr><th>اسم المجموعة</th><th>نموذج الدوام</th><th>الموظفون</th><th>الإجراء</th></tr></thead><tbody>'+
     groups.map((g,i)=>{
       const reason=lockReason(g);
       return '<tr><td>'+field('<span class="sr">اسم المجموعة</span>','groupName'+i,g.name)+'</td><td>'+
         select('<span class="sr">نموذج المجموعة</span>','groupTemplate'+i,templateOptions('بدون نموذج'),g.template)+'</td><td>'+g.staff.length+'</td><td>'+
         (reason?'<button type="button" disabled>حذف المجموعة</button><small>'+reason+'</small>':btn('حذف المجموعة','deleteGroup',i))+'</td></tr>';
     }).join('')+'</tbody></table></div>'+(groups.length?'':'<p>أضف أول مجموعة للبدء.</p>');
 }
 function memberTable(){
   const choices=[['','بدون مجموعة'],...groups.map(g=>[g.id,g.name])];
   return '<p>نموذج الموظف له الأولوية خلال صلاحيته، ثم يعود إلى نموذج المجموعة.</p>'+
     '<input type="search" id="calSearch" aria-label="بحث الموظفين" placeholder="ابحث بالاسم أو الرقم">'+
     '<div class="cal-scroll cal-members"><table><thead><tr><th>الرقم</th><th>الموظف</th><th>المجموعة</th><th>نموذج الموظف</th></tr></thead><tbody>'+
     staff.map((u,i)=>{
       const current=linked(u.eid);
       const options=current.length>1?[['!','الاحتفاظ · '+current.map(x=>x.name).join('، ')],...choices]:choices;
       const value=current.length>1?'!':current[0]?.id||'';
       const override=rules.individuals.find(x=>x.eid===u.eid);
       return '<tr data-person="'+esc([u.eid,u.name].join(' '))+'"><td>'+esc(u.eid)+'</td><td>'+esc(u.name)+'</td><td>'+
         select('<span class="sr">مجموعة '+esc(u.name)+'</span>','assigned'+i,options,value)+'</td><td>'+
         select('<span class="sr">نموذج '+esc(u.name)+'</span>','override'+i,templateOptions('حسب المجموعة'),override?.template)+'</td></tr>';
     }).join('')+'</tbody></table></div>';
 }
 function assign(id,value){
   if(value==='!')return;
   for(const g of groups){
     const pos=g.staff.indexOf(id);
     if(g.id===value){if(pos<0)g.staff.push(id);}
     else if(pos>=0)g.staff.splice(pos,1);
   }
 }
 function editor(row){
   if(tab==='service')return select('الموظف','eid',[['','اختر الموظف'],...employees],row.eid)+
     btn('استخدام تاريخ التعيين من بيانات الموظف','appointment')+
     field('بدء الخدمة','from',row.from,'date')+field('آخر يوم خدمة · اختياري','to',row.to,'date')+
     '<p>بدون فترات مسجلة يبقى الدوام حسب الجدول. أضف فترة مستقلة لكل إعادة تعيين.</p>';
   let html=field('الاسم','name',row.name);
   if(tab==='templates')return html+select('نوع الدوام','type',[['','اختر النوع'],...rules.types.map(x=>[x.id,x.name])],row.type)+
     '<div class="pair">'+field('صالح من','from',row.from||'','date')+field('صالح حتى','to',row.to||'','date')+'</div>'+
     '<div class="cal-scroll cal-weekly"><table><thead><tr><th>اليوم</th><th>بداية الدوام</th><th>نهاية الدوام</th><th>عطلة</th><th>الفترات</th></tr></thead><tbody>'+
     row.week.map((shifts,i)=>{
       const cells=col=>(shifts.length?shifts:[['','']]).map((s,j)=>'<input aria-label="'+days[i]+(col?' نهاية':' بداية')+'" type="time" name="cal-'+(col?'b':'a')+i+'-'+j+'" value="'+esc(s[col])+'" '+(!shifts.length?'disabled':'')+'>').join('');
       return '<tr><th scope="row">'+days[i]+'</th><td>'+cells(0)+'</td><td>'+cells(1)+'</td><td><input type="checkbox" aria-label="عطلة '+days[i]+'" name="cal-off'+i+'" '+(!shifts.length?'checked':'')+'></td><td>'+
        (shifts.length?btn('+ فترة','shift',i):'—')+(shifts.length>1?btn('إزالة الأخيرة','drop',i+':'+(shifts.length-1)):'')+'</td></tr>';
     }).join('')+'</tbody></table></div><p>النهاية قبل البداية تعني دواماً ليلياً.</p>';
   const choices=list=>[['','اختر'],...list.map(x=>[x.id,x.name])];
   return html+select('النوع','kind',Object.entries(kinds),row.kind)+
     select('المجموعة','group',choices(rules.groups),row.group)+
     select('النموذج · يُتجاهل للعطلة الرسمية','template',choices(rules.templates),row.template)+
     field('من','from',row.from,'date')+field('إلى','to',row.to,'date')+
     field('الأولوية','priority',row.priority,'number')+
     '<p>الأولوية الأعلى تحل محل اليوم كاملاً، بما فيه أيام الراحة. استخدم أولوية أعلى للعطل والجداول الموسمية. استخدم ربط الموظفين لاختيار نموذج فردي.</p>';
 }
 let stripMonth=today.slice(0,7);
 function strip(){
   const start=new Date(stripMonth+'-01T00:00Z');
   const cells=[];
   for(let date=start;date.toISOString().startsWith(stripMonth);date.setUTCDate(date.getUTCDate()+1)){
     const iso=date.toISOString().slice(0,10),d=date.getUTCDay();
     const templates=rules.templates.filter(t=>t.week?.[d]&&(!t.from||t.from<=iso)&&(!t.to||iso<=t.to));
     const off=templates.length?templates.every(t=>!t.week[d].length):d>=5;
     const matches=rules.holidays.filter(h=>h.from<=iso&&iso<=h.to);
     const kind=matches.some(h=>h.kind!=='season')?'official':off?'off':matches.length?'season':'';
     const label=ui(({official:'رسمية',season:'مرصودة',off:'راحة'})[kind]||'');
     cells.push('<div class="cal-'+kind+'">'+tr(['أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'][d],['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d])+'<b>'+date.getUTCDate()+'</b>'+label+'</div>');
   }
   return '<div class="line">'+btn(ui('السابق'),'shiftMonth',-1)+'<bdi>'+stripMonth+'</bdi>'+btn(ui('التالي'),'shiftMonth',1)+'</div><div class="cal-strip">'+cells.join('')+'</div>';
 }
 function listing(duty){
   const titles=[labels[tab],'الفترة',duty?'الساعات':'النوع','تشمل','إجراء'];
   const rows=rules[tab].map((r,i)=>{
     const count=1+(Date.parse(r.to)-Date.parse(r.from))/86400000;
     const audience=duty?(r.eid?person(r.eid):groups.find(g=>g.id===r.group)?.name||'—'):
       groups.filter(g=>r.groups?.includes(g.id)).map(g=>g.name).join('، ')||ui('جميع الموظفين');
     const season=r.kind==='season';
     const type=duty?'<bdi>'+esc(r.start)+' – '+esc(r.finish)+'</bdi>':'<span class="cal-tag cal-'+(season?'season':'official')+'">'+ui(season?'مرصودة':'رسمية')+'</span>';
     return '<tr aria-selected="'+(index===i)+'"><td>'+(esc(r.name)||ui('بدون اسم')+'<small>'+ui('أدخل الاسم قبل النشر')+'</small>')+'</td><td><bdi>'+esc(r.from)+'</bdi> – <bdi>'+esc(r.to)+'</bdi><small>'+(count>0?count+tr(' يوم',' days'):'—')+'</small></td><td>'+type+'</td><td>'+esc(audience)+'</td><td>'+btn(ui('تعديل'),'index',i)+'</td></tr>';
   }).join('');
   return '<div><div class="cal-scroll"><table><thead><tr>'+titles.map(t=>'<th>'+ui(t)+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table></div>'+
     (duty?'':'<p>'+ui('إذا وقعت عطلة رسمية داخل عطلة مرصودة تُحتسب رسمية.')+'</p>')+'</div>';
 }
 function definitions(){
   const duty=tab==='duties',dated=tab!=='types';
   const targets=[['','اختر المجموعة أو الموظف'],...groups.map(g=>['g:'+g.id,'مجموعة · '+g.name]),...employees.map(([id,name])=>['e:'+id,'موظف · '+name])];
   const heading=duty?'يحوّل يوم الراحة أو العطلة إلى دوام رسمي ضمن المدة المحددة. يظل يوم العمل العادي كما هو.':dated?'تسري هذه العطل على دوام الموظفين ولا تغيّر تقويم الطلبة.':'عدّل أسماء الأنواع هنا دون تغيير ارتباط النماذج بها.';
   const top='<p>'+ui(heading)+'</p>'+btn(tr('+ إضافة ','+ Add ')+ui(labels[tab]),'add');
   if(dated){
     const panels=rules[tab].map((r,i)=>{
       const dates=field(ui('من تاريخ'),'from'+i,r.from,'date')+field(ui('إلى تاريخ'),'to'+i,r.to,'date');
       const target=duty?select(ui('المكلّف'),'target'+i,targets,r.eid?'e:'+r.eid:'g:'+r.group):'';
       const options=['official','season'].map(k=>'<label><input type="radio" name="cal-kind'+i+'" value="'+k+'" '+((r.kind||'official')===k?'checked':'')+'>'+ui(k==='official'?'رسمية: لا تُخصم من رصيد أحد':'مرصودة: تُحتسب من استحقاق المعلمين والسائقين')+'</label>').join('');
       const audience=groups.map((g,j)=>'<label><input type="checkbox" name="cal-audience'+i+'-'+j+'" '+(r.groups?.includes(g.id)?'checked':'')+'>'+esc(g.name)+'</label>').join('');
       return '<div class="cal-duty" '+(i===index?'':'hidden')+'>'+field(ui(duty?'اسم التكليف':'اسم العطلة'),'name'+i,r.name)+dates+
         (duty?target+field(ui('من ساعة'),'start'+i,r.start,'time')+field(ui('إلى ساعة'),'finish'+i,r.finish,'time'):
           '<fieldset><legend>'+ui('نوع العطلة')+'</legend>'+options+'</fieldset><fieldset><legend>'+ui('تشمل')+'</legend>'+audience+'</fieldset><p class="lv-note warn" '+(r.kind==='season'&&!r.groups?.length?'':'hidden')+'>'+ui('هذه العطلة المرصودة تشمل الجميع بمن فيهم الإداريون أصحاب الرصيد المرن.')+'</p>')+
         btn(ui('حذف'),'deleteRow',i)+'</div>';
     }).join('');
     return top+(duty?'':strip())+'<div class="cal-split">'+listing(duty)+panels+'</div>';
   }
   return top+'<div class="cal-scroll cal-def"><table><thead><tr><th>الاسم</th>'+
     (dated?'<th>من تاريخ</th><th>إلى تاريخ</th>':'')+'<th>الإجراء</th></tr></thead><tbody>'+
     rules[tab].map((r,i)=>{
       const cell=(k,type)=>'<td>'+field('<span class="sr">'+labels[tab]+'</span>',k+i,r[k],type)+'</td>';
       return '<tr>'+cell('name','text')+(dated?cell('from','date')+cell('to','date'):'')+
         '<td>'+btn('حذف','deleteRow',i)+'</td></tr>';
     }).join('')+'</tbody></table></div>';
 }
 function preview(){
   const active=employees.filter(([id])=>result?.rows.some(x=>x.id===id&&(x.covered??x.work)>0));
   let html=field('الشهر','month',month,'month')+btn('عرض التقويم','check');
   if(!result)return html;
   if(!active.length)return html+'<p>لا توجد جداول لهذا الشهر. اختر شهراً آخر.</p>';
   html+=select('الموظف','employee',active,eid);
   return html+'<h3>'+esc(person(eid))+' · '+esc(month)+'</h3><div class="cal-grid">'+days.map(d=>'<b>'+d+'</b>').join('')+
     Object.entries(result.detail).map(([date,d],i)=>'<div class="cal-'+d.type+'" '+(!i?'style="grid-column-start:'+(new Date(date+'T12:00:00').getDay()+1)+'"':'')+'><b>'+date.slice(-2)+'</b> '+types[d.type]+'<br>'+esc(d.name)+d.shifts.map(s=>'<bdi dir="ltr">'+esc(s.slice(0,2).join('–'))+'</bdi>').join('')+'</div>').join('')+
     '</div>';
 }
 function navigation(destination,enabled=true){
   const people=destination==='people';
   return Object.entries(names).filter(([k])=>['members','groups','service'].includes(k)===people)
    .map(([key,label])=>button(label,people?'cal':'destination',(people?'tab|':'7|schedule|')+key,enabled&&key===tab?(people?'selected':'current'):'')).join('');
 }
 function render(destination){
   let html='<div class="cal-editor">'+(destination==='people'?navigation(destination):'');
   if(tab==='groups')return html+groupTable()+'</div>';
   if(tab==='members')return html+memberTable()+'</div>';
   if(tab==='preview')return html+preview()+'</div>';
   if(['types','holidays','duties'].includes(tab))return html+definitions()+'</div>';
   const list=rules[tab],label=labels[tab];
   if(tab!=='rules')html+='<hr>'+btn('+ إضافة '+label,'add');
   if(list.length){
     html+=select('اختيار '+label,'index',list.map((x,i)=>[i,tab==='service'?person(x.eid)+' '+x.from:x.name||label+' '+(i+1)]),index)+editor(list[index])+btn('حذف '+label,'remove');
   }
   return html+'</div>';
 }
 function collect(form){
   const data=new FormData(form),get=k=>data.get('cal-'+k);
   if(tab==='preview'){month=get('month');eid=get('employee')||eid;return;}
   if(tab==='groups'){
     groups.forEach((g,i)=>{
       g.name=get('groupName'+i).trim();
       g.template=get('groupTemplate'+i);
     });
     return;
   }
   if(tab==='members'){
     rules.individuals=staff.map((u,i)=>({eid:u.eid,template:get('override'+i)})).filter(x=>x.template);
     staff.forEach((u,i)=>{const value=get('assigned'+i);if(value!==null)assign(u.eid,value);});
     return;
   }
   if(['types','holidays','duties'].includes(tab)){
     rules[tab].forEach((r,i)=>{
       for(const k of ['name','from','to','start','finish'])if(get(k+i)!==null)r[k]=get(k+i).trim();
       if(tab==='holidays'){
         r.kind=get('kind'+i);
         r.groups=groups.filter((g,j)=>data.has('cal-audience'+i+'-'+j)).map(g=>g.id);
       }
       if(tab==='duties'){
         const target=get('target'+i);
         r.group=target.startsWith('g:')?target.slice(2):'';
         r.eid=target.startsWith('e:')?target.slice(2):'';
       }
     });
     return;
   }
   const row=rules[tab][index];if(!row)return;
   for(const k of ['name','type','eid','from','to','template','kind','group'])if(get(k)!==null)row[k]=get(k);
   if(tab==='templates'&&legacyTemplates.has(row.id)&&!row.type&&!row.from&&!row.to){
     delete row.type;delete row.from;delete row.to;
   }
   if(tab==='rules')row.priority=Number(get('priority'));
   if(tab==='templates')row.week=row.week.map((shifts,i)=>{
     const key=row.id+'-'+i;
     if(data.has('cal-off'+i)){
       if(shifts.length)paused.set(key,shifts.map((s,j)=>[get('a'+i+'-'+j),get('b'+i+'-'+j),s[2]]));
       return [];
     }
     if(!shifts.length)return paused.get(key)||[['07:30','14:30','school']];
     return shifts.map((s,j)=>[get('a'+i+'-'+j),get('b'+i+'-'+j),s[2]]);
   });
 }
 async function check(date=month){
   if(!date)throw Error('اختر الشهر');
   return api('calendarPreview',{version:settings.version,revision:settings.revision||0,settings:model,employee:eid,day:date+'-01'});
 }
 async function act(action,value){
   const list=rules[tab],row=list?.[index];
   result=null;
   switch(action){
    case 'tab': tab=value;index=0;break;
    case 'shiftMonth':{
     const d=new Date(stripMonth+'-01T00:00Z');
     d.setUTCMonth(d.getUTCMonth()+Number(value));stripMonth=d.toISOString().slice(0,7);break;
    }
    case 'index':index=Number(value);break;
    case 'add':index=list.push(create())-1;break;
    case 'deleteRow':
     if(tab==='types'&&rules.templates.some(t=>t.type===list[value].id))throw Error('النوع مرتبط بنموذج دوام');
     if(confirm('تأكيد حذف '+labels[tab]+'؟')){list.splice(Number(value),1);index=Math.max(0,Math.min(Number(value),list.length-1));}
     break;
    case 'remove':
     if(row.id&&[...groups,...rules.individuals].some(x=>x.template===row.id))throw Error('النموذج مرتبط بموظف أو مجموعة');
     if(row.id&&rules.rules.some(r=>r.group===row.id||r.template===row.id))throw Error('النموذج مرتبط بتكليف. عدّل التكليف أولاً.');
     if(confirm('حذف '+labels[tab]+' من المسودة؟')){list.splice(index,1);index=0;}break;
    case 'newGroup':{
     const name=document.querySelector('#oaeditor [name=cal-newGroup]').value.trim();
     if(!name||groups.some(g=>g.name===name))throw Error('أدخل اسم مجموعة جديداً وغير مكرر');
     groups.push({...create(),name});break;
    }
    case 'deleteGroup':{
     const group=groups[value],reason=lockReason(group);
     if(reason)throw Error(reason);
     if(confirm('حذف مجموعة «'+group.name+'» من المسودة؟'))groups.splice(Number(value),1);
     break;
    }
    case 'appointment':{
     const date=staff.find(x=>x.eid===row.eid)?.appointed;
     if(!date)throw Error('اختر موظفاً له تاريخ تعيين مسجّل');
     row.from=date;break;
    }
    case 'shift':row.week[value].push(['','','school']);break;
    case 'drop':{const [i,j]=value.split(':');row.week[i].splice(j,1);break;}
    case 'view':eid=value;result=await check();break;
    case 'check':{
      result=await check();
      const covered=result.rows.filter(x=>(x.covered??x.work)>0);
      if(covered.length&&!covered.some(x=>x.id===eid)){
        eid=covered[0].id;result=await check();
      }
      break;
    }
   }
 }
 // Refresh the summary without replacing active fields or losing focus.
 function refreshListing(form){
   if(!['holidays','duties'].includes(tab))return;
   const list=form.querySelector('.cal-split>div');
   if(!list)return;
   const fresh=document.createElement('div');
   fresh.innerHTML=listing(tab==='duties');
   const cells=fresh.querySelectorAll('tr[aria-selected=true] td');
   list.querySelectorAll('tr[aria-selected=true] td:not(:last-child)').forEach((cell,i)=>cell.innerHTML=cells[i].innerHTML);
   if(tab==='holidays'){
     fresh.innerHTML=strip();
     form.querySelector('.cal-strip').innerHTML=fresh.querySelector('.cal-strip').innerHTML;
   }
 }
 return {render,collect,act,check,navigation,refreshListing,current:()=>tab};
};

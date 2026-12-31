// HR editor. Only the PHP resolver decides which shifts actually apply.
window.OlamaCalendar = function({esc,button,selectField,api,settings,today,staff,model}){
 const names={groups:'تعريف المجموعات',members:'ربط الموظفين',templates:'نماذج الدوام',rules:'التكليفات والعطل',service:'فترات الخدمة',preview:'تقويم الشهر والتغطية'};
 const kinds={weekly:'دوام اعتيادي',season:'موسمي',holiday:'عطلة رسمية',exception:'دوام استثنائي'};
 const days=['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
 const types={work:'دوام',gap:'بلا جدول',inactive:'خارج الخدمة',holiday:'عطلة',rest:'راحة'};
 const rules=model.calendarRules||(model.calendarRules={});
 for(const list of ['groups','templates','rules','service'])if(!rules[list])rules[list]=[];
 const employees=staff.map(x=>[x.eid,x.name+' · '+x.eid]);
 const titles=[...new Set(staff.map(x=>x.job).filter(Boolean))].sort();
 let tab='groups',index=0,month=today.slice(0,7),eid=staff[0]?.eid||'',result=null;
 const btn=(label,action,value='')=>button(label,'cal',action+'|'+value);
 const field=(label,key,value,type='text')=>'<label>'+label+'<input type="'+type+'" name="cal-'+key+'" value="'+esc(value)+'"></label>';
 const select=(label,key,options,value)=>selectField(label,'cal-'+key,options,value);
 const person=id=>employees.find(x=>x[0]===id)?.[1]||id;
 function create(){
   const id='r'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
   const week=days.map((_,n)=>n<5?[['07:30','14:30','school']]:[]);
   return {groups:{id,name:'',staff:[],job:''},templates:{id,name:'',week},
     rules:{name:'',from:today,to:today,kind:'weekly',group:'',template:'',priority:10},
     service:{eid:'',from:'',to:''}}[tab];
 }
 const groups=rules.groups;
 const linked=id=>groups.filter(g=>g.staff.includes(id));
 const savedGroups=()=>(settings.draft||settings.settings)?.calendarRules?.groups||[];
 const titleOptions=[['','بدون اقتراح'],...titles.map(t=>[t,t])];
 function lockReason(g){
   if(g.staff.length)return 'مرتبطة بموظفين';
   if(rules.rules.some(r=>r.group===g.id))return 'مرتبطة بتكليف';
   if(savedGroups().some(x=>x.id===g.id&&x.staff.length))return 'احفظ فك الربط كمسودة أولاً';
   return '';
 }
 function groupTable(){
   return '<div class="cal-new">'+field('اسم المجموعة الجديدة','newGroup','')+btn('+ إضافة مجموعة','newGroup')+'</div>'+
     '<p>عدّل الاسم والمسمى المقترح داخل الجدول. اربط الأسماء من تبويب «ربط الموظفين».</p>'+
     '<div class="cal-scroll"><table><thead><tr><th>اسم المجموعة</th><th>اقتراح حسب المسمى</th><th>الموظفون</th><th>الإجراء</th></tr></thead><tbody>'+
     groups.map((g,i)=>{
       const reason=lockReason(g);
       const jobs=g.job&&!titles.includes(g.job)?[...titleOptions,[g.job,g.job]]:titleOptions;
       return '<tr><td>'+field('<span class="sr">اسم المجموعة</span>','groupName'+i,g.name)+'</td><td>'+
         select('<span class="sr">المسمى الوظيفي</span>','groupJob'+i,jobs,g.job)+'</td><td>'+g.staff.length+'</td><td>'+
         (reason?'<button type="button" disabled>حذف المجموعة</button><small>'+reason+'</small>':btn('حذف المجموعة','deleteGroup',i))+'</td></tr>';
     }).join('')+'</tbody></table></div>'+(groups.length?'':'<p>أضف أول مجموعة للبدء.</p>');
 }
 function memberTable(){
   if(!groups.length)return '<p>أضف مجموعة أولاً.</p>'+btn('تعريف المجموعات','tab','groups');
   const choices=[['','بدون مجموعة'],...groups.map(g=>[g.id,g.name])];
   return '<p>اختر مجموعة لكل موظف. نقل الموظف يزيل ارتباطه السابق عند حفظ التغييرات.</p>'+
     '<input type="search" id="calSearch" aria-label="بحث الموظفين" placeholder="ابحث بالاسم أو الرقم أو المسمى">'+
     btn('تطبيق الاقتراحات على غير المرتبطين','match')+
     '<div class="cal-scroll cal-members"><table><thead><tr><th>الرقم</th><th>الموظف</th><th>المسمى الوظيفي</th><th>المجموعة</th></tr></thead><tbody>'+
     staff.map((u,i)=>{
       const current=linked(u.eid);
       const options=current.length>1?[['!','الاحتفاظ · '+current.map(x=>x.name).join('، ')],...choices]:choices;
       const value=current.length>1?'!':current[0]?.id||'';
       const suggested=groups.filter(g=>g.job&&g.job===u.job);
       return '<tr data-person="'+esc([u.eid,u.name,u.job].join(' '))+'"><td>'+esc(u.eid)+'</td><td>'+esc(u.name)+'</td><td>'+esc(u.job||'—')+'</td><td>'+
         select('<span class="sr">مجموعة '+esc(u.name)+'</span>','assigned'+i,options,value)+
         (!value&&suggested.length===1?'<small>اقتراح · '+esc(suggested[0].name)+'</small>':'')+'</td></tr>';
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
   if(tab==='templates')return html+'<p>اليوم بلا فترات هو راحة أسبوعية. نهاية قبل البداية تعني دواماً ليلياً.</p>'+
     row.week.map((shifts,i)=>'<div class="cal-week"><b>'+days[i]+'</b>'+btn('+ فترة','shift',i)+
       (shifts.length?'':' راحة')+shifts.map(([a,b],j)=>'<div>'+field('من','a'+i+'-'+j,a,'time')+field('إلى','b'+i+'-'+j,b,'time')+btn('إزالة','drop',i+':'+j)+'</div>').join('')+'</div>').join('');
   const choices=list=>[['','اختر'],...list.map(x=>[x.id,x.name])];
   return html+select('النوع','kind',Object.entries(kinds),row.kind)+
     select('المجموعة','group',choices(rules.groups),row.group)+
     select('النموذج · يُتجاهل للعطلة الرسمية','template',choices(rules.templates),row.template)+
     field('من','from',row.from,'date')+field('إلى','to',row.to,'date')+
     field('الأولوية','priority',row.priority,'number')+
     '<p>الأولوية الأعلى تحل محل اليوم كاملاً، بما فيه أيام الراحة. استخدم أولوية أعلى للعطل والجداول الموسمية. للاستثناء الفردي أنشئ مجموعة من موظف واحد.</p>';
 }
 function preview(){
   let html=field('الشهر','month',month,'month')+select('الموظف','employee',employees,eid)+btn('فحص التغطية','check');
   if(!result)return html;
   const gaps=result.rows.filter(x=>x.gaps.length);
   return html+'<h3>'+esc(person(eid))+' · '+esc(month)+'</h3><div class="cal-grid">'+days.map(d=>'<b>'+d+'</b>').join('')+
     Object.entries(result.detail).map(([date,d],i)=>'<div class="cal-'+d.type+'" '+(!i?'style="grid-column-start:'+(new Date(date+'T12:00:00').getDay()+1)+'"':'')+'><b>'+date.slice(-2)+'</b> '+types[d.type]+'<br>'+esc(d.name)+d.shifts.map(s=>'<bdi dir="ltr">'+esc(s.slice(0,2).join('–'))+'</bdi>').join('')+'</div>').join('')+
     '</div><h3>موظفون بلا تغطية · '+gaps.length+' من '+result.rows.length+'</h3>'+
     '<p>يشمل الفحص كل الموظفين المرتبطين. يعرض الجدول المسودة قبل الإجازات والتكليفات الميدانية. لا يغيّر الأيام السابقة.</p>'+
     gaps.map(x=>'<div class="cal-gap">'+btn(esc(person(x.id)),'view',x.id)+' '+x.work+' أيام عمل · أيام بلا جدول <bdi>'+x.gaps.map(d=>d.slice(-2)).join(', ')+'</bdi></div>').join('');
 }
 function render(){
   let html='<div class="cal-editor">'+Object.entries(names).map(([key,label])=>button(label,'cal','tab|'+key,key===tab?'selected':'')).join('');
   if(tab==='groups')return html+groupTable()+'</div>';
   if(tab==='members')return html+memberTable()+'</div>';
   if(tab==='preview')return html+preview()+'</div>';
   const list=rules[tab];
   html+='<hr>'+btn('+ إضافة','add');
   if(list.length){
     html+=select('اختيار السجل','index',list.map((x,i)=>[i,tab==='service'?person(x.eid)+' '+x.from:x.name||'سجل '+(i+1)]),index)+editor(list[index])+btn('حذف السجل','remove');
   }
   return html+'</div>';
 }
 function collect(form){
   const data=new FormData(form),get=k=>data.get('cal-'+k);
   if(tab==='preview'){month=get('month');eid=get('employee');return;}
   if(tab==='groups'){
     groups.forEach((g,i)=>{
       g.name=get('groupName'+i).trim();
       g.job=get('groupJob'+i);
     });
     return;
   }
   if(tab==='members'){
     staff.forEach((u,i)=>{const value=get('assigned'+i);if(value!==null)assign(u.eid,value);});
     return;
   }
   const row=rules[tab][index];if(!row)return;
   for(const k of ['name','job','eid','from','to','template','kind','group'])if(get(k)!==null)row[k]=get(k);
   if(tab==='rules')row.priority=Number(get('priority'));
   if(tab==='templates')row.week.forEach((shifts,i)=>shifts.forEach((s,j)=>{
     s[0]=get('a'+i+'-'+j);s[1]=get('b'+i+'-'+j);
   }));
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
    case 'index':index=Number(value);break;
    case 'add':index=list.push(create())-1;break;
    case 'remove':
     if(row.id&&rules.rules.some(r=>r.group===row.id||r.template===row.id))throw Error('السجل مرتبط بتكليف. عدّل التكليف أولاً.');
     if(confirm('حذف السجل من المسودة؟')){list.splice(index,1);index=0;}break;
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
    case 'match':
     for(const u of staff){
       const matches=groups.filter(g=>g.job&&g.job===u.job);
       if(matches.length===1&&!linked(u.eid).length)assign(u.eid,matches[0].id);
     }
     break;
    case 'appointment':{
     const date=staff.find(x=>x.eid===row.eid)?.appointed;
     if(!date)throw Error('اختر موظفاً له تاريخ تعيين مسجّل');
     row.from=date;break;
    }
    case 'shift':row.week[value].push(['','','school']);break;
    case 'drop':{const [i,j]=value.split(':');row.week[i].splice(j,1);break;}
    case 'view':eid=value;result=await check();break;
    case 'check':result=await check();break;
   }
 }
 return {render,collect,act,check};
};

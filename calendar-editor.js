// HR editor. Only the PHP resolver decides which shifts actually apply.
window.OlamaCalendar = function({esc,button,selectField,api,settings,today,staff,model}){
 const names={groups:'المجموعات',templates:'نماذج الدوام',rules:'التكليفات والعطل',service:'فترات الخدمة',preview:'تقويم الشهر والتغطية'};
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
 function editor(row){
   if(tab==='service')return select('الموظف','eid',[['','اختر الموظف'],...employees],row.eid)+
     btn('استخدام تاريخ التعيين من بيانات الموظف','appointment')+
     field('بدء الخدمة','from',row.from,'date')+field('آخر يوم خدمة · اختياري','to',row.to,'date')+
     '<p>بدون فترات مسجلة يبقى الدوام حسب الجدول. أضف فترة مستقلة لكل إعادة تعيين.</p>';
   let html=field('الاسم','name',row.name);
   if(tab==='groups'){
     const suggested=staff.filter(x=>row.job&&x.job===row.job&&!row.staff.includes(x.eid));
     const note=suggested.length?'<p class="cal-gap">أعضاء مقترحون · '+suggested.map(x=>esc(person(x.eid))).join('، ')+'</p>':'';
     return html+note+select('اقتراح الأعضاء حسب المسمى','job',[['','اختر المسمى'],...titles.map(t=>[t,t])],row.job)+
       btn('إضافة المطابقين','match')+btn('تحديد الجميع','all')+btn('مسح التحديد','clear')+
       '<p>راجع الأسماء قبل النشر. تثبت العضوية عند النشر حتى المراجعة التالية.</p>'+
       '<input type="search" aria-label="بحث في المجموعة" placeholder="اسم الموظف أو رقمه" id="calSearch"><div class="cal-members">'+
       employees.map(([id,name])=>'<label><input type="checkbox" name="cal-member" value="'+esc(id)+'" '+(row.staff.includes(id)?'checked':'')+'>'+esc(name)+'</label>').join('')+'</div>';
   }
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
   const matches=rules.groups.filter(g=>g.job&&staff.some(x=>x.job===g.job&&!g.staff.includes(x.eid)));
   if(matches.length)html+='<p>مجموعات لها أعضاء مقترحون حسب المسمى · '+matches.map(x=>esc(x.name)).join('، ')+'</p>';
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
   const row=rules[tab][index];if(!row)return;
   for(const k of ['name','job','eid','from','to','template','kind','group'])if(get(k)!==null)row[k]=get(k);
   if(tab==='rules')row.priority=Number(get('priority'));
   if(tab==='groups')row.staff=data.getAll('cal-member');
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
    case 'match':
     if(!row.job)throw Error('اختر المسمى الوظيفي');
     row.staff=[...new Set([...row.staff,...staff.filter(x=>x.job===row.job).map(x=>x.eid)])];break;
    case 'all':row.staff=staff.map(x=>x.eid);break;
    case 'clear':row.staff=[];break;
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

// Leave and departure policy editor. The server resolves and validates every rule.
window.OlamaLeave=function({esc,button,selectField,api,settings,today,staff,model}){
 const names={general:'السنة والحدود العامة',types:'أنواع الإجازات',permits:'أنواع المغادرات',policies:'سياسات المجموعات',people:'استثناءات الموظفين',preview:'معاينة الأرصدة'};
 const kinds=[['paid','مدفوعة'],['unpaid','مخصومة من الأجر'],['duty','مهمة رسمية']];
 const modes=[['temp','خروج ثم عودة'],['late','تأخر عن بداية الدوام'],['early','انصراف قبل نهاية الدوام']];
 const overs=[['block','يُرفض الطلب'],['unpaid','تُخصم من الأجر']];
 const limitNames={minutes:'أقصى مدة للمغادرة بالدقائق',daily:'الحد اليومي للعدد (0 بلا حد)',count:'الحد الشهري للعدد',total:'مجموع الدقائق في الشهر',lead:'مهلة التقديم بالدقائق',retro:'الأثر الرجعي بالأيام'};
 const limitMax={minutes:1440,daily:9,count:366,total:44640,lead:44640,retro:366};
 const seed=[['سنوية','paid',{annual:true,half:true}],['مرضية','paid',{evidence:true}],['طارئة','paid',{}],['دون راتب','unpaid',{}],['أمومة','paid',{calendar:true}],['وفاة','paid',{}],['مهمة رسمية','duty',{}]];
 const type=(id,classification='paid',more={})=>({id,name:id==='annual'?'إجازة سنوية':id,classification,annual:id==='annual',half:false,calendar:false,evidence:false,recommend:false,limit:0,retro:30,...more});
 const permissions=()=>model.permissions||(model.permissions={});
 const balances=model.balances;
 model.leaveRules={...model.leaveRules};
 if(!model.leave){
   // Existing balance categories keep their identifiers, so earlier requests stay linked.
   const used=[...new Set(Object.values(balances).flatMap(x=>Object.keys(x)))];
   const kind=k=>Object.values(model.leaveRules).map(r=>r[k]?.classification).find(Boolean)||'paid';
   model.leave={year:settings.leaveYear?.academic?'academic':'calendar',
     types:[...used.map(k=>seed.find(s=>s[0]===k)?type(...seed.find(s=>s[0]===k)):type(k,kind(k))),...seed.filter(s=>!used.includes(s[0])&&!(s[0]==='سنوية'&&used.includes('annual'))).map(s=>type(...s))],
     permits:JSON.parse(JSON.stringify(settings.permitDefaults||[])),policies:[],limits:{}};
 }
 const leave=model.leave;
 // PHP encodes an empty map as a list.
 if(Array.isArray(leave.limits))leave.limits={};
 let tab='policies',index=0,eid=staff[0]?.eid||'',result=null,search='';
 const uid=()=>'l'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
 const btn=(label,action,value='')=>button(label,'leave',action+'|'+value);
 const field=(label,key,value,kind='text',more='')=>'<label>'+label+'<input type="'+kind+'" name="lv-'+key+'" value="'+esc(value??'')+'" '+more+'></label>';
 const num=(label,key,value,max=366,step=1)=>field(label,key,value,'number','min="0" max="'+max+'" step="'+step+'"');
 const select=(label,key,options,value)=>selectField(label,'lv-'+key,options,value);
 const tick=(label,key,on,more='')=>'<label class="lv-tick"><input type="checkbox" name="lv-'+key+'" '+(on?'checked':'')+' '+more+'>'+label+'</label>';
 const hidden=t=>'<span class="sr">'+t+'</span>';
 const groups=()=>model.calendarRules?.groups||[];
 const person=id=>staff.find(u=>u.eid===id)?.name||id;
 function policyOf(id){
   const own=leave.policies.find(p=>p.staff.includes(id));
   if(own)return own;
   const mine=groups().filter(g=>g.staff.includes(id)).map(g=>g.id);
   return leave.policies.find(p=>p.groups.some(g=>mine.includes(g)));
 }
 function effect(t,x){
   if(t.classification==='duty')return 'دون خصم ودون رصيد';
   if(t.classification==='unpaid')return 'مخصومة من الأجر'+(x.open?'':' · حتى '+x.days+' يوم');
   if(x.open)return 'مدفوعة بلا سقف';
   if(x.over==='unpaid')return x.days?'مدفوعة حتى '+x.days+' يوم ثم مخصومة':'مخصومة من أول يوم';
   return 'مدفوعة حتى '+x.days+' يوم ثم تُرفض';
 }
 function newPolicy(basis){
   const fixed=basis==='fixed';
   const entitlements=[];
   for(const t of leave.types){
     if(t.annual)entitlements.push({type:t.id,days:fixed?0:14,grant:'full',open:false,over:fixed?'unpaid':'block'});
     else if(t.id==='مرضية')entitlements.push({type:t.id,days:14,grant:'full',open:false,over:'unpaid'});
     else if(t.classification!=='paid')entitlements.push({type:t.id,days:0,grant:'full',open:true,over:'block'});
   }
   const annual=leave.types.find(t=>t.annual);
   let name=fixed?'معلمون وسائقون · عطل مرصودة':'إداريون · رصيد مرن',n=2;
   const base=name;
   while(leave.policies.some(p=>p.name===name))name=base+' '+n++;
   return {id:uid(),name,basis,fixed:fixed?14:0,groups:[],staff:[],entitlements,limits:{daily:3},
     senior:{years:5,days:21},convert:{minutes:120,count:2,type:annual?.id||'',units:'full'}};
 }
 function limitFields(prefix,values,inherited){
   return '<div class="pair">'+Object.entries(limitNames).map(([k,label])=>
     field(label,prefix+k,values?.[k],'number','min="0" max="'+limitMax[k]+'" placeholder="'+(inherited?.[k]??(k==='daily'?1:'دون حد'))+'"')).join('')+'</div>';
 }
 function general(){
   const y=settings.leaveYear;
   return select('سنة احتساب الأرصدة','year',[['academic','السنة الأكاديمية من النظام'],['calendar','السنة الميلادية']],leave.year)+
     (y?.academic?'<p>السنة الأكاديمية الحالية <bdi>'+esc(y.label)+'</bdi> · من <bdi>'+esc(y.from)+'</bdi> إلى <bdi>'+esc(y.to)+'</bdi>. تُقرأ من Olama School وتمتد حتى اليوم السابق لبداية السنة التالية.</p>'
       :'<p role="alert">لم يُعثر على سنة أكاديمية في Olama School. أضف السنة هناك أو استخدم السنة الميلادية.</p>')+
     '<h3>الحدود العامة للمغادرات</h3><p>تُطبّق على من لا تحدد سياسته أو استثناؤه حداً آخر. اترك الحقل فارغاً دون حد. العدد اليومي الافتراضي مغادرة واحدة.</p>'+limitFields('g-',permissions());
 }
 function typesTable(){
   return '<p>التصنيف يحدد الأثر الأساسي. الرصيد والسقف يُحددان في سياسة المجموعة أو استثناء الموظف.</p>'+btn('+ إضافة نوع إجازة','addType')+
   '<div class="cal-scroll cal-def lv-table"><table><thead><tr><th>النوع</th><th>التصنيف</th><th>الخيارات</th><th>أقصى أيام متصلة</th><th>أثر رجعي بالأيام</th><th></th></tr></thead><tbody>'+
   leave.types.map((t,i)=>'<tr><td>'+field(hidden('الاسم'),'tname'+i,t.name)+'</td><td>'+select(hidden('التصنيف'),'tclass'+i,kinds,t.classification)+'</td><td class="lv-options">'+
     tick('هي الإجازة السنوية','tannual'+i,t.annual)+tick('نصف يوم','thalf'+i,t.half)+tick('تحتسب أيام العطل','tcalendar'+i,t.calendar)+tick('وثيقة إلزامية','tevidence'+i,t.evidence)+tick('توصية قبل الاعتماد','trecommend'+i,t.recommend)+
     '</td><td>'+num(hidden('أقصى أيام متصلة'),'tlimit'+i,t.limit)+'</td><td>'+num(hidden('أثر رجعي'),'tretro'+i,t.retro,36600)+'</td><td>'+btn('حذف','dropType',i)+'</td></tr>').join('')+
   '</tbody></table></div><p>صفر في «أقصى أيام متصلة» يعني بلا حد.</p>';
 }
 function permitsTable(){
   return '<p>«ضمن الحدود» يحتسبها من عدد ودقائق المغادرات. «تتحول إلى إجازة» يخضعها لقاعدة التحويل في سياسة الموظف.</p>'+btn('+ إضافة نوع مغادرة','addPermit')+
   '<div class="cal-scroll cal-def lv-table"><table><thead><tr><th>النوع</th><th>طريقة التسجيل</th><th>الأجر</th><th>الخيارات</th><th></th></tr></thead><tbody>'+
   leave.permits.map((t,i)=>'<tr><td>'+field(hidden('الاسم'),'pname'+i,t.name)+'</td><td>'+select(hidden('طريقة التسجيل'),'pmode'+i,modes,t.mode)+'</td><td>'+
     select(hidden('الأجر'),'ppay'+i,[['paid','مدفوعة'],['unpaid','تُخصم دقائقها']],t.pay)+'</td><td class="lv-options">'+tick('ضمن الحدود','plimited'+i,t.limited)+tick('تتحول إلى إجازة','pconverts'+i,t.converts)+'</td><td>'+btn('حذف','dropPermit',i)+'</td></tr>').join('')+
   '</tbody></table></div>';
 }
 function departureIssue(p){
   const daily=p.limits?.daily??permissions().daily??1, count=p.convert?.count||0;
   if(p.convert?.type && daily && count>=daily)
     return 'سياسة «'+p.name+'» تسمح بـ '+daily+' مغادرة يومياً'+(p.limits?.daily==null?' حسب الحد العام':'')+'، والتحويل بعد '+count+' يبدأ عند المغادرة رقم '+(count+1)+'. ارفع الحد اليومي إلى '+(count+1)+' أو خفّض عدد المغادرات قبل التحويل إلى '+(daily-1)+(daily===1?' (تعطيل شرط العدد)':'')+'.';
   return '';
 }
 function updateSummary(form){
   const box=form.querySelector('#lv-summary');
   if(!box)return;
   const get=k=>form.elements['lv-'+k].value;
   const daily=get('l-daily')===''?permissions().daily??1:Number(get('l-daily'));
   const count=Number(get('ccount')),minutes=Number(get('cminutes')),type=get('ctype');
   const error=departureIssue({name:get('name'),limits:{daily:get('l-daily')===''?null:daily},convert:{count,type}});
   const warning=form.querySelector('#lv-error');
   warning.textContent=error;
   warning.hidden=!error;
   for(const k of ['l-daily','ccount']){
     const field=form.elements['lv-'+k];
     field.setAttribute('aria-invalid',String(!!error));
     field.setAttribute('aria-describedby','lv-error');
   }
   for(const k of ['ccount','cminutes','cunits'])form.elements['lv-'+k].closest('label').hidden=!type;
   const lines=[daily?'الحد اليومي '+daily+' · المغادرة رقم '+(daily+1)+' تتجاوز الحد.':'لا يوجد حد يومي للعدد.'];
   if(!type||(!count&&!minutes))lines.push('لا تحويل إلى إجازة.');
   else if(!error){
     const unit={full:'يوم كامل',half:'نصف يوم',auto:'نصف يوم أو يوم كامل حسب المدة'}[get('cunits')];
     const conditions=[];
     if(count)conditions.push('بدءاً من المغادرة رقم '+(count+1));
     if(minutes)conditions.push('عند تجاوز مجموع اليوم '+minutes+' دقيقة');
     lines.push(conditions.join(' أو ')+'، تُحتسب '+form.elements['lv-ctype'].selectedOptions[0].textContent+' بمقدار '+unit+'.');
   }
   box.textContent=lines.join(' ');
 }
 function policyForm(){
   let html='<p>'+btn('+ سياسة رصيد مرن (إداري)','addPolicy','flex')+btn('+ سياسة عطل مرصودة (معلم أو سائق)','addPolicy','fixed')+'</p>';
   if(!leave.policies.length)return html+'<p>أضف سياسة لكل فئة ثم اربطها بمجموعاتها. الموظف دون سياسة أو استثناء لا يستطيع طلب إجازة.</p>';
   const p=leave.policies[index],fixed=p.basis==='fixed';
   html+=select('السياسة','index',leave.policies.map((x,i)=>[i,x.name]),index)+'<div class="pair">'+field('اسم السياسة','name',p.name)+
     select('طريقة منح الإجازة السنوية','basis',[['flex','رصيد يختار الموظف أوقاته خلال السنة'],['fixed','عطل مرصودة مسبقاً في التقويم']],p.basis)+
     (fixed?num('أيام العطل المرصودة المستحقة','fixed',p.fixed):'')+num('استحقاق أعلى بعد سنوات خدمة · 0 دون','syears',p.senior?.years??0,50)+num('الاستحقاق بعدها بالأيام','sdays',p.senior?.days??0)+'</div>'+
     (fixed?'<p class="lv-note">استحقاق هذه الفئة هو العطل الموسمية المحددة لها في «تقويم الموظفين ← عطل الموظفين». لذلك رصيد الإجازة السنوية صفر، وتُخصم الإجازة أثناء الدوام. تبقى الأنواع الأخرى حسب الجدول.</p>':'')+
     '<h3>المجموعات</h3><div class="days">'+(groups().map((g,i)=>{
       const other=leave.policies.find(x=>x!==p&&x.groups.includes(g.id));
       return tick(esc(g.name)+' <small>'+g.staff.length+(other?' · '+esc(other.name):'')+'</small>','group'+i,p.groups.includes(g.id),other?'disabled':'');
     }).join('')||'<p>أضف المجموعات أولاً من «تقويم الموظفين».</p>')+'</div>'+
     '<details><summary>ربط موظفين مباشرة · '+p.staff.length+'</summary><p>الربط المباشر يتقدم على سياسة المجموعة.</p><div class="people">'+staff.map((u,i)=>{
       const other=leave.policies.find(x=>x!==p&&x.staff.includes(u.eid));
       return tick(esc(u.name)+' <small>'+esc(u.eid)+(other?' · '+esc(other.name):'')+'</small>','staff'+i,p.staff.includes(u.eid),other?'disabled':'');
     }).join('')+'</div></details>'+
     '<h3>الأرصدة والأثر المالي</h3><div class="cal-scroll cal-def lv-table"><table><thead><tr><th>متاحة</th><th>الأيام</th><th>المنح</th><th>عند تجاوز الرصيد</th><th>الأثر</th></tr></thead><tbody>'+
     leave.types.map((t,i)=>{
       const x=p.entitlements.find(e=>e.type===t.id),v=x||{days:0,grant:'full',open:false,over:'block'};
       const zero=fixed&&t.annual,off=x?'':'disabled',plain=t.classification==='duty'||v.open;
       return '<tr><td>'+tick(esc(t.name),'on'+i,!!x)+'</td><td>'+field(hidden('أيام '+esc(t.name)),'days'+i,zero?0:v.days,'number','min="0" max="366" '+(zero||plain?'disabled':off))+
         tick('مفتوح','open'+i,v.open,zero?'disabled':off)+'</td><td>'+select(hidden('المنح'),'grant'+i,[['full','كامل من بداية السنة'],['monthly','يتراكم شهرياً']],v.grant).replace('<select','<select '+(zero||plain?'disabled':off))+'</td><td>'+
         select(hidden('عند التجاوز'),'over'+i,overs,v.over).replace('<select','<select '+(plain?'disabled':off))+'</td><td class="lv-effect">'+(x?esc(effect(t,zero?{...v,days:0,open:false}:v)+(t.annual&&!fixed&&p.senior?.years&&!v.open?' · '+p.senior.days+' بعد '+p.senior.years+' سنوات خدمة':'')):'غير متاحة')+'</td></tr>';
     }).join('')+'</tbody></table></div>'+
     '<h3>حدود المغادرات</h3><p>اترك الحقل فارغاً لاستخدام الحد العام.</p>'+limitFields('l-',p.limits,permissions())+
     '<h3>تحويل المغادرة إلى إجازة</h3><p>المدة المعتمدة تتحول مباشرة. إذا تأخر الموظف عن العودة وتجاوز الحد، يقترح النظام التحويل ويؤكده المسؤول من «المتابعة ← الغياب والتجاوز». اليوم المحوّل يُحتسب وحدة إجازة ولا تُحتسب دقائقه عجزاً.</p><div class="pair">'+
     select('تتحول إلى','ctype',[['','دون تحويل'],...p.entitlements.map(x=>[x.type,leave.types.find(t=>t.id===x.type)?.name||x.type])],p.convert?.type||'')+
     num('تحويل عند تجاوز مجموع دقائق اليوم (0 لتعطيل الشرط)','cminutes',p.convert?.minutes??'',1440)+num('عدد المغادرات قبل التحويل في اليوم (0 لتعطيل الشرط)','ccount',p.convert?.count??'',8)+
     select('المقدار','cunits',[['full','يوم كامل دائماً'],['auto','نصف يوم، ويوم كامل إذا تجاوزت نصف الدوام'],['half','نصف يوم دائماً']],p.convert?.units||'full')+'</div><aside class="lv-note"><strong>ملخص سياسة المغادرات</strong><p id="lv-summary" aria-live="polite"></p><p id="lv-error" role="alert" hidden></p><small>ينطبق الملخص على المغادرات الخاضعة للحدود والتحويل، قبل استثناءات الموظفين والحدود الشهرية.</small></aside>'+btn('حذف السياسة','dropPolicy');
   return html;
 }
 const exceptions=()=>staff.filter(u=>Object.keys(balances[u.eid]||{}).length||Object.keys(leave.limits[u.eid]||{}).length);
 function peopleForm(){
   const items=Object.entries(balances[eid]||{}),policy=policyOf(eid),listed=exceptions();
   const label=k=>leave.types.find(t=>t.id===k)?.name||k;
   return '<p>الاستثناء يتقدم على سياسة المجموعة لنوع الإجازة نفسه فقط.'+(listed.length?' موظفون لهم استثناءات · '+listed.length+': '+listed.slice(0,12).map(u=>btn(esc(u.name),'person',u.eid)).join(''):'')+'</p>'+
   select('الموظف','employee',staff.map(u=>[u.eid,u.name+' · '+u.eid]),eid)+'<p>السياسة · '+esc(policy?.name||'لا توجد سياسة لهذا الموظف')+'</p>'+
   items.map(([k,n],i)=>{
     const r=model.leaveRules[eid]?.[k]||{};
     const flag=(text,key)=>tick(text,'x'+key+i,r[key]);
     const date=(text,key)=>field(text,'x'+key+i,r[key]||'','date');
     return '<details '+(items.length<3?'open':'')+'><summary>'+esc(label(k))+' · '+(r.open?'مفتوح':n+' يوم')+'</summary><div class="pair">'+
      num('الرصيد السنوي','xdays'+i,n)+select('عند تجاوز الرصيد','xover'+i,overs,r.over||'block')+
      select('التصنيف','xclassification'+i,kinds,r.classification||'paid')+num('المكتسب شهرياً إضافة للرصيد','xmonthly'+i,r.monthly??0,31,.5)+
      num('سنة الترحيل','xcarryYear'+i,r.carryYear??Number((settings.leaveYear?.from||today).slice(0,4)),2200)+num('المرحّل لهذه السنة','xcarry'+i,r.carry??0,366,.5)+num('آخر شهر لاستخدام المرحّل','xexpires'+i,r.expires??12,12)+
      date('بداية الأهلية','eligible')+date('نهاية الأهلية','until')+num('أقصى أيام متصلة · 0 بلا حد','xlimit'+i,r.limit??0)+num('أيام الأثر الرجعي','xretro'+i,r.retro??30,36600)+
      num('تنبيه التأخير بالساعات','xsla'+i,r.sla??48,8760)+select('مفوّض مؤقت بصلاحية المراجعة','xdelegate'+i,[[0,'دون تفويض'],...staff.filter(u=>u.eid!==eid).map(u=>[u.uid,u.name])],r.delegate||0)+date('التفويض حتى تاريخ','delegateEnd')+
      num('حفظ الوثيقة بالأيام','xretain'+i,r.retain??90,3650)+'</div><div class="days">'+flag('رصيد مفتوح','open')+flag('السماح بنصف يوم','half')+flag('احتساب أيام العطل','calendar')+flag('توصية قبل الاعتماد','recommend')+flag('وثيقة إلزامية','evidence')+'</div>'+btn('حذف الاستثناء','dropException',i)+'</details>';
   }).join('')+
   '<div class="cal-new">'+select('نوع الإجازة','newException',leave.types.filter(t=>!(t.id in (balances[eid]||{}))).map(t=>[t.id,t.name]),'')+btn('+ إضافة استثناء','addException')+'</div>'+
   '<h3>حدود مغادرات خاصة بالموظف</h3><p>اترك الحقل فارغاً لتطبيق حد السياسة.</p>'+limitFields('e-',leave.limits[eid],{...permissions(),...policy?.limits});
 }
 function preview(){
   let html='<p>تعرض أرصدة المسودة الحالية قبل النشر.</p>'+btn('احتساب الأرصدة','check');
   if(!result)return html;
   const none=result.rows.filter(u=>!Object.keys(u.balance).length);
   const fixed=u=>{
     if(!u.fixed)return u.basis==='flex'?'رصيد مرن':'—';
     const gap=u.fixed.target-u.fixed.planned;
     return u.fixed.planned+' من '+u.fixed.target+(gap>0?' · ينقص '+gap:gap<0?' · يزيد '+(-gap):' · مكتمل')+(u.fixed.gaps?'<small>'+u.fixed.gaps+' يوم عطلة بلا نموذج دوام لم يُحتسب</small>':'');
   };
   return html+'<p>سنة الأرصدة <bdi>'+esc(result.period.label)+'</bdi> · من <bdi>'+esc(result.period.from)+'</bdi> إلى <bdi>'+esc(result.period.to)+'</bdi></p>'+
     (none.length?'<p role="alert" class="lv-note warn">موظفون بلا سياسة أو رصيد · '+none.length+' · '+none.slice(0,15).map(u=>esc(u.name)).join('، ')+(none.length>15?' …':'')+'</p>':'')+
     (result.rows.some(u=>u.service==='')?'<p class="lv-note warn">بلا تاريخ تعيين أو فترة خدمة، فلا يُطبّق الاستحقاق الأعلى · '+result.rows.filter(u=>u.service==='').map(u=>esc(u.name)).join('، ')+'</p>':'')+
     '<div class="cal-scroll lv-table"><table><thead><tr><th>الموظف</th><th>السياسة</th><th>العطل المرصودة</th><th>المتاح</th></tr></thead><tbody>'+
     result.rows.map(u=>'<tr><td>'+esc(u.name)+'<small>'+esc(u.eid)+'</small></td><td>'+esc(u.policy||'—')+'</td><td>'+fixed(u)+'</td><td>'+
       Object.entries(u.balance).filter(([,b])=>b.classification!=='duty').map(([k,b])=>'<span class="lv-chip'+(balances[u.eid]&&k in balances[u.eid]?' own':'')+'">'+esc(b.name)+' '+(b.open?'مفتوح':b.available)+'</span>').join('')+'</td></tr>').join('')+
     '</tbody></table></div><p><span class="lv-chip own">استثناء خاص بالموظف</span></p>';
 }
 function render(){
   const body={general,types:typesTable,permits:permitsTable,policies:policyForm,people:peopleForm,preview}[tab]();
   return '<div class="cal-editor lv-editor">'+Object.entries(names).map(([k,label])=>button(label,'leave','tab|'+k,k===tab?'selected':'')).join('')+'<hr>'+body+'</div>';
 }
 function collect(form){
   const data=new FormData(form),get=k=>data.get('lv-'+k),on=k=>data.has('lv-'+k),n=k=>Number(get(k)||0);
   const limits=prefix=>Object.fromEntries(Object.keys(limitNames).filter(k=>get(prefix+k)).map(k=>[k,Number(get(prefix+k))]));
   if(tab==='general'){leave.year=get('year');model.permissions=limits('g-');}
   if(tab==='types')leave.types.forEach((t,i)=>Object.assign(t,{name:get('tname'+i).trim(),classification:get('tclass'+i),limit:n('tlimit'+i),retro:n('tretro'+i)},
     Object.fromEntries(['annual','half','calendar','evidence','recommend'].map(k=>[k,on('t'+k+i)]))));
   if(tab==='permits')leave.permits.forEach((t,i)=>Object.assign(t,{name:get('pname'+i).trim(),mode:get('pmode'+i),pay:get('ppay'+i),limited:on('plimited'+i),converts:on('pconverts'+i)}));
   if(tab==='policies'&&leave.policies[index]){
     const p=leave.policies[index];
     p.name=get('name').trim();p.basis=get('basis');
     if(get('fixed')!==null)p.fixed=n('fixed');else if(p.basis==='fixed'&&!p.fixed)p.fixed=14;
     p.senior=n('syears')?{years:n('syears'),days:n('sdays')}:{};
     p.groups=groups().filter((g,i)=>on('group'+i)).map(g=>g.id);
     p.staff=staff.filter((u,i)=>on('staff'+i)).map(u=>u.eid);
     p.entitlements=leave.types.flatMap((t,i)=>{
       if(!on('on'+i))return [];
       const old=p.entitlements.find(x=>x.type===t.id)||{type:t.id,days:0,grant:'full',open:t.classification!=='paid',over:'block'};
       const x={...old};
       if(get('days'+i)!==null)x.days=n('days'+i);
       if(get('grant'+i)!==null)x.grant=get('grant'+i);
       if(get('over'+i)!==null)x.over=get('over'+i);
       if(form.elements['lv-open'+i]&&!form.elements['lv-open'+i].disabled)x.open=on('open'+i);
       if(p.basis==='fixed'&&t.annual)Object.assign(x,{days:0,open:false});
       return [x];
     });
     p.limits=limits('l-');
     p.convert=get('ctype')?{minutes:n('cminutes'),count:n('ccount'),type:get('ctype'),units:get('cunits')}:{};
     if(p.convert.type&&!p.entitlements.some(x=>x.type===p.convert.type))p.convert={};
   }
   if(tab==='people'&&eid){
     const list=Object.keys(balances[eid]||{});
     if(list.length){
       const rules=model.leaveRules[eid]={...model.leaveRules[eid]};
       list.forEach((k,i)=>{
         const r={over:get('xover'+i),classification:get('xclassification'+i)};
         for(const key of ['monthly','carryYear','carry','expires','limit','retro','sla','retain','delegate'])r[key]=n('x'+key+i);
         for(const key of ['eligible','until','delegateEnd'])r[key]=get('x'+key+i);
         for(const key of ['open','half','calendar','recommend','evidence'])r[key]=on('x'+key+i);
         balances[eid][k]=n('xdays'+i);rules[k]={...rules[k],...r};
       });
     }
     const own=limits('e-');
     if(Object.keys(own).length)leave.limits[eid]=own;else delete leave.limits[eid];
   }
 }
 async function act(action,value){
   const p=leave.policies[index];
   if(action!=='check')result=null;
   switch(action){
    case 'tab':tab=value;break;
    case 'index':index=Number(value);break;
    case 'person':eid=value;break;
    case 'addType':leave.types.push(type(uid(),'paid',{name:'نوع جديد '+(leave.types.length+1)}));break;
    case 'addPermit':leave.permits.push({id:uid(),name:'مغادرة جديدة '+(leave.permits.length+1),mode:'temp',pay:'paid',limited:true,converts:true});break;
    case 'dropType':{
     const t=leave.types[value];
     const by=leave.policies.find(x=>x.entitlements.some(e=>e.type===t.id));
     if(by)throw Error('النوع مستخدم في سياسة «'+by.name+'»');
     if(Object.values(balances).some(x=>t.id in x))throw Error('النوع مستخدم في استثناءات الموظفين');
     if(confirm('حذف «'+t.name+'» من المسودة؟'))leave.types.splice(value,1);break;
    }
    case 'dropPermit':
     if(leave.permits.length<2)throw Error('أبقِ نوع مغادرة واحداً على الأقل');
     if(confirm('حذف «'+leave.permits[value].name+'» من المسودة؟'))leave.permits.splice(value,1);break;
    case 'addPolicy':index=leave.policies.push(newPolicy(value))-1;break;
    case 'dropPolicy':if(confirm('حذف سياسة «'+p.name+'» من المسودة؟')){leave.policies.splice(index,1);index=0;}break;
    case 'addException':{
     const k=document.querySelector('#oaeditor [name=lv-newException]')?.value,t=leave.types.find(x=>x.id===k);
     if(!t)throw Error('اختر نوع الإجازة');
     const base=policyOf(eid)?.entitlements.find(x=>x.type===k);
     balances[eid]={...balances[eid],[k]:base?.days||0};
     model.leaveRules[eid]={...model.leaveRules[eid],[k]:{open:base?.open||false,over:base?.over||'block',classification:t.classification,half:t.half,calendar:t.calendar,recommend:t.recommend,evidence:t.evidence,limit:t.limit,retro:t.retro}};
     break;
    }
    case 'dropException':{
     const k=Object.keys(balances[eid])[value];
     if(!confirm('حذف استثناء «'+person(eid)+'» والعودة إلى سياسة المجموعة؟'))break;
     delete balances[eid][k];if(!Object.keys(balances[eid]).length)delete balances[eid];
     if(model.leaveRules[eid]){delete model.leaveRules[eid][k];if(!Object.keys(model.leaveRules[eid]).length)delete model.leaveRules[eid];}
     break;
    }
    case 'check':result=await check();break;
   }
 }
 const check=()=>api('leavePreview',{version:settings.version,revision:settings.revision||0,settings:model,day:today});
 // Rules that change other fields need a redraw. Everything else keeps its place.
 const redraws=name=>['lv-index','lv-basis','lv-employee'].includes(name)||(tab==='policies'&&/^lv-(on|open|over|grant|days)\d+$/.test(name));
 function change(t,form,dirty=true){
   if(t.name==='lv-index'){const next=Number(t.value);t.value=index;if(dirty)collect(form);index=next;}
   else if(t.name==='lv-employee'){const next=t.value;if(dirty)collect(form);eid=next;}
   else collect(form);
 }
 function overview(){
   const covered=staff.filter(u=>policyOf(u.eid)||Object.keys(balances[u.eid]||{}).length).length;
   return '<p>سنة الإجازات · '+(leave.year==='academic'?'أكاديمية '+esc(settings.leaveYear?.label||''):'ميلادية')+' · السياسات '+leave.policies.length+' · موظفون لهم سياسة أو رصيد '+covered+' من '+staff.length+'</p>'+
     leave.policies.filter(p=>!p.groups.length&&!p.staff.length).map(p=>'<p class="urgent">السياسة «'+esc(p.name)+'» غير مرتبطة بأي مجموعة أو موظف</p>').join('');
 }
 return {updateSummary,invalidPolicy:()=>leave.policies.find(departureIssue),focusPolicy:id=>{tab='policies';index=Math.max(0,leave.policies.findIndex(p=>p.id===id));},render,collect,act,change,redraws,overview,uses:id=>leave.policies.some(p=>p.groups.includes(id))};
};

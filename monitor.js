// Daily operations. All decision permissions and evidence come from the server.
window.OlamaMonitor=function({report,date,button,esc,tr,has,flags,dayLabel,dur,time,L,requestRow,itemHtml,verdictNames,normalizeName,dayTypes}){
 const {staff,devices,queue,verdicts}=report;
 const go=(label,id)=>button(label,'area',id);
 const dayOf=s=>new Date(s*1000).toLocaleDateString('sv-SE',{timeZone:'Asia/Amman'});
 const groups=new Map(),pending=new Map();
 const matches=(x,q)=>normalizeName([x.name,x.eid,x.id].join(' ')).includes(normalizeName(q.trim()));
 const deviceRows=devices.filter(x=>x.status==='pending').sort((a,b)=>a.stamp-b.stamp);
 for(const x of deviceRows){
   if(!pending.has(x.eid))pending.set(x.eid,{...x,day:dayOf(x.stamp),type:'browser',list:[]});
   pending.get(x.eid).list.push(x);
 }
 const people=a=>[...a.none,...a.failed];
 const widespread=new Set((verdicts?.alerts||[]).flatMap(a=>people(a).map(u=>a.day+'|'+u.eid)));
 function alertCard(a){
   const category=(label,list)=>'<details><summary>'+label+' · <bdi>'+list.length+'</bdi></summary>'+list.map(u=>esc(u.name)+' <bdi>#'+esc(u.eid)+'</bdi>').join('، ')+'</details>';
   const key=a.day+'|'+(a.group||'');
   return '<div class="day-alert"><strong>'+esc(a.name||'جميع الموظفين')+' · <bdi>'+esc(a.day)+'</bdi> · لم يسجل '+a.missing+' من '+a.required+'</strong>'+
    category('لم يحاول التسجيل',a.none)+category('حاول ولم ينجح',a.failed)+
    (a.suggestOutage?'<p>أغلب الموظفين حاولوا التسجيل. تحقّق من احتمال وجود عطل تقني.</p>':'')+
    (has('leave')&&has('view')?button('مراجعة حالة اليوم','inspectDay',key):'')+'</div>';
 }
 function creditList(){
   const list=visible.filter(x=>x.canDecide&&x.row.calendar?.notice==='outage'&&
    (x.row.credited||(x.row.missing&&!x.row.conflict)));
   return [false,true].map(credited=>{
     const rows=list.filter(x=>!!x.row.credited===credited);
     if(!rows.length)return '';
     const title=credited?'إلغاء احتساب الساعات':'احتساب ساعات الدوام المقررة';
     return '<details class="oa-credit"><summary>'+title+' · '+rows.length+'</summary><p>راجع التسجيلات والمحاولات وحدّد الأسماء يدوياً. المحاولة لا تثبت الحضور.</p>'+
       rows.map(x=>'<label class="case"><input type="checkbox" name="credit'+Number(credited)+'" value="'+esc(x.eid)+'"><span>'+esc(x.name)+' · '+esc(x.eid)+
        '<small>'+x.row.slots.map(s=>'<bdi>'+time(s.start)+' – '+time(s.finish)+'</bdi>').join(' / ')+'</small>'+
        '<small>'+Object.entries(x.row.events||{}).map(([k,v])=>L(k.split('-')[1])+' '+time(v)).join(' · ')+'</small>'+
        '<small>'+((x.attempts||[]).map(t=>'#'+esc(t.ref)+' · '+time(t.stamp)+' · '+L(t.outcome)+(t.accuracy?' · '+esc(t.accuracy)+' م':'')).join('<br>')||'لم يحاول التسجيل أو لا توجد محاولة فاشلة')+'</small></span></label>').join('')+
        button(title,'credit',Number(credited),'save')+'</details>';
   }).join('');
 }
 const cases=[...queue.filter(x=>x.status==='pending'),...pending.values(),
   ...(verdicts?.open||[]).map(x=>({...x,type:x.subject})),
   ...(report.issues||[]).filter(x=>x.open).map(x=>({...x,type:'technical',day:date}))];
 cases.sort((a,b)=>a.day.localeCompare(b.day)||(a.stamp||0)-(b.stamp||0));
 const titles={absence:'غياب',overrun:'تجاوز',browser:'أجهزة',technical:'مشكلة تقنية'};
 const title=k=>titles[k]||L(k);
 const visible=staff.filter(x=>x.row);
 for(const x of visible){
   for(const [id,name] of Object.entries(x.groups||{}))groups.set(id,name);
 }
 function today(q){
   const bars=new Map(),exceptions=[];
   for(const x of visible){
     const f=flags(x.row),r=x.row;
     const key=Object.values(x.groups||{})[0]||'دون مجموعة';
     if(!bars.has(key))bars.set(key,[0,0,0,0]);
     const bins=bars.get(key);
     if(f.leave)bins[2]++;
     else if(f.present)bins[f.late?1:0]++;
     else if(f.missing)bins[3]++;
     if((f.attention||f.late||(r.calendar?.notice==='outage'&&r.missing))&&matches(x,q))exceptions.push(x);
   }
   const legend=['في الموعد','متأخر','إجازة','لم يسجل'];
   const chart=[...bars].map(([name,bins])=>'<div class="group-bar"><b>'+esc(name)+'</b><div>'+bins.map((n,i)=>n?'<span class="bin'+i+'" style="flex:'+n+'" title="'+legend[i]+'">'+n+'</span>':'').join('')+'</div></div>').join('');
   const actions=has('leave')?button('تعطيل رسمي','notice','closed')+button('عطل تقني عام','notice','outage')+button('إلغاء قرار اليوم','notice','normal'):'';
   const alert=(report.alerts||[]).map(alertCard).join('');
   const collapsed=new Set((report.alerts||[]).flatMap(people).map(x=>x.eid));
   if(!q)for(let i=exceptions.length-1;i>=0;i--)if(collapsed.has(exceptions[i].eid))exceptions.splice(i,1);
   const tools=(has('transport')?go('الجولات · '+report.board.length,'board'):'')+go('إجازات اليوم · '+report.digest.leave.length,'todayLeave')+go('التقرير الصباحي · 08:00','morning');
   return alert+creditList()+'<div class="today-flex"><div class="rate"><strong>'+(report.due?Math.round(100*report.arrived/report.due)+'%':'—')+'</strong>'+report.arrived+' حضور من '+report.due+' مطلوبين</div><div>'+chart+
    '<div class="legend">'+legend.map((s,i)=>'<span><i class="bin'+i+'"></i>'+s+'</span>').join('')+'</div></div></div>'+
    '<div class="line"><h3>تحتاج متابعة · '+exceptions.length+'</h3>'+go('عرض الجميع','staff')+'</div>'+
    '<div class="today-grid"><div>'+((alert&&!exceptions.length&&!q)?'<p>راجع حالة اليوم أولاً أو اختر عرض الجميع.</p>':exceptions.map(x=>{
     const r=x.row,why=dayLabel(r)[1];
     return '<div class="case"><div><b>'+esc(x.name)+'</b> · '+esc(why)+'<small>'+r.slots.map(s=>'<bdi>'+time(s.start)+' – '+time(s.finish)+'</bdi>').join(' / ')+(r.beyond?' · تأخير '+dur(r.beyond):'')+(x.failure?' · آخر محاولة '+time(x.failure.stamp)+' '+L(x.failure.outcome):'')+'</small></div>'+button('تفاصيل','staffInfo',x.eid)+'</div>';
    }).join('')||'<p>لا توجد حالات مطابقة. اختر عرض الجميع لمراجعة الدوام.</p>')+'</div><div class="today-tools">'+tools+(actions?'<details><summary>إدارة حالة اليوم</summary>'+actions+'</details>':'')+'</div></div>';
 }
 function inbox(q,filter){
   const labels=[...new Set(cases.map(x=>x.type))];
   if(!labels.includes(filter))filter='all';
   const tabs=['all',...labels].map(t=>button((t==='all'?'الكل':title(t))+' · '+cases.filter(x=>t==='all'||x.type===t).length,'inboxFilter',t,t===filter?'selected':'')).join('');
   const rows=cases.filter(x=>(x.type!=='absence'||!widespread.has(x.day+'|'+x.eid)||filter==='absence'||q)&&matches(x,q)&&(filter==='all'||x.type===filter));
   const draw=x=>{
     if(x.list)return '<tr><td colspan="6">'+x.list.map(itemHtml).join('')+'</td></tr>';
     if(x.type==='technical')return '<tr><td colspan="6">'+button('مراجعة المحاولات · '+x.open,'seeIssue',x.eid)+'</td></tr>';
     if(!x.subject)return requestRow(x);
     const ops=(x.subject==='absence'?['unexcused','excused']:['confirmed','waived']).map(o=>button(verdictNames[o],'verdict',[x.eid,x.day,x.subject,o,x.units].join('|'))).join('');
     return '<tr><td><bdi>'+esc(x.day)+'</bdi></td><td>'+title(x.type)+'</td><td colspan="3">'+(x.subject==='absence'?time(x.start)+' – '+time(x.finish):'الفعلي '+dur(x.away)+' · المعتمد '+dur(x.allowed))+'</td><td>'+ops+'</td></tr>';
   };
   const alerts=(verdicts?.alerts||[]).map(alertCard).join('');
   return '<div id="queueMessage" role="status"></div>'+alerts+(alerts?'<p>راجع حالة اليوم أولاً. اختر غياب لعرض الحالات الفردية.</p>':'')+'<div class="q-tabs">'+tabs+'</div>'+
   (rows.some(x=>x.bulk&&x.actions?.includes('approved'))?button('اعتماد المحدد','bulk','','save'):'')+
   '<div class="oa-scroll"><table class="inbox-table"><tbody>'+rows.map(x=>'<tr class="case-title"><th colspan="6">'+(x.bulk&&x.actions?.includes('approved')?'<input type="checkbox" aria-label="اختيار الطلب '+esc(x.id)+'" name="bulk" value="'+esc(x.id)+'"> ':'')+esc(x.name)+' · '+esc(x.eid)+'</th></tr>'+draw(x)).join('')+'</tbody></table></div>'+
   (rows.length||alerts?'':'لا توجد قرارات مطلوبة. راجع سجل الطلبات أو اختر شهراً آخر.');
 }
 function profiles(q,month){
   if(month&&report.month){
     const rows=visible.filter(x=>matches(x,q)&&report.month[x.eid]);
     const keys=['excluded','required','worked','leave','absent','late','away','open'];
     const cells=x=>{
       const data=report.month[x.eid];
       const sat=data.saturday;
       return '<tr><th>'+esc(x.name)+(sat?'<small>السبت · '+sat.completed+' من '+sat.required+'</small>':'')+'</th>'+keys.map(k=>'<td><bdi>'+(['late','away'].includes(k)?dur(data[k]):data[k])+'</bdi></td>').join('')+
        '<td>'+L(x.stage)+'</td><td>'+button('الكشف','staffInfo',x.eid)+'</td></tr>';
     };
     const grid=rows.map(x=>'<tr><th>'+esc(x.name)+'</th>'+report.month[x.eid].days.map((s,i)=>'<td class="wd-'+esc(s)+'" title="'+esc(dayTypes[s])+'">'+(i+1)+'<span class="sr">'+esc(dayTypes[s])+'</span></td>').join('')+'</tr>').join('');
     return '<h3>مراجعة الشهر · '+esc(date.slice(0,7))+'</h3><div class="q-tabs">'+['تحضير','اعتماد','إقفال'].map((v,i)=>'<span>'+(i+1)+' · '+v+'</span>').join(' ← ')+'</div>'+
      '<div class="oa-scroll"><table><thead><tr>'+['الموظف','مستثنى','المطلوب','الحضور','إجازة','غياب','تأخير','مغادرات','معلّق','الحالة','الإجراء'].map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+rows.map(cells).join('')+'</tbody></table></div>'+
      '<h3>تقويم الحضور</h3><p>أخضر · حضور　 بنفسجي · إجازة　 أحمر · غياب أو نقص</p><div class="oa-scroll"><table class="oa-matrix"><tbody>'+grid+'</tbody></table></div>';
   }
   return '<div class="oa-scroll"><table><thead><tr><th>الموظف</th><th>المجموعة</th><th>حالة الشهر</th><th>المراجعة</th></tr></thead><tbody>'+
    visible.filter(x=>matches(x,q)).map(x=>'<tr><th>'+esc(x.name)+' · '+esc(x.eid)+(x.former?' · انتهت الخدمة':'')+'</th><td>'+esc(Object.values(x.groups||{}).join('، ')||'—')+'</td><td>'+L(x.stage)+'</td><td>'+button(month?'مراجعة الشهر':'ملف الموظف','staffInfo',x.eid)+' </td></tr>').join('')+'</tbody></table></div>';
 }
 return {today,inbox,profiles,groups,count:cases.length};
};

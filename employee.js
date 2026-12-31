window.OlamaEmployee=function({esc,tr,dur,button,dayTypes,time,L,today}){
 const number=v=>'<bdi dir="ltr">'+esc(v)+'</bdi>';
 function face(view,fallback){
   const r=view.day;
   if(!['working','present','away'].includes(r.status))return fallback;
   const away=r.slots.find(s=>s.awaySince);
   const running=r.status==='working',total=r.worked+(r.running||0);
   const start=away?.awaySince||(running?view.now-total:null);
   const value=start?view.now-start:total;
   const shift=away||r.slots.find(s=>s.in&&!s.out)||r.slots[r.slots.length-1];
   const ends=away?.breaks?.find(b=>b.exit&&!b.return)?.limit;
   const pct=Math.min(100,Math.round(100*value/Math.max(1,ends?ends-start:r.required)));
   return '<div class="oa-face"><span>'+esc(dayTypes[r.status])+'</span><div class="oa-ring" style="--amount:'+pct+'%"><bdi dir="ltr"'+(start?' data-work-start="'+Number(start)+'"':'')+'>'+dur(value)+'</bdi><small>'+
    (away?tr('مدة المغادرة','Time away'):tr('ساعات العمل','Time worked'))+'</small></div>'+
    (ends?tr('العودة قبل ','Return by ')+number(time(ends)):number(time(shift.authorizedStart||shift.start)+' – '+time(shift.authorizedFinish||shift.finish)))+'</div>';
 }
 function week(view){
   const days=view.week||[];
   return days.length?'<h3>'+tr('أسبوعي','My week')+'</h3><div class="oa-week">'+days.map((x,i)=>
    '<div class="wd-'+esc(x.status)+'"><b>'+tr(['أحد','إثن','ثلا','أرب','خمي','جمع','سبت'][i],['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][i])+'</b>'+number(x.d.slice(-2))+'<small>'+esc(dayTypes[x.status])+'</small></div>').join('')+'</div>':'';
 }
 function statement(rows,self=false){
   if(!rows?.length)return '';
   const count=fn=>rows.filter(fn).length,sum=fn=>rows.reduce((v,x)=>v+Number(fn(x)||0),0);
   const totals=[
    ['أيام قبل بدء الاحتساب',count(x=>x.excluded)],['أيام الدوام المقررة',count(x=>x.required>0)],['حضور مسجّل',count(x=>x.slots.some(s=>s.in))],
    ['أيام الإجازة',sum(x=>x.excluded||x.closure?0:x.leave?1:x.partial?0.5:0)],['غياب دون عذر',count(x=>x.absence==='unexcused')],
    ['تأخير بعد السماح',dur(sum(x=>x.beyond))],['مدة المغادرات',dur(sum(x=>x.pay?.away))],
    ['حالات بانتظار قرار',count(x=>!x.excluded&&(x.proposed||x.pending||x.conflict||x.missing&&x.d<today))],
    ['أيام مخصومة',sum(x=>(x.pay?.absent||0)+(x.pay?.unpaid||0))]
   ];
   return '<h3>'+tr('كشف الدوام الشهري','Monthly statement')+' · '+number(rows[0].d.slice(0,7))+'</h3><div class="oa-totals">'+totals.map(([k,v])=>'<div>'+esc(k)+'<strong>'+number(v)+'</strong></div>').join('')+'</div>'+
    (self&&rows.some(x=>x.d<=today)?button(tr('تقديم اعتراض على يوم','Dispute a day'),'objection'):'');
 }
 function file(data){
   const person=data.staff[0];
   if(!person)return '';
   return statement(person.history)+'<h3>الأجهزة</h3>'+data.devices.map(x=>L(x.status)).join(' · ')+
    '<h3>الطلبات والتصحيحات</h3>'+data.queue.map(x=>'<p>'+number(x.day)+' · '+L(x.type)+' · '+L(x.status)+'</p>').join('');
 }
 function timeline(view){
   return view.day.slots.filter(s=>s.in).map(s=>{
     const start=s.authorizedStart||s.start,end=s.authorizedFinish||s.finish;
     const point=t=>Math.max(0,Math.min(100,100*(t-start)/Math.max(1,end-start)));
     const bar=(a,b,k)=>'<span class="'+k+'" style="inset-inline-start:'+point(a)+'%;width:'+Math.max(0,point(b)-point(a))+'%"></span>';
     return '<div class="oa-progress-line" aria-label="الحضور والمغادرات">'+bar(s.in,s.out||view.now,'bin0')+
       (s.breaks||[]).filter(b=>b.exit).map(b=>bar(b.exit,b.return||view.now,'bin2')).join('')+'</div>';
   }).join('');
 }
 return {face,week,statement,file,timeline};
};

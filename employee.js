window.OlamaEmployee=function({esc,tr,ui=x=>x,dur,elapsed=dur,button,dayTypes,time,L,today}){
 const number=v=>'<bdi dir="ltr">'+esc(v)+'</bdi>';
 const weekday=x=>new Date(x.d+'T12:00Z').getUTCDay();
 const dayName=i=>tr(['أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'][i],['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][i]);
 function visible(rows,requests=[]){
   const used=new Set(requests.map(r=>r.day));
   return rows.filter(x=>!(x.restDay||x.status==='rest')||x.slots?.length||x.worked||x.pending||
     Object.keys(x.events||{}).length||used.has(x.d)||
     (!x.slots&&['scheduled','awaiting','working','present','incomplete','leave','duty','away','conflict'].includes(x.status)));
 }
 function week(view){
   const days=visible(view.week||[],view.requests);
   return days.length?'<h3>'+tr('أسبوعي','My week')+'</h3><div class="oa-week" style="--days:'+days.length+'">'+days.map(x=>
     '<div class="wd-'+esc(x.status)+'" '+(x.d===view.today?'aria-current="date"':'')+'><b>'+dayName(weekday(x))+'</b>'+number(Number(x.d.slice(-2)))+'<small>'+esc(x.d===view.today?tr('اليوم','Today'):ui(dayTypes[x.status]))+'</small></div>').join('')+'</div>':'';
 }
 function matrix(rows,requests,status){
   const dates=visible(rows,requests);
   const cols=[...new Set(dates.map(weekday))].sort();
   if(!cols.length)return '';
   const first=weekday(rows[0]);
   return '<div class="matrix" style="--days:'+cols.length+'">'+cols.map(d=>'<b>'+dayName(d)+'</b>').join('')+
     dates.map(r=>{
       const y=2+Math.floor((first+Number(r.d.slice(-2))-1)/7),x=1+cols.indexOf(weekday(r));
       return '<a href="#oa-'+r.d+'" style="grid-area:'+y+' / '+x+'" class="'+(r.conflict||r.pending?'warn':r.leave?'vac':r.worked?'done':'')+'">'+Number(r.d.slice(-2))+'<small>'+esc(ui(status(r)))+'</small></a>';
     }).join('')+'</div>';
 }
 function phase(view){
   const r=view.day,slots=r.slots;
   if(r.conflict)return 'error';
   if(view.eligible===false||view.device&&view.device!=='approved')return 'idle';
   if(r.missedAction||['incomplete','absent'].includes(r.status))return 'error';
   if(r.leave||['holiday','rest','leave'].includes(r.status))return 'rest';
   if(!slots.length)return 'idle';
   if(r.status==='away'||slots.some((s,i)=>s.awaySince||r.events?.[i+'-exit']&&!r.events?.[i+'-return']&&!s.out))return 'away';
   if(r.status==='present'&&!r.nextAction)return 'done';
   if(r.status==='working'||slots.some(s=>s.in&&!s.out))return 'on';
   if(!r.missing&&slots.every(s=>s.in&&s.out))return 'done';
   return r.actions?.length?'ready':r.nextAction?'wait':'idle';
 }
 function current(view){
   const r=view.day,step=r.actions?.[0]||r.nextAction;
   return r.slots.find(s=>s.in&&!s.out)||r.slots[Number(step?.key.split('-')[0])]||
     r.slots.find(s=>!s.out&&s.finish>view.now)||r.slots[r.slots.length-1]||{};
 }
 // Points on an ellipse, measured from shift start. CSS mirrors it in LTR.
 function point(t){
   const a=Math.PI*Math.min(1,Math.max(0,t));
   return [180+152*Math.cos(a),165-132*Math.sin(a)].map(n=>n.toFixed(2)).join(' ');
 }
 function arc(view,now,tone){
   const s=current(view),start=s.authorizedStart||s.start||s.in||now,end=s.authorizedFinish||s.finish||start+1;
   const pos=t=>(t-start)/Math.max(1,end-start);
   const progress=tone==='done'?1:!s.in?0:pos(s.out||now);
   const line=(a,b,k)=>Math.min(1,b)>Math.max(0,a)?'<path class="'+k+'" d="M'+point(a)+' A152 132 0 0 0 '+point(b)+'"/>':'';
   const error=tone==='error';
   const marker=error?'<circle r="15" fill="white"/><path d="M0 -8V2M0 8v.1" stroke="var(--st)" stroke-width="4"/>':
     tone==='wait'?'<path fill="white" d="M8 -14A16 16 0 1 0 14 9A16 16 0 0 1 8 -14"/>':
     '<circle r="15"/>'+Array.from({length:8},(_,i)=>'<path transform="rotate('+45*i+')" d="M0 20v5"/>').join('');
   return line(0,1,s.in?'track':'track dotted')+(s.in?line(pos(s.in),progress,'worked'):'')+
     (s.breaks||[]).filter(b=>b.exit).map(b=>line(pos(b.exit),pos(b.return||now),'pause')).join('')+
     '<g class="marker" transform="translate('+point(error ? 0.5 : progress)+')">'+marker+'</g>';
 }
 function face(view,fallback,tone=phase(view)){
   const r=view.day,s=current(view),now=view.now;
   if(fallback&&!['working','present','away'].includes(r.status))return fallback;
   const away=tone==='away',done=tone==='done',on=tone==='on',wait=tone==='wait',ready=tone==='ready';
   const start=s.authorizedStart||s.start,end=s.authorizedFinish||s.finish;
   const back=away&&s.breaks?.find(b=>b.exit&&!b.return)?.limit;
   const total=r.worked==null?(r.durations?.reduce((v,n)=>v+n,0)||0):r.worked+(r.running||0);
   const from=away?s.awaySince||s.breaks?.find(b=>b.exit&&!b.return)?.exit:on?now-total:null;
   const stamp=wait?r.nextAction?.opens:ready?start:null;
   const title=({on:tr('على رأس العمل','On duty'),away:tr('في مغادرة','On break'),done:tr('اكتمل الدوام','Day complete'),
     wait:tr('قبل فتح التسجيل','Not open yet'),ready:tr('جاهز للتسجيل','Ready to punch'),error:r.conflict?tr('تعارض','Conflict'):tr('تسجيل غير مكتمل','Incomplete punches'),
     idle:view.device!=='approved'?tr('المتصفح غير معتمد','Browser not approved'):view.eligible===false?tr('التسجيل غير مفعّل','Recording disabled'):dayTypes[r.status]})[tone]||dayTypes[r.status]||tr('دوامي','Attendance');
   const label=away?tr('مدة المغادرة','Time away'):on?tr('وقت العمل','Time worked'):done?tr('إجمالي وقت العمل','Total worked'):
     wait?tr('يفتح التسجيل بعد','Punch opens in'):ready?(start>now?tr('يبدأ دوامك بعد','Shift starts in'):tr('مضى على بداية الدوام','Since shift start')):'';
   const value=from?now-from:done?total:stamp?Math.abs(stamp-now):null;
   const attr=from?' data-work-start="'+from+'"':wait?' data-opens="'+stamp+'"':ready?' data-shift="'+stamp+'"':'';
   const note=on?tr('تم تسجيل حضورك','Clocked in'):done?tr('تم تسجيل انصرافك','Clocked out'):away?tr('تم تسجيل المغادرة','Exit recorded'):r.calendar?.name||'';
   return '<div class="oa-face '+tone+'"><div class="sky-arc"><div class="weather" aria-hidden="true"></div><svg class="orbit" aria-hidden="true" viewBox="0 0 360 194">'+arc(view,now,tone)+'</svg>'+
    '<div class="sky-figure"><span class="oa-chip">'+esc(ui(title))+'</span><div class="sky-label">'+label+'</div>'+
    (value!=null?'<bdi dir="ltr"'+attr+'>'+elapsed(value)+'</bdi>':'')+'<div>'+esc(note)+'</div></div></div>'+
    '<div class="sky-times"><div>'+(s.in?tr('حضرت','Arrival'):tr('بداية الدوام','Shift start'))+number(time(s.in||start))+'</div>'+
    '<div>'+tr('ساعة الختم','Punch clock')+'<time class="stamp-clock" dir="ltr"></time></div>'+
    '<div>'+(back?tr('العودة قبل ','Return by '):tr('ينتهي دوامك','Shift end'))+number(time(back||end))+'</div></div></div>';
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
 return {face,week,statement,file,visible,matrix,phase,arc};
};

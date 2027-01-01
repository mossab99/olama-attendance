// Keep this entry point ES5-compatible. The full portal is loaded only after detection.
(function(w,d,c){
 'use strict';
 var root=d.getElementById('oa');
 if(!root)return;
 if(!w.XMLHttpRequest||!w.JSON||!w.addEventListener){
   root.textContent=tr('يرجى استخدام متصفح أحدث أو مراجعة المسؤول لتصحيح الحضور.','Please update your browser or contact the attendance administrator.');
   return;
 }
 function tr(ar,en){return c.language==='en'?en:ar;}
 function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(a){return '&#'+a.charCodeAt(0)+';';});}
 function btn(id,label){return '<button type="button" data-phone="'+esc(id)+'">'+esc(label)+'</button>';}
 function path(name,params){return name+(c.url.indexOf('?')<0?'?':'&')+params+'&_ts='+Date.now();}
 var retry=tr('إعادة المحاولة','Retry'),checkTitle=tr('فحص جاهزية الجهاز','Device readiness');
 var session=tr('انتهت الجلسة. حدّث الصفحة وسجّل الدخول.','Session expired. Reload and sign in.');
 var offline=tr('تعذر الاتصال. تحقق من الإنترنت وحدّث السجل قبل تكرار التسجيل.','Connection interrupted. Check your connection and refresh records before punching again.');
 // In-app browsers often block location and keep cookies apart from Safari or Chrome.
 function embedded(){
   var ua=navigator.userAgent||'';
   return /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|MicroMessenger|Snapchat|musical_ly|TikTok|Line\/|; wv\)/i.test(ua)||
     (/iPhone|iPad|iPod/.test(ua)&&!/Safari\//.test(ua)&&!navigator.standalone);
 }
 var inApp=tr('قد تكون الصفحة مفتوحة داخل تطبيق آخر. انسخ الرابط وافتحه في Safari أو Chrome.','This page may be open inside another app. Copy the link and open it in Safari or Chrome.');
 // No URLs, raw user agents, coordinates or verification secrets in diagnostics.
 var owner,dayKey,activeKey,opened=false,flushing=false,queue=[];
 function describe(data){
   var ua=navigator.userAgent||'';
   data.os=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1)?'iOS':/Android/.test(ua)?'Android':'Other';
   data.agent=embedded()?'Embedded':/Edg/.test(ua)?'Edge':/SamsungBrowser/.test(ua)?'Samsung':/Firefox|FxiOS/.test(ua)?'Firefox':/Chrome|CriOS/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'Other';
   var version=ua.match(/(?:Android |(?:CPU (?:iPhone )?|iPhone )OS )(\d{1,2})/);
   if(version&&data.os!=='Other')data.osMajor=Number(version[1]);
   data.interface=lite?'lite':'full';
   return data;
 }
 function report(reason){
   if(owner)request('diagnostic',describe({reason:reason,owner:owner}),function(){});
 }
 function persist(){
   try{w.sessionStorage.setItem('oa-issues-'+owner,JSON.stringify(queue));}catch(e){}
 }
 function flush(){
   if(!owner||flushing||!queue.length)return;
   var uid=owner,item=queue[0];
   flushing=true;
   request('diagnostic',describe({reason:'network',owner:uid,reported:item.reported,key:item.key,day:item.day}),function(err){
     if(uid!==owner)return;
     flushing=false;
     if(err&&err.status!==400)return;
     queue.shift();persist();flush();
   });
 }
 function observe(state){
   var uid=state.person&&state.person.uid;
   if(uid!==owner){
     owner=uid;queue=[];opened=false;flushing=false;
     if(owner)try{
       queue=JSON.parse(w.sessionStorage.getItem('oa-issues-'+owner)||'[]').filter(function(x){return x&&Math.abs(Date.now()/1000-x.reported)<86400;}).slice(-6);
     }catch(e){queue=[];}
   }
   if(!owner||!state.day||c.admin)return;
   dayKey=state.day.d;
   if(!opened){
     opened=true;
     report(state.device==='unknown'&&state.otherApproved?'cookieMissing':'opened');
   }
   flush();
 }
 w.addEventListener('online',flush);
 function help(reason,accuracy,limit,detail){
   if(detail==='clockLimit')return tr('فرق ساعة الهاتف يتجاوز الحد المسموح. فعّل ضبط الوقت تلقائياً ثم أعد فحص الجهاز.','Your clock exceeds the allowed difference. Turn on automatic date and time, then recheck.');
   if(detail==='unstableClock')return tr('تعذّر تأكيد فرق التوقيت. تحقق من الاتصال وضبط الوقت التلقائي ثم أعد المحاولة.','Could not confirm clock offset. Check your connection and automatic time, then retry.');
   if(detail==='clockAhead'||detail==='clockBehind')return tr('يبدو أن ساعة الهاتف غير متزامنة مع الخادم. فعّل التاريخ والوقت التلقائيين ثم أعد الفحص.','The phone clock appears out of sync. Enable automatic date and time, then recheck.');
   if(detail==='oldFix')return tr('وصلت قراءة الموقع بعد انتهاء صلاحيتها. تحقق من الاتصال ثم اطلب قراءة جديدة.','Location reading expired. Check your connection and retry for a new fix.');
   if(detail==='futureFix'||detail==='badTime')return tr('وقت القراءة غير متوافق مع الخادم. تحقق من الوقت التلقائي وأعد المحاولة.','Location timestamp differs from server time. Check automatic time and retry.');
   if(detail==='malformed')return tr('بيانات الموقع غير مكتملة. حدّث المتصفح وأعد فحص الموقع.','Incomplete location data. Update your browser and recheck location.');
   if(detail==='missingFix')return tr('لم تصل قراءة موقع. افحص إذن الموقع والاتصال ثم أعد المحاولة.','No location received. Check permissions and connectivity, then retry.');
   if(reason==='denied'&&embedded())return inApp;
   var details=accuracy&&limit?tr('دقة الموقع ','Accuracy ')+Math.ceil(accuracy)+tr(' م والمطلوب ',' m, limit ')+limit+tr(' م. ',' m. '):'';
   return ({
     denied:tr('لم يُسمح بالوصول للموقع. فعّل خدمات الموقع واسمح للمتصفح ولهذا الموقع باستخدامها، ثم أعد المحاولة.','Allow location for the browser and this website, then retry.'),
     unsupported:tr('المتصفح لا يدعم تحديد الموقع. استخدم متصفحاً مدعوماً أو راجع المسؤول.','Location unsupported. Use a supported browser or contact staff.'),
     unavailable:tr('تعذر تحديد الموقع. تحقق من خدمات الموقع وانتقل إلى مكان مكشوف ثم أعد المحاولة.','Location unavailable. Check location settings and retry outdoors.'),
     inaccurate:details+tr('الدقة غير كافية. فعّل الموقع الدقيق وأعد المحاولة في مكان مكشوف.','Enable precise location and retry in an open area.'),
     outside:tr('تظهر القراءة أنك خارج نطاق المدرسة. تأكد من وجودك داخل المدرسة ثم أعد المحاولة.','Your location appears outside school grounds. Retry from inside the school.'),
     boundary:tr('القراءة قريبة من حدود المدرسة. تحرّك إلى الداخل وأعد المحاولة.','Too close to the school boundary. Move further inside and retry.'),
     stale:tr('وقت القراءة غير صالح. اضبط الوقت تلقائياً وحدّث الصفحة ثم أعد المحاولة.','Check automatic date and time, reload and retry.'),
     timeout:tr('انتهت مهلة تحديد الموقع. انتقل إلى مكان مكشوف وأعد المحاولة.','Location timed out. Retry in an open area.'),
     invalid:tr('لم تصل قراءة موقع صالحة. افحص جاهزية الجهاز ثم أعد المحاولة.','No valid location. Check device readiness and retry.')
   })[reason]||tr('حدّث السجل ثم أعد المحاولة أو اطلب تصحيحاً.','Refresh your records, then retry or request a correction.');
 }
 function approvalTip(state){
   if(state.approvalIssue==='accountChanged')return tr('تغيّر الحساب. راجع المسؤول قبل طلب اعتماد جديد.','Your account changed. Contact the administrator.');
   if(state.approvalIssue)return tr('لم يتطابق الرمز. اعرض رقم الطلب والرمز الحالي على المسؤول لإعادة المطابقة.','The code did not match. Show the administrator this request number and current code to retry.');
   return tr('طلبك قيد المراجعة. اعرض رقم الطلب والرمز على المسؤول ثم حدّث السجل.','Approval pending. Show the administrator your request number and code, then refresh.');
 }
 function early(action,slot,now){
   var end=slot.authorizedFinish||slot.finish||action.due,minutes=Math.ceil((end-now)/60);
   var left=Math.floor(minutes/60)+':'+('0'+minutes%60).slice(-2);
   return tr('تم تسجيل حضورك. تبقّى ','Already clocked in. Time remaining ')+left+
     tr(' (ساعات ودقائق). هل تريد تسجيل الانصراف المبكر؟',' (hours and minutes). Clock out early?');
 }
 function request(name,data,cb,retried){
   var sent=Date.now();
   if(name==='begin'){activeKey=data.key;data.clockSentMs=sent;}
   if(name==='verify'&&data.clockReceivedMs&&!retried)data.clockSentMs=sent;
   if(name==='begin'||name==='enroll')describe(data);
   var xhr=new XMLHttpRequest(),write=!!data,done=false;
   function fail(message,status,recorded){var error=new Error(message);error.status=status;
     error.recorded=!!recorded;
     if(owner&&activeKey&&(name==='begin'||name==='verify')&&(!status||status>=500)){
       queue.push({key:activeKey,day:dayKey,reported:Math.floor(Date.now()/1000)});
       queue=queue.slice(-6);persist();
     }
     cb(error);}
   function interrupted(){
     if(done)return;
     done=true;
     // Verify is idempotent for the same attempt. Never replay enrollment or a new punch.
     if(!retried&&(!write||name==='verify'))return setTimeout(function(){request(name,data,cb,true);},700);
     fail(offline,0);
   }
   xhr.open(write?'POST':'GET',c.url+name,true);
   xhr.timeout=name==='verify'?11000:write?60000:15000;
   xhr.setRequestHeader('X-WP-Nonce',c.nonce);
   if(write)xhr.setRequestHeader('Content-Type','application/json');
   xhr.onerror=xhr.ontimeout=interrupted;
   xhr.onload=function(){
     if(!xhr.status||(!retried&&(!write||name==='verify')&&[502,503,504].indexOf(xhr.status)>=0))return interrupted();
     if(done)return;
     done=true;
     var result;
     try{result=JSON.parse(xhr.responseText);}catch(e){return fail(xhr.responseURL&&xhr.responseURL.indexOf('wp-login')>=0?session:tr('تعذرت قراءة رد الخادم. حدّث الصفحة.','Invalid server response. Please reload.'),xhr.status);}
     if(xhr.status>=200&&xhr.status<300){
       if(name==='begin'){
         result.clockReceivedMs=Date.now();
         result.rttMs=Math.max(0,result.clockReceivedMs-sent);
       }
       if(/^state[?&]/.test(name))observe(result);
       return cb(null,result);
     }
     if(result&&result.code==='rest_cookie_invalid_nonce'){
       if(write||retried||!c.renew)return fail(session,403);
       var renew=new XMLHttpRequest();
       renew.open('GET',c.renew+'&_ts='+Date.now(),true);
       renew.timeout=8000;
       renew.onerror=renew.ontimeout=function(){fail(session,403);};
       renew.onload=function(){
         if(renew.status!==200||!/^[a-zA-Z0-9]{10}$/.test(renew.responseText))return fail(session,403);
         c.nonce=renew.responseText;
         request(name,data,cb,true);
       };
       return renew.send();
     }
     fail(result&&result.message||session,xhr.status,result&&result.data&&result.data.recorded);
   };
   xhr.send(write?JSON.stringify(data):null);
 }
 // A GPS retry is a new acquisition within the original punch, never another begin.
 function locate(limit,cb,attempt,progress){
   var geo=navigator.geolocation,started=Date.now(),done=false,timer,watch,round=0,generation=0;
   var best=null,rejected=null,lastError='timeout',punch=!!attempt,history=[],timing={retries:history};
   var rtt=attempt&&attempt.rttMs||0;
   var server=attempt&&attempt.serverMs?attempt.serverMs+rtt/2:started;
   var budget=attempt&&typeof attempt.remainingMs==='number'?Math.max(0,Math.min(24000,attempt.remainingMs-rtt-3000)):24000;
   if(attempt&&attempt.serverMs){
     timing.clockDeltaMs=Math.round((attempt.clockReceivedMs||started)-server);
     timing.rttMs=rtt;
   }
   // Match the published policy when choosing samples. The server evaluates
   // the original timestamp, independently of these client-side estimates.
   var compensate=attempt&&attempt.clockTolerance&&rtt<=4000&&Math.abs(timing.clockDeltaMs)<=attempt.clockTolerance*1000;
   function valid(v){return typeof v==='number'&&isFinite(v);}
   function stop(){
     generation++;
     clearTimeout(timer);
     if(watch!=null){geo.clearWatch(watch);watch=null;}
   }
   function ageError(fix){
     var age=(compensate?Date.now():server+(Date.now()-started))-fix.timestamp;
     if(age>30000)return 'oldFix';
     if(age< -5000)return 'futureFix';
     return '';
   }
   function finish(reason){
     if(done)return;
     done=true;stop();
     // Never let a rejected future sample become usable just by waiting.
     var candidate=best||rejected;
     var result={locationError:reason};
     if(candidate&&reason!=='denied'&&reason!=='cancelled'){
       if(!best&&!ageError(candidate))result.locationError='futureFix';
       else result={reading:candidate};
     }
     if(punch){
       timing.rounds=round;timing.sampleMs=Math.max(0,Date.now()-started);
       result.timing=timing;
       if(attempt.clockTolerance&&attempt.clockReceivedMs)result.clockReceivedMs=attempt.clockReceivedMs;
     }else if(result.reading&&ageError(result.reading))result={locationError:'stale'};
     cb(result);
   }
   function retry(reason){
     stop();
     if(round>=3||Date.now()-started+500>=budget)return finish(reason==='malformed'?'invalid':reason);
     history.push(reason);
     timer=setTimeout(next,400);
   }
   function next(){
     if(done)return;
     var left=budget-(Date.now()-started);
     if(left<=0)return finish(lastError);
     round++;
     lastError='timeout';
     var current=++generation,duration=Math.min(8000,left);
     if(progress)progress(tr('جارٍ تحديد الموقع · المحاولة ','Getting location · try ')+round+tr(' من 3',' of 3'));
     function position(p){
       if(done||current!==generation)return;
       var coords=p&&p.coords;
       if(!coords||!valid(coords.latitude)||Math.abs(coords.latitude)>90||!valid(coords.longitude)||Math.abs(coords.longitude)>180||
         !valid(coords.accuracy)||coords.accuracy<=0||!valid(p.timestamp)||p.timestamp<=0){
         lastError='malformed';
         if(!geo.watchPosition)retry(lastError);
         return;
       }
       var fix={lat:coords.latitude,lng:coords.longitude,accuracy:coords.accuracy,timestamp:p.timestamp};
       // Use the clock estimate only to choose a fix. Never modify its timestamp.
       var badTime=ageError(fix);
       if(badTime)rejected=fix;
       else if(!best||ageError(best)||fix.accuracy<=best.accuracy)best=fix;
       lastError=badTime||'inaccurate';
       if(!badTime&&(!limit||fix.accuracy<=limit))return finish();
       if(!geo.watchPosition)retry(lastError);
       else if(badTime){
         // Allow the watch to replace a cached first callback before restarting it.
         clearTimeout(timer);
         timer=setTimeout(function(){retry(lastError);},Math.min(800,Math.max(0,budget-(Date.now()-started))));
       }
     }
     function error(e){
       if(done||current!==generation)return;
       if(e.code===1)return finish('denied');
       retry(e.code===2?'unavailable':lastError);
     }
     timer=setTimeout(function(){retry(lastError);},duration);
     var options={maximumAge:0,timeout:duration,enableHighAccuracy:true};
     try{
       if(geo.watchPosition){
         var id=geo.watchPosition(position,error,options);
         if(done||current!==generation)geo.clearWatch(id);else watch=id;
       }else geo.getCurrentPosition(position,error,options);
     }catch(e){if(current===generation)retry('unavailable');}
   }
   if(!geo)finish('unsupported');else next();
   return function(){finish('cancelled');};
 }
 var liteLabel=tr('الوضع المبسّط','Basic mode'),fullLabel=tr('الوضع الكامل','Full mode');
 function capable(){
   try{
     return !!(w.Promise&&w.Promise.allSettled&&w.fetch&&w.URLSearchParams&&w.FormData&&
       w.FormData.prototype.getAll&&Object.fromEntries&&Array.prototype.flatMap&&String.prototype.replaceAll&&
       w.Element&&w.Element.prototype.closest&&d.createElement('dialog').showModal&&
       new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Amman'}).format(new Date()));
   }catch(e){return false;}
 }
 var modern=capable(),lite=!modern||(!c.admin&&/[?&]oa_mode=lite(?:&|$)/.test(w.location.search));
 function modeLink(){
   if(c.admin||!modern)return '';
   return '<a class="oa-switch" href="'+esc(c.portal+(lite?'':(c.portal.indexOf('?')<0?'?':'&')+'oa_mode=lite'))+'">'+
     (lite?tr('فتح الوضع الكامل','Open full mode'):tr('فتح الوضع المبسّط','Open basic mode'))+'</a>';
 }
 function readiness(enroll){
   if(d.getElementById('oa-check'))return;
   var panel=d.createElement('div'),previous=d.activeElement,cancel,closed=false,limit,seq=0;
   var apple=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
   var guide=apple?tr('على آيفون، فعّل خدمات الموقع والموقع الدقيق للمتصفح، واسمح لهذا الموقع باستخدام موقعك.','On iPhone, enable Location Services and Precise Location for the browser and allow this website.'):
     tr('فعّل الموقع الدقيق واسمح للمتصفح ولهذا الموقع بالوصول إلى موقعك.','Enable precise location and allow location for both your browser and this site.');
   panel.id='oa-check';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','oa-check-title');
   panel.innerHTML='<div class="oa-sheet"><h2 id="oa-check-title">'+checkTitle+'</h2><div aria-live="polite" class="oa-checks"></div>'+
     '<p>'+tr('اختبار الموقع اختياري. لا تُرسل الإحداثيات في هذا الاختبار ولا يُسجّل حضور.','The location test is optional. It sends no coordinates and records no attendance.')+'</p>'+
     '<div class="oa-check-actions">'+btn('gps',tr('اختبار الموقع','Test location'))+btn('probe',tr('إعادة الفحص','Recheck'))+
     (enroll?btn('submit',tr('متابعة طلب الاعتماد','Continue registration')):'')+btn('close',tr('رجوع','Back'))+'</div>'+modeLink()+'</div>';
   root.appendChild(panel);
   var rows=panel.querySelector('.oa-checks'),submit=panel.querySelector('[data-phone=submit]'),gps=panel.querySelector('[data-phone=gps]');
   var labels={mode:tr('المتصفح','Browser'),connection:tr('الاتصال بالخادم','Connection'),cookie:tr('حفظ الاعتماد','Approval cookie'),clock:tr('توقيت الجهاز','Device clock'),location:tr('الموقع والدقة','Location & accuracy')};
   function row(key,value,ok){
     var el=rows.querySelector('.check-'+key);
     if(!el){el=d.createElement('div');el.className='check-'+key;rows.appendChild(el);}
     el.innerHTML='<b>'+labels[key]+'</b><span class="'+(ok===true?'good':ok===false?'bad':'')+'">'+esc(value)+'</span>';
   }
   function stop(){if(cancel){cancel();cancel=null;}}
   function revisit(){if(!d.hidden&&!closed)probe(tried);}
   var tried=false;
   if(d.addEventListener)d.addEventListener('visibilitychange',revisit);
   function close(){if(d.removeEventListener)d.removeEventListener('visibilitychange',revisit);closed=true;stop();panel.parentNode.removeChild(panel);if(previous&&previous.focus)previous.focus();}
   function probe(retest){
     var id=++seq,wait=tr('جارٍ الفحص…','Checking…'),unknown=tr('لم يُفحص','Not tested');
     stop();gps.disabled=true;
     if(submit)submit.disabled=true;
     if(embedded())row('mode',inApp,false);else row('mode',lite?liteLabel:fullLabel,true);
     row('connection',wait);row('cookie',unknown);row('clock',unknown);
     row('location',navigator.geolocation?unknown:tr('غير مدعوم','Unsupported'),navigator.geolocation?null:false);
     request(path('readiness','probe=1'),null,function(err){
       if(closed||seq!==id)return;
       if(err)return row('connection',err.message,false);
       var sent=Date.now();
       request(path('readiness','confirm=1'),null,function(error,result){
         if(closed||seq!==id)return;
         if(error)return row('connection',error.message,false);
         var received=Date.now(),drift=Math.abs((sent+received)/2-(result.serverMs||result.now*1000));
         var tolerance=result.clockTolerance||5,ok=drift<=tolerance*1000;
         var clockText=tr('فرق تقريبي ','Estimated difference ')+Math.round(drift/100)/10+tr(' ث · الحد ',' s · limit ')+tolerance+tr(' ث',' s');
         if(received-sent>4000){ok=false;clockText=tr('اتصال بطيء، أعد الفحص','Slow connection. Recheck.');}
         else if(!ok)clockText+=tr(' · فعّل الوقت التلقائي',' · Enable automatic time');
         row('connection',result.secure?'HTTPS':tr('افتح الرابط الآمن HTTPS','Use HTTPS'),result.secure);
         row('cookie',result.cookie?tr('متاح','Available'):tr('اسمح بملفات تعريف الارتباط واستخدم نافذة عادية.','Allow cookies and use a regular tab.'),result.cookie);
         row('clock',clockText,ok);
         limit=result.accuracy;
         gps.disabled=!navigator.geolocation||!result.secure;
         if(submit)submit.disabled=!result.secure||!result.cookie;
         if(!result.cookie)report('storageBlocked');
         if(retest&&!gps.disabled)gps.click();
       });
     });
   }
   panel.onclick=function(ev){
     ev.stopPropagation();
     var action=ev.target.getAttribute('data-phone');
     if(action==='close')close();
     if(action==='probe')probe();
     if(action==='submit'&&submit&&!submit.disabled){close();enroll();}
     if(action==='gps'&&!gps.disabled){
       tried=true;gps.disabled=true;row('location',tr('جارٍ تحديد الموقع…','Locating…'));
       cancel=locate(limit,function(result){
         if(closed||result.locationError==='cancelled')return;
         gps.disabled=false;
         var reading=result.reading;
         if(!reading){
           var reason=result.locationError==='futureFix'?'stale':result.locationError;
           return row('location',reason==='denied'&&!embedded()?guide:help(reason),false);
         }
         var precise=!limit||reading.accuracy<=limit;
         row('location',Math.ceil(reading.accuracy)+tr(' م',' m')+(limit?tr(' · الحد ',' · limit ')+limit+tr(' م',' m'):'')+(precise?'':' · '+guide),limit?precise:null);
       });
     }
   };
   panel.onkeydown=function(e){
     if(e.key==='Escape')close();
     if(e.key==='Tab'){
       var controls=panel.querySelectorAll('button:not(:disabled),a[href]'),first=controls[0],last=controls[controls.length-1];
       if(e.shiftKey&&d.activeElement===first){e.preventDefault();last.focus();}
       else if(!e.shiftKey&&d.activeElement===last){e.preventDefault();first.focus();}
     }
   };
   panel.querySelector('[data-phone=close]').focus();
   probe();
 }
 // Presentation only. The server selects actions, validates each attempt and supplies times.
 function notices(){
   return '<div class="oa-offline" role="status" '+(navigator.onLine===false?'':'hidden')+'>'+tr('لا يوجد اتصال. انتظر عودة الشبكة ثم سجّل بنفسك.','Offline. Reconnect and tap to punch. No punch is queued.')+'</div>'+
     (embedded()?'<div class="oa-embedded">'+inApp+btn('copy',tr('نسخ الرابط','Copy link'))+'</div>':'');
 }
 function connection(){
   if(!root.querySelectorAll)return;
   var offline=navigator.onLine===false;
   Array.prototype.forEach.call(root.querySelectorAll('.oa-offline'),function(el){el.hidden=!offline;});
   Array.prototype.forEach.call(root.querySelectorAll('[data-op=punch],[data-phone^="punch:"]'),function(el){
     if(!el.closest||!el.closest('.preview'))el.disabled=offline;
   });
 }
 w.addEventListener('offline',connection);
 w.addEventListener('online',connection);
 if(root.addEventListener)root.addEventListener('click',function(ev){
   var b=ev.target;
   if(b.getAttribute('data-phone')!=='copy')return;
   function manual(){w.prompt(tr('انسخ رابط دوامي','Copy attendance link'),c.portal);}
   if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(c.portal).then(function(){b.textContent=tr('تم النسخ','Copied');},manual);
   else manual();
 });
 // Checking permission on return does not request a position or submit a punch.
 function permissionHint(){
   if(!root.querySelector||!navigator.permissions||!navigator.permissions.query)return;
   var el=root.querySelector('.oa-permission');
   if(!el)return;
   try{
     navigator.permissions.query({name:'geolocation'}).then(function(p){
       el.textContent=p.state==='granted'?tr('إذن الموقع متاح الآن. أعد المحاولة.','Location permission is now enabled. Retry your punch.'):'';
     },function(){});
   }catch(ignore){}
 }
 if(d.addEventListener)d.addEventListener('visibilitychange',function(){if(!d.hidden)permissionHint();});
 function distance(result){
   if(result.outcome!=='outside'||!result.outsideBand)return '';
   return tr(' · البعد التقريبي عن الحدود ',' · Approx. distance beyond boundary ')+result.outsideBand+(result.outsideBand>=500?'+':'')+tr(' م',' m');
 }
 function duration(seconds){
   seconds=Math.max(0,Math.floor(seconds));
   function two(n){return (n<10?'0':'')+n;}
   return Math.floor(seconds/3600)+':'+two(Math.floor(seconds/60)%60)+':'+two(seconds%60);
 }
 function face(view,format,stageOnly){
   var r=view.day,a=r.actions[0],next=r.nextAction,step=a||next,slots=r.slots;
   var idx=step?Number(step.key.split('-')[0]):slots.length-1;
   if(!a)slots.forEach(function(slot,i){if(slot.in&&!slot.out)idx=i;});
   var s=slots[idx]||{},events=r.events||{},since=s.awaySince||(events[idx+'-exit']&&!events[idx+'-return']?events[idx+'-exit']:null),away=!!since;
   var done=slots.length&&!r.missing&&slots.every(function(x){return x.in&&x.out;});
   var confirmed=s.in&&!s.out,waiting=!a&&next&&!confirmed;
   var tone=done?'done':away?'away':confirmed?'on':waiting?'wait':'ready';
   if(stageOnly)return ' oa-'+tone;
   var title=done?tr('اكتمل الدوام','Day complete'):away?tr('في مغادرة','On break'):confirmed?tr('على رأس العمل','On duty'):
     waiting?tr('يفتح التسجيل بعد','Punch opens in'):a?tr('جاهز للتسجيل','Ready to punch'):tr('سجل اليوم','Today');
   var stamp=done?s.out:away?since:confirmed?s.in:null;
   var sub=done?tr('تم تسجيل انصرافك','Clocked out'):away?tr('تم تسجيل المغادرة','Exit recorded'):confirmed?tr('تم تسجيل حضورك','Clocked in'):'';
   var schedule=s.times?s.times.start+' – '+s.times.finish:s.start?format(s.authorizedStart||s.start)+' – '+format(s.authorizedFinish||s.finish):'';
   var value=stamp?format(stamp):waiting?duration(next.opens-view.now):format(view.now);
   return '<div class="oa-face '+tone+'"><span class="oa-chip">'+(stamp?'✓ ':'')+title+'</span>'+
    (stamp?'<bdi class="oa-big" dir="ltr">'+esc(value)+'</bdi><div>'+sub+'</div>':
    waiting?'<bdi class="oa-big" dir="ltr" data-opens="'+Number(next.opens)+'">'+value+'</bdi>':'')+
    (schedule?'<div class="oa-schedule">'+tr('المقرر ','Scheduled ')+'<bdi dir="ltr">'+esc(schedule)+'</bdi></div>':'')+'</div>';
 }
 function waiting(text){
   var host=root.querySelector&&root.querySelector('.oa-stage');
   if(!host)return function(){};
   var panel=d.createElement('div');
   panel.className='oa-progress';
   panel.setAttribute('role','status');
   panel.textContent=text;
   host.appendChild(panel);
   return function(){if(panel.parentNode)panel.parentNode.removeChild(panel);};
 }
 function verifyPunch(data,cb){
   var done=waiting(data.locationError==='cancelled'?tr('جارٍ إلغاء المحاولة…','Cancelling attempt…'):
     tr('بانتظار تأكيد التسجيل من الخادم…','Waiting for server confirmation…'));
   request('verify',data,function(err,result){done();cb(err,result);});
 }
 function acquire(attempt,cb){
   var host=root.querySelector&&root.querySelector('.oa-stage');
   if(!host)return locate(attempt.accuracy,cb,attempt);
   var panel=d.createElement('div'),started=Date.now();
   panel.className='oa-progress';
   panel.innerHTML='<b role="status"></b><bdi dir="ltr"></bdi>'+btn('stop',tr('إلغاء المحاولة','Cancel attempt'));
   host.appendChild(panel);
   var seconds=panel.querySelector('bdi'),stop=panel.querySelector('button');
   function tick(){seconds.textContent=duration((Date.now()-started)/1000);}
   tick();
   var timer=w.setInterval(tick,1000);
   var cancel=locate(attempt.accuracy,function(data){
     w.clearInterval(timer);host.removeChild(panel);cb(data);
   },attempt,function(text){panel.querySelector('b').textContent=text;});
   stop.onclick=function(){if(cancel)cancel();};
 }
 function earlySheet(message,proceed,permission){
   if(!d.createElement||!d.createElement('dialog').showModal){
     if(w.confirm(message))proceed();
     return;
   }
   var sheet=d.createElement('dialog'),timer;
   sheet.className='oa-early';
   sheet.innerHTML='<h2>'+tr('انصراف مبكر','Early clock-out')+'</h2><p>'+esc(message)+'</p>'+
     '<button type="button" class="oa-hold">'+tr('اضغط مطولاً للتأكيد · 1.2 ثانية','Hold to confirm · 1.2 seconds')+'</button>'+
     btn('back',tr('العودة','Go back'))+(permission?btn('leave',tr('طلب مغادرة','Request permission')):'')+
     btn('confirm',tr('تأكيد الانصراف دون ضغط مطوّل','Confirm early clock-out without holding'));
   root.appendChild(sheet);
   var hold=sheet.querySelector('.oa-hold');
   function stop(){clearTimeout(timer);hold.classList.remove('holding');}
   function close(){stop();sheet.close();sheet.remove();}
   function confirmOut(){if(sheet.open){close();proceed();}}
   hold.onpointerdown=function(e){if(e.button!==0)return;stop();hold.classList.add('holding');timer=setTimeout(confirmOut,1200);};
   hold.onpointerleave=hold.onpointerup=hold.onpointercancel=stop;
   hold.onclick=function(e){if(e.detail===0)confirmOut();};
   function interrupt(){if(d.hidden)stop();}
   d.addEventListener('visibilitychange',interrupt);
   if(!w.PointerEvent)hold.hidden=true;
   sheet.oncancel=stop;sheet.onclose=function(){d.removeEventListener('visibilitychange',interrupt);stop();sheet.remove();};
   sheet.querySelector('[data-phone=back]').onclick=close;
   sheet.querySelector('[data-phone=confirm]').onclick=confirmOut;
   if(permission)sheet.querySelector('[data-phone=leave]').onclick=function(){close();permission();};
   sheet.showModal();sheet.querySelector('[data-phone=back]').focus();
 }
 w.oaPhone={verifyPunch:verifyPunch,permissionHint:permissionHint,notices:notices,connection:connection,face:face,duration:duration,distance:distance,acquire:acquire,earlySheet:earlySheet,approvalTip:approvalTip,help:help,early:early,report:report,request:request,locate:locate,readiness:readiness,modeLink:modeLink};
 function basic(){
   lite=true;
   var state,busy=false,failure,notice='',bad=false;
   var names={'in':tr('تسجيل الحضور','Clock in'),out:tr('تسجيل الانصراف','Clock out'),exit:tr('تسجيل المغادرة','Leave'), 'return':tr('تسجيل العودة','Return')};
   root.className='oa-basic';
   function label(a){
     return a.gps?names[a.key.split('-')[1].replace(/\d$/,'')]:a.key.split('-')[1]==='in'?tr('الصعود للحافلة','Board bus'):tr('الوصول للمنزل','Arrive home');
   }
   function localTime(stamp){
     // Lite mode receives Amman wall-clock labels for recorded punches.
     var slots=state.day.slots;
     for(var i=0;i<slots.length;i++){
       if(stamp&&stamp===slots[i].in)return slots[i].times.in;
       if(stamp&&stamp===slots[i].out)return slots[i].times.out;
     }
     return stamp?new Date((stamp+(state.day.offset||0))*1000).toISOString().slice(11,16):'';
   }
   function stampTime(stamp){
     if(!stamp)return '—';
     var seconds=(Math.floor(stamp)+(state.day.offset||0)+86400)%86400;
     function two(n){return ('0'+Math.floor(n)).slice(-2);}
     return two(seconds/3600)+':'+two(seconds/60%60)+':'+two(seconds%60);
   }
   function render(){
     var html='<header><b>'+tr('دوامي','Attendance')+'</b><small>'+liteLabel+'</small></header><div class="body">';
     html+=notices();
     if(notice)html+='<div role="status" class="'+(bad?'oa-failed':notice.indexOf('✓ ')===0?'sr':'oa-confirm')+'">'+esc(notice)+'</div>';
     if(state&&state.day){
       var r=state.day,a=r.actions[0];
       html+='<div class="line"><b>'+esc(state.person.name)+'</b><bdi>'+esc(r.d)+'</bdi></div>';
       var active=state.eligible&&state.device==='approved'&&!r.conflict&&!r.leave&&r.slots.length;
       html+='<section class="oa-stage'+(active?' hero oa-main'+face(state,localTime,true):'')+'">'+(active?face(state,localTime):'');
       html+='<div class="lite-clock">'+tr('ساعة الختم','Punch clock')+'<time dir="ltr">'+stampTime(state.now)+'</time></div>';
       if(!state.eligible)html+=tr('التسجيل غير مفعّل','Attendance disabled');
       else if(state.device==='pending'){
         html+='<b>'+tr('رمز المطابقة','Matching code')+'</b><div class="oa-code" dir="ltr">'+esc(state.code)+'</div>'+
           tr('طلب رقم ','Request #')+esc(state.browserRef)+' · '+approvalTip(state);
       }else if(state.device==='suspended')html+=tr('المتصفح موقوف. راجع المسؤول.','Suspended. Contact your administrator.');
       else if(state.device!=='approved'){
         if(state.otherApproved)html+='<p>'+tr('يوجد متصفح معتمد. افتح المتصفح الأصلي قبل طلب اعتماد جديد.','An approved browser exists. Try the original browser first.')+'</p>';
         html+=btn('register',tr('طلب اعتماد هذا المتصفح','Register this browser'));
       }else if(r.conflict)html+=tr('تعارض التكليف. راجع المسؤول.','Schedule conflict. Contact your administrator.');
       else if(a){
         html+=btn('punch:0',failure&&a.key===failure.key?tr('إعادة المحاولة · ','Retry · ')+label(a):label(a));
         if(a.earlyUntil>state.now)html+=tr('الانصراف الآن مبكر','Leaving now is early');
         if(a.gps&&/-out$/.test(a.key))r.actions.forEach(function(other,i){
           if(other.gps&&other.key===a.key.replace(/-out$/,'-in'))html+=btn('punch:'+i,label(other));
         });
       }else if(!r.leave&&r.slots.length&&r.slots.every(function(s){return s.in&&s.out;})){
         if(r.missing)html+=tr('تسجيل غير مكتمل','Incomplete punches');
       }else if(r.status==='holiday')html+=tr('عطلة · ','Holiday · ')+esc(r.calendar.name);
       else if(r.status==='rest')html+=tr('راحة أسبوعية','Weekly rest');
       else if(r.status==='inactive')html+=tr('خارج فترة الخدمة','Outside employment period');
       else if(r.status==='gap')html+=tr('لا يوجد جدول. راجع الإدارة.','No schedule. Contact HR.');
       else html+=r.leave?tr('إجازة','On leave'):tr('لا يوجد تسجيل متاح الآن','No punch available now');
       html+='</section>';
       if(failure)html+='<section>'+(failure.denied?'<div class="oa-permission" role="status"></div>':'')+btn('correct',tr('طلب تصحيح','Request correction'))+'</section>';
       r.slots.forEach(function(s,i){
         html+='<section><b>'+tr('الفترة ','Shift ')+(i+1)+'</b><div class="oa-pair">';
         ['in','out'].forEach(function(k){
           html+='<div class="oa-stamp '+k+(s[k]?' recorded':'')+'">'+names[k]+'<bdi dir="ltr">'+esc(s.times[k]||'— : —')+'</bdi></div>';
         });
         html+='</div>';
         var seconds=r.durations&&r.durations[i],away=s.awaySince||(r.events&&r.events[i+'-exit']&&!r.events[i+'-return']);
         (s.breaks||[{exit:r.events&&r.events[i+'-exit'],'return':r.events&&r.events[i+'-return']}]).forEach(function(x){
           if(x.exit)html+='<p>'+names.exit+' '+localTime(x.exit)+' · '+names['return']+' '+(localTime(x['return'])||'—')+'</p>';
         });
         if(seconds!=null&&!r.conflict)html+='<div class="line oa-duration">'+tr('وقت العمل','Time worked')+'<bdi dir="ltr" '+(!s.out&&!away?'data-start="'+(state.now-seconds)+'"':'')+'>'+duration(seconds)+'</bdi></div>';
         html+='<p>'+tr('الدوام المقرر ','Scheduled ' )+'<bdi dir="ltr">'+esc(s.times.start)+' – '+esc(s.times.finish)+'</bdi></p></section>';
       });
       html+=btn('check',checkTitle);
     }else if(state)html+='<p>'+tr('يلزم حساب موظف نشط','An active staff account is required')+'</p>';
     root.innerHTML=html+btn('refresh',state?tr('تحديث السجل','Refresh records'):retry)+modeLink()+'<a href="'+esc(c.logout)+'">'+tr('تسجيل الخروج','Sign out')+'</a></div>';
     root.removeAttribute('aria-busy');busy=false;connection();
   }
   function start(text){busy=true;root.setAttribute('aria-busy','true');root.innerHTML='<section role="status">'+esc(text)+'</section>';}
   function fail(err){
     if(err.recorded)return load(err.message);
     notice=err.message;bad=true;
     if(err.status===403||err.status===409){state=null;failure=null;}
     render();
   }
   function load(message,enrolled){
     start(tr('جارٍ التحديث…','Refreshing…'));
     request(path('state','lite=1'),null,function(err,result){
       if(err){if(message)err.message=message+' · '+err.message;return fail(err);}
       loaded=Date.now();state=result;failure=null;
       bad=!!(enrolled&&state.device==='unknown');
       if(bad)report('cookieMissing');
       notice=bad?tr('تعذر حفظ الاعتماد. افتح نافذة عادية واسمح بملفات تعريف الارتباط.','Approval cookie missing. Use a regular tab and allow cookies.'):message||'';
       render();
     });
   }
   function register(){
     start(tr('جارٍ إرسال الطلب…','Registering…'));
     request('enroll',{},function(err){if(err)return fail(err);load('',true);});
   }
   function punch(a,confirmed){
     if(!a||navigator.onLine===false)return connection();
     var now=state.now+(Date.now()-loaded)/1000;
     if(!confirmed&&a.earlyUntil>now)return earlySheet(early(a,state.day.slots[a.key.split('-')[0]],now),function(){punch(a,true);});
     busy=true;root.setAttribute('aria-busy','true');
     request('begin',{key:a.key,day:state.day.d,interface:'lite'},function(err,attempt){
       if(err)return fail(err);
       function verify(data){
         data.token=attempt.token;
         verifyPunch(data,function(error,result){
           if(error)return fail(error);
           if(result.outcome==='inside'||result.outcome==='escort'){
             try{if(navigator.vibrate)navigator.vibrate(60);}catch(ignore){}
             return load('✓ '+label(a));
           }
           if(result.outcome==='cancelled'){notice=tr('أُلغيت المحاولة ولم يُسجّل الدوام','Attempt cancelled. No punch recorded.');bad=true;return render();}
           var first=failure&&failure.key===a.key&&failure.day===state.day.d?failure.ref:result.ref;
           failure={key:a.key,ref:first,denied:result.outcome==='denied',at:Date.now(),day:state.day.d};bad=true;
           notice=tr('لم يتم التسجيل. ','Punch failed. ')+help(result.outcome,data.reading&&data.reading.accuracy,attempt.accuracy,result.detail)+distance(result)+' · '+tr('محاولة رقم ','Attempt #')+result.ref+(first!==result.ref?tr(' · أول محاولة رقم ',' · First attempt #')+first:'');
           render();
         });
       }
       if(attempt.gps)acquire(attempt,verify);else verify({});
     });
   }
   var loaded=Date.now();
   root.onclick=function(ev){
     if(busy)return;
     var action=ev.target.getAttribute('data-phone');
     if(!action)return;
     if(action==='refresh'){if(!state)w.location.reload();else load();}
     if(action==='register')readiness(register);
     if(action==='check')readiness();
     if(action.indexOf('punch:')===0)punch(state.day.actions[Number(action.split(':')[1])]);
     if(action==='correct'&&failure){
       var reason=w.prompt(tr('سبب التصحيح','Reason for correction'));
       if(!reason)return;
       var parts=failure.key.split('-');
       start(tr('جارٍ الإرسال…','Sending…'));
       request('request',{type:'correction',day:state.day.d,slot:Number(parts[0]),movement:parts[1],ref:failure.ref,clock:'00:00',reason:reason},
         function(err){if(err)return fail(err);load(tr('تم إرسال طلب التصحيح','Correction submitted'));});
     }
   };
   w.addEventListener('online',function(){if(!busy&&!state)load();else resume();});
   w.setInterval(function(){
     if(!busy&&!d.hidden&&navigator.onLine!==false&&state&&state.device==='pending'&&!d.getElementById('oa-check'))load();
   },30000);
   // A phone can keep this tab open overnight. Refresh the day, action and nonce on return,
   // but keep a recent failure and its correction button visible.
   w.setInterval(function(){
     if(!state||!state.day||busy||d.hidden||!root.querySelector||d.getElementById('oa-check')||root.querySelector('dialog'))return;
     var now=state.now+Math.floor((Date.now()-loaded)/1000);
     var clock=root.querySelector('time'),counter=root.querySelector('[data-opens]'),live=root.querySelector('[data-start]');
     if(clock)clock.textContent=stampTime(now);
     if(live)live.textContent=duration(now-Number(live.getAttribute('data-start')));
     if(counter){
       var left=Number(counter.getAttribute('data-opens'))-now;
       counter.textContent=duration(left);
       if(left<=0&&navigator.onLine!==false)load();
     }
   },1000);
   function resume(){
     if(!state||busy||navigator.onLine===false||d.hidden||d.getElementById('oa-check')||(root.querySelector&&root.querySelector('dialog'))||(failure&&Date.now()-failure.at<600000))return;
     load();
   }
   if(d.addEventListener)d.addEventListener('visibilitychange',resume);
   w.addEventListener('pageshow',function(e){if(e.persisted)resume();});
   load();
 }
 if(lite)return basic();
 var script=d.createElement('script');
 script.src=c.full;
 script.onload=script.onerror=function(){if(!w.oaPhone.started)basic();};
 d.head.appendChild(script);
})(window,document,oaPortal);

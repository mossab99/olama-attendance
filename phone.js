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
 // No URLs, raw user agents, coordinates or verification secrets in diagnostics.
 var owner,dayKey,activeKey,opened=false,flushing=false,queue=[];
 function describe(data){
   var ua=navigator.userAgent||'';
   data.os=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1)?'iOS':/Android/.test(ua)?'Android':'Other';
   data.agent=/Edg/.test(ua)?'Edge':/SamsungBrowser/.test(ua)?'Samsung':/Firefox|FxiOS/.test(ua)?'Firefox':/Chrome|CriOS/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'Other';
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
 function help(reason,accuracy,limit){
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
   if(name==='begin')activeKey=data.key;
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
 function locate(limit,cb){
   var geo=navigator.geolocation,best,watch,done=false;
   if(!geo){cb({locationError:'unsupported'});return;}
   var timer=setTimeout(function(){finish('timeout');},18000);
   function finish(reason){
     if(done)return;
     done=true;clearTimeout(timer);
     if(watch!=null)geo.clearWatch(watch);
     cb(best?{reading:best}:{locationError:reason});
   }
   function position(p){
     var a=p.coords.accuracy;
     if(a>0&&(!best||a<best.accuracy))best={lat:p.coords.latitude,lng:p.coords.longitude,accuracy:a,timestamp:p.timestamp};
     if(best&&(!limit||best.accuracy<=limit||!geo.watchPosition))finish();
   }
   function error(e){finish(({1:'denied',2:'unavailable',3:'timeout'})[e.code]||'unavailable');}
   var options={maximumAge:0,timeout:18000,enableHighAccuracy:true};
   try{
     if(geo.watchPosition){
       watch=geo.watchPosition(position,error,options);
       if(done)geo.clearWatch(watch);
     }else geo.getCurrentPosition(position,error,options);
   }catch(e){finish('unavailable');}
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
   function close(){closed=true;stop();panel.parentNode.removeChild(panel);if(previous&&previous.focus)previous.focus();}
   function probe(){
     var id=++seq,wait=tr('جارٍ الفحص…','Checking…'),unknown=tr('لم يُفحص','Not tested');
     stop();gps.disabled=true;
     if(submit)submit.disabled=true;
     row('mode',lite?liteLabel:fullLabel,true);row('connection',wait);row('cookie',unknown);row('clock',unknown);
     row('location',navigator.geolocation?unknown:tr('غير مدعوم','Unsupported'),navigator.geolocation?null:false);
     request(path('readiness','probe=1'),null,function(err){
       if(closed||seq!==id)return;
       if(err)return row('connection',err.message,false);
       var sent=Date.now();
       request(path('readiness','confirm=1'),null,function(error,result){
         if(closed||seq!==id)return;
         if(error)return row('connection',error.message,false);
         var drift=Math.abs((sent+Date.now())/2-result.now*1000),ok=drift<5000;
         row('connection',result.secure?'HTTPS':tr('افتح الرابط الآمن HTTPS','Use HTTPS'),result.secure);
         row('cookie',result.cookie?tr('متاح','Available'):tr('اسمح بملفات تعريف الارتباط واستخدم نافذة عادية.','Allow cookies and use a regular tab.'),result.cookie);
         row('clock',ok?tr('متزامن','In sync'):tr('تحقق من ضبط الوقت تلقائياً','Check automatic date and time'),ok);
         limit=result.accuracy;
         gps.disabled=!navigator.geolocation||!result.secure;
         if(submit)submit.disabled=!result.secure||!result.cookie;
         if(!result.cookie)report('storageBlocked');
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
       gps.disabled=true;row('location',tr('جارٍ تحديد الموقع…','Locating…'));
       cancel=locate(limit,function(result){
         if(closed||result.locationError==='cancelled')return;
         gps.disabled=false;
         var reading=result.reading;
         if(!reading)return row('location',result.locationError==='timeout'?tr('انتهت المهلة. أعد المحاولة في مكان مكشوف.','Timed out. Retry in an open area.'):guide,false);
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
 w.oaPhone={approvalTip:approvalTip,help:help,early:early,report:report,request:request,locate:locate,readiness:readiness,modeLink:modeLink};
 function basic(){
   lite=true;
   var state,busy=false,failure,notice='',bad=false;
   var names={'in':tr('تسجيل الحضور','Clock in'),out:tr('تسجيل الانصراف','Clock out'),exit:tr('تسجيل المغادرة','Leave'), 'return':tr('تسجيل العودة','Return')};
   root.className='oa-basic';
   function label(a){
     return a.gps?names[a.key.split('-')[1]]:a.key.split('-')[1]==='in'?tr('الصعود للحافلة','Board bus'):tr('الوصول للمنزل','Arrive home');
   }
   function render(){
     var html='<header><b>'+tr('دوامي','Attendance')+'</b><small>'+liteLabel+'</small></header><div class="body">';
     if(notice)html+='<div role="status" class="'+(bad?'oa-failed':'oa-confirm')+'">'+esc(notice)+'</div>';
     if(state&&state.day){
       var r=state.day,a=r.actions[0];
       html+='<div class="line"><b>'+esc(state.person.name)+'</b><bdi>'+esc(r.d)+'</bdi></div><section>';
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
         var current=r.slots[a.key.split('-')[0]];
         if(current&&current.in&&/-out$/.test(a.key))html+='<p>'+tr('تم تسجيل حضورك الساعة ','Clocked in at ')+esc(current.times['in'])+tr('. لا حاجة لإعادة تسجيل الحضور.','. No need to clock in again.')+'</p>';
         html+=btn('punch:0',label(a));
         if(a.gps&&/-out$/.test(a.key))r.actions.forEach(function(other,i){
           if(other.gps&&other.key===a.key.replace(/-out$/,'-in'))html+=btn('punch:'+i,label(other));
         });
       }else if(!r.leave&&r.slots.length&&r.slots.every(function(s){return s.in&&s.out;})){
         html+=tr('اكتمل دوامك. تم تسجيل الانصراف الساعة ','Day complete. Clocked out at ')+esc(r.slots[r.slots.length-1].times.out);
       }else html+=r.leave?tr('إجازة','On leave'):tr('لا يوجد تسجيل متاح الآن','No punch available now');
       html+='</section>';
       if(failure)html+='<section>'+btn('correct',tr('طلب تصحيح','Request correction'))+'</section>';
       r.slots.forEach(function(s,i){
         html+='<section><b>'+tr('الفترة ','Shift ')+(i+1)+'</b><div class="oa-pair">';
         ['in','out'].forEach(function(k){
           html+='<div class="oa-stamp '+k+(s[k]?' recorded':'')+'">'+names[k]+'<bdi dir="ltr">'+esc(s.times[k]||'— : —')+'</bdi></div>';
         });
         html+='</div><p>'+tr('الدوام المقرر ','Scheduled ' )+'<bdi dir="ltr">'+esc(s.times.start)+' – '+esc(s.times.finish)+'</bdi></p></section>';
       });
       html+=btn('check',checkTitle);
     }else if(state)html+='<p>'+tr('يلزم حساب موظف نشط','An active staff account is required')+'</p>';
     root.innerHTML=html+btn('refresh',state?tr('تحديث السجل','Refresh records'):retry)+modeLink()+'<a href="'+esc(c.logout)+'">'+tr('تسجيل الخروج','Sign out')+'</a></div>';
     root.removeAttribute('aria-busy');busy=false;
   }
   function start(text){busy=true;root.setAttribute('aria-busy','true');root.innerHTML='<section role="status">'+esc(text)+'</section>';}
   function fail(err){
     if(err.recorded)return load(err.message);
     notice=err.message;bad=true;
     if(!err.status||err.status===403||err.status===409){state=null;failure=null;}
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
   function punch(a){
     if(a.earlyUntil>state.now+(Date.now()-loaded)/1000&&!w.confirm(early(a,state.day.slots[a.key.split('-')[0]],state.now+(Date.now()-loaded)/1000)))return;
     start(tr('جارٍ التحقق…','Checking…'));
     request('begin',{key:a.key,day:state.day.d,interface:'lite'},function(err,attempt){
       if(err)return fail(err);
       function verify(data){
         data.token=attempt.token;
         request('verify',data,function(error,result){
           if(error)return fail(error);
           if(result.outcome==='inside'||result.outcome==='escort')return load('✓ '+label(a));
           failure={key:a.key,ref:result.ref};bad=true;
           notice=tr('لم يتم التسجيل. ','Punch failed. ')+help(result.outcome,data.reading&&data.reading.accuracy,attempt.accuracy)+' · '+tr('محاولة رقم ','Attempt #')+result.ref;
           render();
         });
       }
       if(attempt.gps)locate(attempt.accuracy,verify);else verify({});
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
   w.addEventListener('online',function(){if(!busy&&!state)load();});
   w.setInterval(function(){
     if(!busy&&!d.hidden&&state&&state.device==='pending'&&!d.getElementById('oa-check'))load();
   },30000);
   w.addEventListener('pageshow',function(e){if(e.persisted&&!busy&&!d.getElementById('oa-check'))load();});
   load();
 }
 if(lite)return basic();
 var script=d.createElement('script');
 script.src=c.full;
 script.onload=script.onerror=function(){if(!w.oaPhone.started)basic();};
 d.head.appendChild(script);
})(window,document,oaPortal);

const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const loader=require('node:fs').readFileSync(__dirname+'/../phone.js','utf8');
const source=['employee','portal'].map(file=>require('node:fs').readFileSync(__dirname+'/../'+file+'.js','utf8')).join('\n');

async function simulate(device,geo,gps=true,day=null,attempt={},language="en"){
 const feedback={},noop=()=>{},root={setAttribute:noop,removeAttribute:noop,querySelector:selector=>selector==="#oa-punch-feedback"?feedback:null};
 const context={document:{getElementById:()=>root,addEventListener:noop},window:{addEventListener:noop},
  navigator:{geolocation:geo},oaPortal:{url:'/',language,portal:'/dawami/'},URLSearchParams,setInterval:noop,setTimeout:(f,ms)=>ms===400?queueMicrotask(f):setTimeout(f,ms),clearTimeout,
  alert:msg=>{context.message=msg;},confirm:msg=>{context.message=msg;return false;},
  fetch:async(path,options)=>{
   let result;
   if(path.startsWith('/state'))result={person:{name:'test'},now:1800000000,caps:['self'],eligible:true,device,otherApproved:true,
    day:day||{slots:[{start:1799999999,finish:1800003600}],missing:1,actions:[{key:'0-in',gps}]}};
   else if(path==='/begin'){context.begins=(context.begins||0)+1;result={token:'fixture',gps,accuracy:35,...attempt};}
   else if(path==='/verify'){
    context.verifies=(context.verifies||0)+1;context.sent=JSON.parse(options.body);
    result={ref:123,outcome:context.sent.locationError||(gps?'inside':'escort')};
   }else throw Error(path);
   return {ok:true,json:async()=>result};
  }};
 Object.assign(context.window,{Promise,fetch:context.fetch,URLSearchParams,FormData,Element:class{closest(){}},location:{search:''}});
 Object.assign(context.document,{createElement:()=>({showModal:noop}),head:{appendChild:noop}});
 context.XMLHttpRequest=class{
   open(method,path){this.path=path;}
   setRequestHeader(){}
   async send(body){
     const response=await context.fetch(this.path,{body});
     this.status=200;this.responseText=JSON.stringify(await response.json());this.onload();
   }
 };
 Object.assign(context.window,{JSON,XMLHttpRequest:context.XMLHttpRequest});
 vm.runInNewContext('delete Array.prototype.at;\n'+loader+'\n'+source,context);
 const flush=()=>new Promise(r=>setImmediate(r));
 await flush();
 if(device==='approved'&&!day){
  assert.match(root.innerHTML,/data-op="punch"/);
  root.onclick({target:{closest:()=>({dataset:{op:'punch',value:''}})}});
  await flush();
 }
 return {...context,html:root.innerHTML,message:feedback.innerHTML};
}
test('missing cookie warns about existing approval',async()=>{
 const result=await simulate('unknown');
 assert.match(result.html,/already has an approved browser/);
 assert.doesNotMatch(result.html,/data-op="punch"/);
});
test('wait for sufficient accuracy and stop watching',async()=>{
 let cleared;
 const result=await simulate('approved',{
  watchPosition(ok){queueMicrotask(()=>{for(const accuracy of [120,12])ok({coords:{latitude:0,longitude:0,accuracy},timestamp:Date.now()});});return 41;},
  clearWatch(id){cleared=id;}
 });
 assert.equal(cleared,41);
 assert.equal(result.sent.reading.accuracy,12);
});
for(const [code,reason] of [[1,'denied'],[2,'unavailable'],[3,'timeout']]){
 test(reason+' shows matching attempt number',async()=>{
  const result=await simulate('approved',{getCurrentPosition(ok,fail){fail({code});}});
  assert.equal(result.sent.token,'fixture');
  assert.equal(result.sent.locationError,reason);
  assert.equal(result.sent.timing.rounds,code===1?1:3);
  assert.equal(result.sent.timing.retries.length,code===1?0:2);
  assert.equal(result.begins,1);assert.equal(result.verifies,1);
  assert.match(result.message,/Attempt #123/);
  assert.match(result.message,/failedCorrection/);
 });
}
test('escort skips location',async()=>{
 const result=await simulate('approved',undefined,false);
 assert.deepEqual(result.sent,{token:'fixture'});
});
const now=1800000000;
const viewDay=(slots,events={})=>simulate('approved',null,true,{slots,events,actions:[],missing:1});
test('split shifts preserve recorded times, exclude a break and separate scheduled hours',async()=>{
 const {html}=await viewDay([{in:now-7200,out:now-3600,finish:now-3600},{in:now-900,finish:now+900}],
  {'0-exit':now-6900,'0-return':now-6300});
 assert.equal((html.match(/class="oa-punches"/g)||[]).length,2);
 assert.match(html,/0:50:00/);
 assert.match(html,/data-work-start="1799999100">0:15:00/);
 assert.ok(html.indexOf('oa-punches')<html.indexOf('Scheduled hours'));
});
test('open break freezes duration until return',async()=>{
 const {html}=await viewDay([{in:now-3600,finish:now+900}],{'0-exit':now-600});
 assert.match(html,/On break/);
 assert.match(html,/0:50:00/);
 assert.doesNotMatch(html,/data-work-start/);
});
test('missing clock-in never invents hours or a completed shift',async()=>{
 const {html}=await viewDay([{out:now-60,finish:now-60}]);
 assert.match(html,/Incomplete punches/);
 assert.doesNotMatch(html,/oa-duration|data-work-start/);
});

function basicBrowser(responses){
 const requests=[],root={setAttribute(){},removeAttribute(){}};
 class XHR{
  open(method,url){this.method=method;this.url=url;}
  setRequestHeader(){}
  send(body){
   requests.push({method:this.method,url:this.url,body});
   const response=responses.shift();
   if(response==='offline')return this.onerror();
   this.status=response[0];
   this.responseText=typeof response[1]==='string'?response[1]:JSON.stringify(response[1]);
   this.onload();
  }
 }
 const context={window:{JSON,XMLHttpRequest:XHR,addEventListener(){},setInterval(){},location:{search:''}},
  document:{getElementById:()=>root},XMLHttpRequest:XHR,navigator:{},setTimeout:fn=>fn(),clearTimeout() {},
  oaPortal:{url:'/api/',language:'en',portal:'/',logout:'/exit',renew:'/wp-ajax?refresh',nonce:'stale'}};
 vm.runInNewContext(loader,context);
 return {root,requests,phone:context.window.oaPhone};
}
const legacyState={person:{name:'test'},device:'approved',eligible:true,day:{d:'2026-12-30',
 actions:[{key:'0-in',gps:true}],slots:[{times:{start:'07:30',finish:'14:30'}}]}};
test('no Promise or fetch selects basic mode and requests reduced data',()=>{
 const {root,requests}=basicBrowser([[200,legacyState]]);
 assert.match(requests[0].url,/state\?lite=1/);
 assert.match(root.innerHTML,/Basic mode/);
 assert.match(root.innerHTML,/07:30/);
 assert.match(root.innerHTML,/Clock in/);
});
test('read retries once after WordPress nonce renewal',()=>{
 const {root,requests}=basicBrowser([[403,{code:'rest_cookie_invalid_nonce'}],[200,'abcdefghij'],[200,legacyState]]);
 assert.equal(requests.length,3);
 assert.match(requests[1].url,/wp-ajax/);
 assert.match(root.innerHTML,/Clock in/);
});
test('only repeat verification with the identical token, never replay enrollment or begin',()=>{
 for(const op of ['verify','begin','enroll']){
  const {phone,requests}=basicBrowser([[200,legacyState],'offline',[200,{outcome:'inside'}]]);
  let completed=false;
  phone.request(op,{token:'fixture'},(err,value)=>{
   completed=true;
   if(op==='verify')assert.equal(value.outcome,'inside');else assert.ok(err);
  });
  assert.ok(completed);
  assert.equal(requests.length,op==='verify'?3:2);
  if(op==='verify')assert.equal(requests[1].body,requests[2].body);
 }
});

test('guidance uses the actual accuracy, configured limit and time remaining',()=>{
 const {phone}=basicBrowser([[200,legacyState]]);
 assert.match(phone.help('inaccurate',84.6,35),/85 m, limit 35 m/);
 assert.match(phone.early({}, {finish:now+8100},now),/2:15/);
 assert.match(phone.approvalTip({approvalIssue:'codeMismatch'}),/did not match/);
});
test('a stale repeated punch is returned as already recorded',()=>{
 const {phone}=basicBrowser([[200,legacyState],[409,{message:'Already clocked in at 07:23',data:{recorded:true}}]]);
 phone.request('begin',{key:'0-in'},err=>{
   assert.equal(err.recorded,true);
   assert.match(err.message,/07:23/);
 });
});
test('offline queue excludes secrets and is discarded on account switch',()=>{
 const person={name:'test',uid:3},next={name:'other',uid:4};
 const {phone,requests}=basicBrowser([[200,{...legacyState,person}],[200,{}],[200,{}],'offline','offline',
   [200,{...legacyState,person:next}],[200,{}]]);
 phone.request('begin',{key:'0-in'},()=>{});
 phone.request('verify',{token:'secret',reading:{lat:1,lng:2}},()=>{});
 phone.request('state?lite=1',null,()=>{});
 const diagnostics=requests.filter(r=>r.url==='/api/diagnostic').map(r=>JSON.parse(r.body));
 assert.deepEqual(diagnostics.map(d=>d.owner),[3,4]);
 assert.doesNotMatch(JSON.stringify(diagnostics),/secret|lat|lng|network/);
});
test('interruption synchronizes as a report without replaying the punch',()=>{
 const state={...legacyState,person:{name:'test',uid:3}};
 const {phone,requests}=basicBrowser([[200,state],[200,{}],[200,{}],'offline','offline',[200,state],[200,{}]]);
 phone.request('begin',{key:'0-in'},()=>{});
 phone.request('verify',{token:'secret',reading:{lat:1,lng:2}},()=>{});
 phone.request('state?lite=1',null,()=>{});
 const last=requests[requests.length-1];
 assert.equal(last.url,'/api/diagnostic');
 assert.equal(JSON.parse(last.body).reason,'network');
 assert.doesNotMatch(last.body,/secret|lat|lng/);
 assert.equal(requests.filter(r=>r.url==='/api/begin').length,1);
});

function fix(timestamp,accuracy=5){
 return {timestamp,coords:{latitude:0,longitude:0,accuracy}};
}
test('an old precise GPS sample cannot displace a new usable reading',async()=>{
 const now=Date.now();
 const result=await simulate('approved',{watchPosition(ok){
   queueMicrotask(()=>{ok(fix(now-45000,1));ok(fix(now,27));});return 5;
 },clearWatch(){}},true,null,{serverMs:now,remainingMs:59000});
 assert.equal(result.sent.reading.timestamp,now);
 assert.equal(result.sent.reading.accuracy,27);
 assert.equal(result.sent.timing.rounds,1);
});
test('stale then inaccurate then fresh samples use one begin and one verification',async()=>{
 const now=Date.now(),samples=[fix(now-60000),fix(now,80),fix(now,12)];
 const result=await simulate('approved',{getCurrentPosition(ok){ok(samples.shift());}},true,null,{serverMs:now,remainingMs:59000});
 assert.equal(result.begins,1);assert.equal(result.verifies,1);
 assert.equal(result.sent.reading.timestamp,now);
 assert.deepEqual(result.sent.timing.retries,['oldFix','inaccurate']);
 assert.equal(result.sent.timing.rounds,3);
});
test('clock offset is diagnostic only and never rewrites the raw timestamp',async()=>{
 const now=Date.now();
 const result=await simulate('approved',{getCurrentPosition(ok){ok(fix(now));}},true,null,{serverMs:now-15000,remainingMs:60000});
 assert.equal(result.sent.reading.timestamp,now);
 assert.ok(result.sent.timing.clockDeltaMs>=14900);
 assert.deepEqual(result.sent.timing.retries,['futureFix','futureFix']);
});
test('permission denial after a weak reading discards coordinates and stops retries',async()=>{
 let calls=0;
 const result=await simulate('approved',{getCurrentPosition(ok,fail){if(++calls===1)ok(fix(Date.now(),80));else fail({code:1});}});
 assert.equal(calls,2);assert.equal(result.sent.locationError,'denied');assert.equal(result.sent.reading,undefined);
});
test('a short remaining attempt cannot start another acquisition round',async()=>{
 let calls=0;
 const result=await simulate('approved',{getCurrentPosition(ok,fail){calls++;fail({code:3});}},true,null,{remainingMs:3300});
 assert.equal(calls,1);assert.equal(result.sent.locationError,'timeout');
});

test('within tolerance the phone chooses the fresh fix without rewriting its timestamp',async()=>{
 for(const shift of [-90000,90000]){
  const now=Date.now();
  const result=await simulate('approved',{getCurrentPosition(ok){ok(fix(now));}},true,null,
   {serverMs:now-shift,remainingMs:59000,clockTolerance:120});
  assert.equal(result.sent.timing.rounds,1);
  assert.equal(result.sent.reading.timestamp,now);
  assert.ok(result.sent.clockReceivedMs<=result.sent.clockSentMs);
  assert.equal(result.begins,1);assert.equal(result.verifies,1);
 }
});
test('a fast phone cannot pass an old fix as fresh by matching server time',async()=>{
 const now=Date.now(),samples=[fix(now-90000),fix(now)];
 const result=await simulate('approved',{getCurrentPosition(ok){ok(samples.shift());}},true,null,
  {serverMs:now-90000,remainingMs:59000,clockTolerance:120});
 assert.equal(result.sent.reading.timestamp,now);
 assert.deepEqual(result.sent.timing.retries,['oldFix']);
});
test('clock guidance distinguishes an exceeded limit from a poor connection',()=>{
 const {phone}=basicBrowser([[200,legacyState]]);
 assert.match(phone.help('stale',0,0,'clockLimit'),/exceeds/);
 assert.match(phone.help('stale',0,0,'unstableClock'),/connection/);
});

function resumable(userAgent,responses,clock=Date){
 const requests=[],events={},root={setAttribute(){},removeAttribute(){}};
 class XHR{
  open(method,url){this.url=url;}
  setRequestHeader(){}
  send(){requests.push(this.url);[this.status,this.responseText]=responses.shift();this.responseText=JSON.stringify(this.responseText);this.onload();}
 }
 const document={hidden:false,getElementById:id=>id==='oa'?root:null,addEventListener:(name,fn)=>events[name]=fn};
 const context={Date:clock,document,XMLHttpRequest:XHR,navigator:{userAgent},setTimeout:fn=>fn(),clearTimeout(){},
  window:{JSON,XMLHttpRequest:XHR,addEventListener(){},setInterval(){},location:{search:''}},
  oaPortal:{url:'/api/',language:'en',portal:'/',logout:'/exit',nonce:'n'}};
 vm.runInNewContext(loader,context);
 return {root,requests,events,document,phone:context.window.oaPhone};
}
test('basic mode refreshes a tab that returns to the foreground',()=>{
 const later={...legacyState,day:{...legacyState.day,d:'2026-12-31'}};
 const {root,requests,events,document}=resumable('',[[200,legacyState],[200,later]]);
 document.hidden=true;events.visibilitychange();
 assert.equal(requests.length,1);
 document.hidden=false;events.visibilitychange();
 assert.equal(requests.length,2);
 assert.match(root.innerHTML,/2026-12-31/);
});
test('returning from phone settings keeps a recent failure and its correction button',()=>{
 const {root,requests,events}=resumable('',[[200,legacyState],[200,{token:'t',gps:true,accuracy:35}],[200,{outcome:'unsupported',ref:9}]]);
 root.onclick({target:{getAttribute:()=>'punch:0'}});
 assert.match(root.innerHTML,/Request correction/);
 events.visibilitychange();
 assert.equal(requests.length,3);
 assert.match(root.innerHTML,/Request correction/);
});
test('in-app browsers are told to open Safari or Chrome, regular browsers are not',()=>{
 const ios='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ';
 const android='Mozilla/5.0 (Linux; Android 13; SM-A135F';
 const chrome=' AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36';
 for(const ua of [ios+'Mobile/15E148 [FBAN/FBIOS;FBAV/440.0]',ios+'Mobile/15E148',android+'; wv)'+chrome])
  assert.match(resumable(ua,[[200,legacyState]]).phone.help('denied'),/inside another app/);
 for(const ua of [ios+'Version/17.0 Mobile/15E148 Safari/604.1',ios+'CriOS/120.0 Mobile/15E148 Safari/604.1',android+')'+chrome])
  assert.doesNotMatch(resumable(ua,[[200,legacyState]]).phone.help('denied'),/inside another app/);
});

test('ten minutes of recovery start at failure even on a long-open basic page',()=>{
 let time=1800000000000;
 const {root,requests,events}=resumable('',[[200,legacyState],[200,{token:'abc',gps:true}],[200,{outcome:'denied',ref:17}],[200,legacyState]],{now:()=>time});
 time+=660000;
 root.onclick({target:{getAttribute:()=>'punch:0'}});
 time+=5000;events.visibilitychange();
 assert.equal(requests.length,3);
 assert.match(root.innerHTML,/Request correction/);
 time+=600000;events.visibilitychange();
 assert.equal(requests.length,4);
});
test('a failed departure preserves the recorded arrival and links retries to the first attempt',()=>{
 const state={...legacyState,now:1800000000,day:{...legacyState.day,actions:[{key:'0-out',gps:true}],
  slots:[{in:1799992800,times:{in:'07:00',start:'07:00',finish:'15:00'}}],durations:[6200]}};
 const {root}=basicBrowser([[200,state],[200,{token:'a',gps:true}],[200,{outcome:'outside',ref:8,outsideBand:40}],
   [200,{token:'b',gps:true}],[200,{outcome:'denied',ref:9}]]);
 const punch=()=>root.onclick({target:{getAttribute:()=>'punch:0'}});
 punch();
 assert.match(root.innerHTML,/40 m/);
 punch();
 assert.match(root.innerHTML,/First attempt #8/);
 assert.match(root.innerHTML,/Attempt #9/);
 assert.match(root.innerHTML,/oa-stamp in recorded/);
 assert.match(root.innerHTML,/1:43:20/);
});
test('countdown and duration discard fractional seconds',()=>{
 const {phone}=basicBrowser([[200,legacyState]]);
 assert.equal(phone.duration(7439.99),'2:03:59');
 const face=phone.face({now:90,day:{slots:[{}],actions:[],nextAction:{opens:150,key:'0-in'}}},String);
 assert.match(face,/0:01:00/);
});
test('full mode uses the server shift duration even when raw elapsed time differs',async()=>{
 const {html}=await simulate('approved',null,true,{slots:[{in:now-7200,out:now,finish:now}],events:{},actions:[],durations:[6000],missing:0});
 assert.match(html,/1:40:00/);
 assert.match(html,/oa-done/);
});

test('Arabic receipts keep Arabic labels and use 0-9 for times and dates',async()=>{
 const stamp=Date.parse('2026-12-30T11:35:00+03:00')/1000;
 const {html}=await simulate('approved',null,true,{slots:[{in:stamp,start:stamp,finish:stamp+3600}],actions:[],events:{},missing:1},{},'ar');
 assert.match(html,/تم تسجيل حضورك/);
 assert.match(html,/11:35/);
 assert.doesNotMatch(html,/[٠-٩]/);
});

# Run from the plugin root with a temporary output directory. Uses only synthetic data.
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
lab=Path(sys.argv[1])
with sync_playwright() as play:
 b=play.chromium.launch(channel='chrome',headless=True)
 p=b.new_page(viewport={"width":1280,"height":850})
 p.set_default_timeout(2500)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 def handle(d):
  errors.append(d.message)
  d.dismiss()
 p.on('dialog',handle)
 gallery='--gallery' in sys.argv
 def route(r):
  name=r.request.url.split('/')[-1]
  if name.endswith('.woff2') and name.startswith('plex-'):
   r.fulfill(path=Path(name),content_type='font/woff2')
  else:r.fulfill(body='<body style="margin:0"></body>',content_type='text/html')
 p.route('**/*',route)
 p.goto('https://dawami.test/')
 p.set_content('<!doctype html><meta charset="utf-8"><style>body{margin:0}</style><main id="oa" dir="rtl"></main>')
 for f in ['calendar-editor','portal']: p.add_style_tag(path=f+'.css')
 p.evaluate("""()=>{
 const person={eid:'001',uid:3,name:'موظف تجريبي'},today='2027-02-02',now=1801551600;
 const row={d:today,slots:[{start:now-7200,finish:now+10000,in:now-6900}],actions:[{key:'0-out',gps:true}],status:'working',worked:0,running:6900,required:17200,events:{'0-in':now-6900},calendar:{type:'work'},missing:1,credit:0,beyond:120,late:200,pending:0,approved:0,early:0,deficit:0};
 const queue=[{...person,type:'correction',reason:'مراجعة',day:today,id:12,key:'0-in',effective:now,status:'pending',actions:['approved','rejected']}];
 const alert={group:'g',name:'المعلمون',day:today,missing:10,required:10,none:[person],failed:[],suggestOutage:false};
 const outage={...person,eid:'002',name:'اختبار العطل',stage:'open',canDecide:true,attempts:[{stamp:now,outcome:'timeout',ref:88}],groups:{g:'المعلمون'},row:{...row,calendar:{notice:'outage'}}};
 const replies={calendarPreview:{rows:[{id:'001',work:1,gaps:[]},{id:'003',work:0,covered:2,gaps:[]},{id:'002',work:0,gaps:['2027-02-01']}],detail:Object.fromEntries(Array.from({length:28},(_,i)=>['2027-02-'+String(i+1).padStart(2,'0'),i%7===4?{type:'rest',name:'راحة',shifts:[]}:{type:'work',name:'دوام المدرسة',shifts:[['08:00','14:30','school']],saturday:i%7===5?'two':null}]))},
 state:{caps:'self view review leave manage_browsers transport configure manage_sites manage_schedules audit prepare'.split(' '),now,person,today,day:row,history:[row],week:Array(7).fill(row),balance:{},requests:[],device:'approved',eligible:true},
 settings:{reviewStart:today,version:1,calendar:[],staff:[person,{...person,eid:'002'},{...person,eid:'003'}],campus:{lat:0,lng:0},settings:{calendarRules:{groups:[{id:'g',name:'المعلمون',staff:['001']}]},mode:'active',validity:365,late:10,early:10,window:90,pilot:[],scope:{},balances:{},sites:{},plans:[]}},
 monitor:{alerts:[alert],staff:[outage,{...person,stage:'open',row,history:[row],groups:{g:'المعلمون'}}],devices:[],queue,board:[],issues:[],accounts:[],audit:[],digest:{leave:[]},due:1,arrived:1,cutoff:now},
 monthSummary:{'001':{required:1,worked:1,leave:0,absent:0,late:100,away:0,open:0,days:['present']}},exceptions:{open:[{...person,subject:'absence',day:today},{...person,eid:'004',name:'مراجعة فردية',subject:'absence',day:today}],decided:[],alerts:[alert]},draft:{revision:1}};
 window.fixture=replies;
 window.oaPortal={admin:true,url:'/',language:'ar',portal:'/'};
 window.oaPhone={request:(path,data,cb)=>cb(null,replies[path.split('?')[0]]),connection(){},modeLink:()=>'',notices:()=>'',face:(view,f,style)=>style?' oa-on':'',duration:()=>''}
 }""")
 for f in ['calendar-editor','leave-editor','settings','monitor','employee','portal']:p.add_script_tag(path=f+'.js')
 def click(op,val=''):
  selector=f'button[data-op="{op}"]'+(f'[data-value="{val}"]' if val else '')
  p.locator(selector).first.click()
  if errors:raise Exception(errors)
 def gallery_shots(name):
  if not gallery:return
  for theme in ('day','night'):
   for width in (360,390,768,1440):
    p.set_viewport_size(dict(width=width,height=900))
    p.evaluate('''theme=>{
      const root=document.querySelector('#oa');
      root.dataset.theme=theme;root.style.colorScheme=theme==='night'?'dark':'light';
      document.body.style.background=getComputedStyle(root).backgroundColor;
      window.scrollTo(0,0);
    }''',theme)
    p.evaluate('document.fonts.ready')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(name,width)
    height=p.evaluate('Math.max(900,document.documentElement.scrollHeight)')
    p.set_viewport_size(dict(width=width,height=height))
    p.screenshot(path=lab/f'{name}-{theme}-{width}.png')
  p.set_viewport_size(dict(width=1280,height=850))
 def snap(name):
  if name in ['overview','holidays','today','requests']:gallery_shots(name)
  p.screenshot(path=lab/(name+'.png'))
  assert p.evaluate('document.body.scrollWidth<=innerWidth'),name
 try:
  click('tab','settings')
  snap('overview')
  click('theme')
  assert p.evaluate("localStorage.getItem('oa-theme')===document.querySelector('#oa').dataset.theme")
  click('theme')
  for val in ['7|people','7|schedule','2|schedule','5|leaves','0|punch','3|punch','4|reports','6|reports','9|overview']:
   click('destination',val)
   assert p.locator('#changes').inner_text()=='0',val
   if val=='2|schedule':
    assert p.locator('.policy-list tbody tr').count()==4
    snap('policies')
   if val=='7|people':
    for tab in ['members','service','groups']:click('cal','tab|'+tab)
   if val=='7|schedule':
    assert 'جداول مباشرة سابقة' not in p.locator('#oa').inner_text()
    assert p.locator('.oa-sub [data-value="7|schedule|templates"]').count()==1
    for tab in ['types','templates','holidays','duties','preview']:
     click('destination','7|schedule|'+tab)
     assert not p.locator('.year-track').count()
    assert 'ملخص دوام الموظف' in p.locator('.oa-sub').inner_text()
    p.locator('#cal-staff-search').fill('003')
    click('cal','check|')
    assert '003' in p.locator('.cal-editor h3').inner_text()
    p.locator('.cal-grid button').first.click()
    assert p.locator('.month-detail tbody tr').count()==28
    assert '6:30' in p.locator('.month-detail tbody tr').first.inner_text()
    assert p.locator('.cal-flex').count()==4
    snap('schedule-detail')
    p.locator('#cal-staff-search').fill('')
    assert 'موظفون بلا تغطية' not in p.locator('#oa').inner_text()
    assert not p.locator('[name=cal-employee] option[value="002"]').count()
    assert p.locator('.cal-grid').count()==1
    p.locator('[name=cal-employee]').select_option('003')
    assert '003' in p.locator('.cal-editor h3').inner_text()
    p.set_viewport_size({'width':360,'height':780})
    p.locator('.cal-grid').scroll_into_view_if_needed()
    snap('schedule-mobile')
    p.set_viewport_size({'width':1280,'height':850})
   if val=='5|leaves':
    for tab in ['general','types','permits','policies','people','preview']:click('leave','tab|'+tab)
   if val=='0|punch':
    p.locator('[name=reviewStart]').fill('2027-01-01')
    p.locator('[name=reviewStart]').dispatch_event('change')
    assert p.locator('#changes').inner_text()=='1'
    p.locator('[name=reviewStart]').fill('2027-02-02')
    p.locator('[name=reviewStart]').dispatch_event('change')
   assert p.locator('#changes').inner_text()=='0',val
  click('destination','7|schedule|templates')
  click('cal','add|')
  assert p.locator('.cal-weekly tbody tr').count()==7
  assert not p.locator('[data-value^="shift|"]').count()
  assert p.locator('.cal-weekly').bounding_box()['x']>p.locator('.template-info').bounding_box()['x']
  p.locator('[name=cal-name]').fill('دوام المدرسة')
  p.locator('[name=cal-to]').fill('2027-06-30')
  snap('template')
  p.set_viewport_size({'width':360,'height':780})
  p.locator('.cal-weekly').scroll_into_view_if_needed()
  snap('template-mobile')
  p.set_viewport_size({'width':1280,'height':850})
  click('destination','7|schedule|holidays')
  for i in range(3):
   click('cal','add|')
   assert p.evaluate('document.activeElement.name')==f'cal-name{i}'
   p.locator(f'[name=cal-name{i}]').fill(f'عطلة {i}')
   p.locator(f'[name=cal-to{i}]').fill(f'2027-02-0{i+3}')
  def rows():
   return p.locator('#oaeditor').evaluate('f=>Array.from(new FormData(f))')
  click('cal','index|1')
  previous=rows()
  p.locator('[name=cal-name1]').fill('عطلة الشتاء')
  p.locator('[name=cal-kind1][value=season]').check()
  assert p.locator('.cal-duty:not([hidden]) .warn').is_visible()
  p.locator('[name=cal-audience1-0]').check()
  assert not p.locator('.cal-duty:not([hidden]) .warn').is_visible()
  click('cal','index|0')
  current=rows()
  assert [x for x in previous if '1' not in x[0]]==[x for x in current if '1' not in x[0]]
  assert dict(current)['cal-name1']=='عطلة الشتاء' and dict(current)['cal-kind1']=='season'
  assert len(p.locator('.cal-duty[hidden]').all())==2
  snap('holidays')
  click('destination','7|schedule|duties')
  for i in range(2):
   click('cal','add|')
   p.locator(f'[name=cal-name{i}]').fill(f'Duty {i}')
   p.locator(f'[name=cal-target{i}]').select_option('g:g')
  click('cal','index|0')
  assert dict(rows())['cal-name1']=='Duty 1' and dict(rows())['cal-target1']=='g:g'
  p.locator('[name=cal-saturday0]').select_option('chosen')
  assert p.locator('dialog[open]').count()==1
  p.locator('dialog input').first.check()
  assert p.locator('dialog .save').is_disabled()
  p.locator('dialog input').nth(1).check()
  snap('saturday')
  p.locator('dialog .save').click()
  click('cal','index|1')
  assert dict(rows())['cal-picks0']=='2027-02-06,2027-02-13'
  p.locator('[name=cal-saturday1]').select_option('two')
  click('cal','index|0')
  assert dict(rows())['cal-saturday1']=='two'
  snap('duties')
  click('cal','index|1')
  p.locator('[name=cal-saturday1]').select_option('collection')
  p.locator('[name=cal-firstMonth1]').fill('2027-07')
  p.locator('[name=cal-firstMonth1]').dispatch_event('change')
  assert '2027-07-24' in p.locator('.cal-duty:not([hidden])').inner_text()
  assert '2027-08-07' in p.locator('.cal-duty:not([hidden])').inner_text()
  p.locator('[name=cal-saturday1]').select_option('one')
  assert dict(rows())['cal-lastMonth1']=='2027-07'
  click('destination','5|leaves')
  click('leave','tab|policies')
  click('leave','addPolicy|fixed')
  summary=p.locator('#lv-summary')
  assert 'المغادرة رقم 3' in summary.inner_text()
  p.locator('[name=lv-l-daily]').fill('2')
  assert p.locator('#lv-error').is_visible()
  click('leave','tab|preview')
  click('leave','check|')
  assert p.evaluate("document.activeElement.name")=='lv-l-daily'
  p.locator('[name=lv-ccount]').fill('1')
  assert 'المغادرة رقم 2' in summary.inner_text() and not p.locator('#lv-error').is_visible()
  p.locator('[name=lv-ccount]').fill('2')
  click('leave','tab|preview')
  click('panel','8')
  click('publish')
  assert p.locator('#lv-error').is_visible()
  p.locator('[name=lv-ctype]').select_option('')
  assert not p.locator('[name=lv-ccount]').is_visible()
  assert 'لا تحويل' in summary.inner_text()
  click('panel','8')
  click('tab','monitor')
  snap('today')
  click('inspectDay')
  assert p.locator('dialog [name=groups]').is_checked()
  click('dismiss')
  p.locator('.oa-credit summary').first.click()
  assert not p.locator('[name=credit0]').is_checked()
  assert '#88' in p.locator('.oa-credit').first.inner_text()
  p.locator('[name=credit0]').check()
  click('credit')
  assert 'اختبار العطل' in p.locator('dialog').inner_text()
  click('dismiss')
  for area in ['inbox','profiles','month','staff','inbox','queue','devices','verdicts','profiles','accounts','staff','audit','inbox']:
   click('area',area)
  snap('inbox')
  assert p.locator('[data-op=verdict]').count()==2
  assert 'مراجعة فردية' in p.locator('.inbox-table').inner_text()
  click('area','queue')
  snap('requests')
  click('area','profiles')
  click('staffInfo','001')
  click('preview','001')
  assert p.locator('.preview[inert] button[data-op=punch]:disabled').count()==1
  assert p.locator('.preview .stamp-clock').inner_text().count(':')==2
  click('dismiss')
  p.set_viewport_size({'width':360,'height':780})
  click('area','today')
  snap('small')
  click('tab','home')
  snap('phone')
  assert not p.locator('.saturday-summary').count()
  for required,punched,missing in [(2,1,1),(2,3,0),(1,0,1),(0,0,0)]:
   click('tab','history')
   p.evaluate('''([required,punched,missing])=>{fixture.state.leaveInfo={usage:{count:0},limits:{},saturday:{required,punched,attended:0,missing}}}''',[required,punched,missing])
   click('tab','home')
   card=p.locator('.saturday-summary')
   if required:
    assert card.locator('dd').all_inner_texts()==list(map(str,[required,punched,missing]))
    if missing==1 and required==2:
     card.scroll_into_view_if_needed()
     snap('saturday-home')
   else:assert not card.count()
  p.evaluate('delete fixture.state.leaveInfo')
  click('tab','history')
  snap('history')
  if gallery:
   from theme_gallery import employee_gallery
   employee_gallery(p,b,lab,click,gallery_shots,route)
  assert not errors,errors
  print("PASS settings, alerts, selective credits, mobile and desktop")
 finally:
  if errors: print(errors)
  b.close()
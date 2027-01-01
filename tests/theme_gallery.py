"""Synthetic browser checks. Run review-browser.py OUTPUT --gallery."""

def employee_gallery(p,b,lab,click,shots,route):
    p.evaluate("""()=>{
      const st=fixture.state,now=st.now,day=st.day;
      // Pretend the employee phone is ten minutes ahead.
      const start=performance.now();
      Date.now=()=>1000*(now+600)+performance.now()-start;
      const balance={opening:14,earned:0,carry:0,adjusted:0,expired:0,available:11,pending:0,approved:3};
      Object.assign(st,{balance:{annual:balance,'إجازة مرضية':{...balance,available:13}},
        leaveInfo:{limits:{count:4},usage:{count:1}},
        requests:[{type:'leave',day:st.today,status:'pending'}],
        week:['present','present','working','scheduled','leave','holiday','rest'].map((status,i)=>({
          d:new Date(Date.UTC(2027,0,31+i)).toISOString().slice(0,10),status,restDay:i>=5}))});
      const slot={start:now-13500,finish:now+10800};
      const action={key:'0-in',gps:true};
      let outcome='inside';
      window.show=(name,kind)=>{
        outcome=name==='failed'?'outside':'inside';
        fixture.weather=kind?{kind,at:now,temp:8}:[];
        st.device=name==='pending'?'pending':'approved';st.code='123456';
        const d=st.day={...day,slots:[{...slot}],actions:[action],status:'awaiting',events:{},running:0};
        const s=d.slots[0];
        if(name==='wait'){
          s.start=now+3600;d.status='scheduled';d.actions=[];d.nextAction={...action,opens:now+1800};
        }else if(['on','away','done'].includes(name)){
          s.in=now-13320;d.events={'0-in':s.in};d.running=13320;d.status='working';d.actions=[{key:'0-out',gps:true}];
          if(name==='away'){
            s.awaySince=now-900;s.breaks=[{exit:s.awaySince,limit:now+1800}];d.status='away';d.actions=[{key:'0-return',gps:true}];
          }
          if(name==='done'){
            s.out=now;d.missing=0;d.status='present';d.running=0;d.worked=13320;d.actions=[];
          }
        }else if(name==='missing'){
          d.actions=[];d.missedAction='0-in';d.status='incomplete';
        }else if(['leave','holiday'].includes(name)){
          d.actions=[];d.slots=[];d.status=name;d.leave=name==='leave';d.calendar={name:name==='leave'?'سنوية':'عطلة رسمية'};
        }
      };
      window.calls=[];
      Object.assign(oaPhone,{
        approvalTip:()=>'',duration:n=>new Date(n*1000).toISOString().slice(11,19),
        request:(path,data,cb)=>{
          const key=path.split('?')[0];calls.push(key);
          if(key==='weather'&&fixture.weather==='timeout')return;
          cb(null,key==='begin'?{token:'test',gps:false}:fixture[key]);
        },
        verifyPunch:(data,cb)=>{calls.push('verify');cb(null,{outcome,ref:7})},
        help:()=>'',distance:()=>'',modeLink:()=>'<a href="?oa_mode=lite">الوضع المبسط</a>'
      });
    }""")
    for name in ['wait','ready','on','away','done','missing','leave','holiday','pending','failed']:
        p.evaluate("name=>show(name,'clear')",name)
        click('tab','home')
        if name=='failed':click('punch')
        assert p.locator('.stamp-clock').inner_text().startswith('10:00:')
        if name=='on':
            initial=p.locator('.stamp-clock').inner_text()
            p.wait_for_function("initial=>document.querySelector('.stamp-clock').textContent!==initial",arg=initial)
            assert p.locator('.stamp-clock').inner_text().startswith('10:00:')
        assert p.locator('.oa-week>div').count()==5
        assert p.locator('nav button').count()==4
        assert p.locator('#oa').get_attribute('data-state')==dict(leave='rest',holiday='rest',pending='idle',missing='error',failed='error').get(name,name)
        shots(name)
    for wx in ['clear','cloudy','rain','thunderstorm','snow','fog','dust']:
        p.evaluate("wx=>show('on',wx)",wx)
        click('tab','home')
        p.set_viewport_size({'width':390,'height':844})
        p.locator('.weather.'+wx).wait_for()
        p.screenshot(path=lab/f'weather-{wx}.png')
    for response in ['timeout',{},[],dict(kind='rain',temp=8,at=1801551600)]:
        p.evaluate("w=>{show('ready');fixture.weather=w;calls.length=0}",response)
        click('tab','home')
        click('punch')
        assert p.evaluate("calls.includes('verify') && calls.includes('weather')")
    p.evaluate("()=>{oaPortal.language='en';document.querySelector('#oa').dir='ltr';show('on');delete fixture.state.balance['إجازة مرضية']}")
    p.evaluate("()=>{oaPortal.admin=false;fixture.state.person.name='Demo'}")
    p.add_script_tag(path='portal.js')
    click('tab','home')
    assert p.locator('.sky').get_by_text('Punch clock',exact=False).count()
    p.screenshot(path=lab/'english.png')
    lite=b.new_page(viewport=dict(width=360,height=780))
    lite.route('**/*',route)
    lite.goto('https://dawami.test/?oa_mode=lite')
    lite.set_content('<main id="oa" dir="rtl"></main>')
    lite.add_style_tag(path='portal.css')
    lite.evaluate("""()=>{
      window.oaPortal={url:'/api/',language:'ar',portal:'/',logout:'/'};
      window.XMLHttpRequest=class {
        open(method,url){if(!url.includes('state'))throw Error(url)}
        setRequestHeader(){}
        send(){this.status=200;this.responseText=JSON.stringify({
          now:1801551600,person:{name:'تجربة'},device:'approved',eligible:true,day:{offset:10800,d:'2027-02-02',
          actions:[{key:'0-in',gps:true}],slots:[{times:{start:'07:30',finish:'14:30'}}]}});this.onload()}
      };
    }""")
    lite.add_script_tag(path='phone.js')
    assert len(lite.locator('.lite-clock time').inner_text())==8
    assert lite.evaluate('document.body.scrollWidth<=innerWidth')
    lite.screenshot(path=lab/'basic.png')
    lite.close()

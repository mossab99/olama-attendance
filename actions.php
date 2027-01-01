<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;
require_once __DIR__.'/reports.php';
require_once __DIR__.'/diagnostics.php';

function browsers($e){
    $list=[];
    foreach(rows('browser',$e) as $r){
        $id=$r['ref']??$r['id'];
        $list[$id]=$r+($list[$id]??[]);
        $list[$id]['ref']=$id;
        if($list[$id]['expires']<=time())$list[$id]['status']='expired';
    }
    return $list;
}
function device($e,$list=null){
    $token=$_COOKIE['__Host-oa']??'';
    if(is_string($token)&&$token!==''){
        foreach($list??browsers($e) as $b)
            if(hash_equals($b['digest'],hash('sha256',$token))&&$b['uid']===get_current_user_id())return $b;
    }
    return ['status'=>'unknown'];
}
function enroll($c,$e,$p=[]){
    check(is_ssl(),'يتطلب الاعتماد اتصال HTTPS',403);
    if(in_array(device($e)['status'],['approved','pending','suspended'],true))
        check(false,'يوجد طلب سابق لهذا المتصفح. حدّث الصفحة للتحقق من حالة الاعتماد.',409);
    $digest=hash('sha256',(string)($_COOKIE['__Host-oa']??''));
    foreach(rows('browser') as $b)if(($b['digest']??null)===$digest&&$b['employee']!==$e)
        rejectIssue($e,'browserInUse','هذا المتصفح مرتبط بحساب آخر. استخدم متصفحك الشخصي أو راجع المسؤول.',403,phoneInfo($p));
    $recent=array_filter(browsers($e),fn($b)=>$b['stamp']>time()-3600);
    if(count($recent)>=3)rejectIssue($e,'enrollLimit','بلغت حد طلبات الاعتماد. استخدم المتصفح الأصلي أو انتظر ساعة قبل إعادة الطلب.',429,phoneInfo($p));
    $token=bin2hex(random_bytes(32));
    $expires=time()+86400*($c['validity']??365);
    $code=(string)random_int(100000,999999);
    put('browser',$e,today(),['release'=>ATTENDANCE_RELEASE]+compact('expires','code')+phoneInfo($p)+['uid'=>get_current_user_id(),'digest'=>hash('sha256',$token),'status'=>'pending']);
    check(setcookie('__Host-oa',$token,['expires'=>$expires,'secure'=>true,'path'=>'/','httponly'=>true,'samesite'=>'Lax']));
    return compact('code');
}
function approvalCode($value){
    check(is_string($value)||is_int($value),'أدخل رمز الهاتف المكوّن من ستة أرقام');
    $digits=strtr((string)$value,[
        '٠'=>'0','١'=>'1','٢'=>'2','٣'=>'3','٤'=>'4','٥'=>'5','٦'=>'6','٧'=>'7','٨'=>'8','٩'=>'9',
        '۰'=>'0','۱'=>'1','۲'=>'2','۳'=>'3','۴'=>'4','۵'=>'5','۶'=>'6','۷'=>'7','۸'=>'8','۹'=>'9',
    ]);
    $digits=preg_replace('/[\s\x{200E}\x{200F}\x{061C}]+/u','',$digits);
    check(preg_match('/^[0-9]{6}$/D',$digits??''),'أدخل رمز الهاتف المكوّن من ستة أرقام');
    return $digits;
}
function browserDecision($e,$p){
    allow(can('manage_browsers'));
    $all=browsers($e);$ref=(int)$p['ref'];$b=$all[$ref]??[];
    check($b);independent($e,$b);
    $status=$p['status'];$reason=note($p);
    $states=['pending'=>['approved','rejected'],'approved'=>['suspended','revoked'],'suspended'=>['revoked']];
    check(in_array($status,$states[$b['status']]??[],true),'حالة غير متاحة',409);
    if($status==='approved'){
        $context=compact('ref')+phoneInfo($b);
        if($b['uid']!==roster()[$e]['uid'])rejectIssue($e,'accountChanged','تغيّر حساب الموظف. اطلب اعتماداً جديداً من الحساب الحالي',409,$context);
        try{$code=approvalCode($p['code']??null);}
        catch(Fault $err){rejectIssue($e,'codeFormat',$err->getMessage(),400,$context);}
        if(!hash_equals($b['code'],$code))rejectIssue($e,'codeMismatch','رمز المطابقة غير صحيح. طابق رقم الطلب مع الهاتف ثم أدخل الأرقام الستة مجدداً.',400,$context);
        foreach($all as $id=>$old)if($id!=$ref&&$old['status']==='pending')
            put('browser',$e,today(),['ref'=>$id,'status'=>'rejected','reason'=>'اعتُمد طلب آخر لهذا الموظف']);
        foreach($all as $id=>$old)if(in_array($old['status'],['approved','suspended']))
            put('browser',$e,today(),['ref'=>$id,'status'=>'revoked','reason'=>$reason]);
    }
    return put('browser',$e,today(),['release'=>ATTENDANCE_RELEASE]+compact('ref','status','reason'));
}
function punch($op,$c,$e,$p){
    allow(is_ssl()&&($c['mode']==='active'||($c['mode']==='pilot'&&in_array($e,$c['pilot'],true))));
    $b=device($e);
    $info=phoneInfo($p);
    if($b['status']!=='approved')rejectIssue($e,'unrecognized','لم يتم التسجيل. افتح دوامي في المتصفح المعتمد أو راجع المسؤول للتحقق من حالة الطلب.',403,$info);
    $browser=$b['ref'];$now=time();$d=today();
    $attempts=rows('attempt',$e,date('Y-m-d',strtotime("$d -1 day")),$d);
    if($op==='verify'){
        $a=last(array_filter($attempts,fn($a)=>$a['token']===($p['token']??'')));
        allow($a&&$a['actor']==get_current_user_id()&&$a['browser']===$browser);
        $ref=$a['id'];$d=$a['day'];
        foreach(rows('result',$e,$d,$d) as $r)if($r['ref']===$ref)return ['outcome'=>$r['outcome'],'ref'=>$ref,'detail'=>$r['metrics']['detail']??null];
        if($now-$a['stamp']>60)rejectIssue($e,'expiredAttempt','انتهت مهلة التحقق. حدّث السجل وتأكد من اتصالك ثم أعد المحاولة.',409,['key'=>$a['key'],'attempt'=>(int)$a['id']]+phoneInfo($a),$d);
    }else{
        if(count(array_filter($attempts,fn($a)=>$now-$a['stamp']<60))>=6)rejectIssue($e,'throttled','تكررت محاولة التسجيل. راجع سجل اليوم وانتظر دقيقة قبل المحاولة مجدداً.',429,['key'=>movementKey($p['key']??'')]+$info);
        $d=dateOK($p['day']);
        check(in_array($d,[today(),date('Y-m-d',strtotime(today().' -1 day'))]));
    }
    editable($e,$d);
    $day=day($c,$e,$d,$now);
    $action=$day['actions'][0]??null;
    $requested=$a['key']??$p['key']??'';
    // Near closing, allow a late arrival as well as checkout without an entry.
    if($action&&$action['gps']&&str_ends_with($action['key'],'-out')&&$requested===explode('-',$action['key'])[0].'-in'){
        $arrival=array_column($day['actions'],null,'key')[$requested]??null;
        if($arrival&&$arrival['gps'])$action=$arrival;
    }
    if(movementKey($requested)!==''&&isset($day['events'][$requested])){
        $title=['in'=>'حضورك','out'=>'انصرافك','exit'=>'مغادرتك','return'=>'عودتك'][rtrim(explode('-',$requested)[1],'0123456789')];
        $clock=wp_date('H:i',$day['events'][$requested],new \DateTimeZone('Asia/Amman'));
        $duplicate=new Fault("تم تسجيل $title مسبقاً الساعة $clock. لا حاجة لإعادة التسجيل.",409);
        $duplicate->recorded=true;throw $duplicate;
    }
    if(!$action||$action['key']!==$requested)rejectIssue($e,'window','هذه الحركة غير متاحة الآن. راجع وقت الدوام وحركات اليوم ثم حدّث السجل أو اطلب تصحيحاً.',409,['key'=>movementKey($requested),'attempt'=>(int)($a['id']??0)]+$info,$d);
    $key=$action['key'];$gps=$action['gps'];
    $version=hash('sha256',serialize([$c['_version'],$day['slots'],$day['events'],$action]));
    $policy=workPolicy($c,$d);
    $tolerance=clockTolerance($policy);
    if($op==='begin'){
        $accuracy=$gps?$policy['sites'][$action['site']]['accuracy']:null;
        $previous=last($attempts);
        if($previous&&$previous['browser']===$browser&&$previous['version']===$version&&$previous['day']===$d&&$now-$previous['stamp']<60){
            $done=array_filter(rows('result',$e,$d,$d),fn($r)=>$r['ref']===$previous['id']);
            if(!$done)return ['token'=>$previous['token'],'gps'=>$gps,'accuracy'=>$accuracy]+clockSample((int)$previous['stamp'],$tolerance);
        }
        $token=bin2hex(random_bytes(24));
        $interface=($p['interface']??'')==='lite'?'lite':'full';
        $sample=clockSample($now,$tolerance);
        $anchor=$gps?clockAnchor($p,$sample['serverMs']):[];
        put('attempt',$e,$d,['release'=>ATTENDANCE_RELEASE]+$anchor+compact('token','browser','version','key','gps','interface')+$info);
        return compact('token','gps','accuracy')+$sample;
    }
    if($version!==$a['version'])rejectIssue($e,'changed','تغيّر جدول الدوام أثناء المحاولة. حدّث السجل وتحقق من الحركة المتاحة.',409,['attempt'=>(int)$a['id']]+compact('key')+$info,$d);
    $site=$gps?$policy['sites'][$action['site']]:null;
    $verifyMs=(int)round(microtime(true)*1000);
    $clock=$gps?assessClock($a,$p,$verifyMs,$tolerance):[];
    $checkTime=isset($clock['appliedMs'])?$verifyMs/1000:$now;
    $outcome=$gps?geo($site,$p['reading']??[],$checkTime,$clock,$outsideBand):'escort';
    // Browser-reported errors only refine failed readings, never authorize a punch.
    if($outcome==='invalid'&&empty($p['reading'])&&in_array($p['locationError']??null,['denied','unavailable','timeout','unsupported','cancelled'],true))
        $outcome=$p['locationError'];
    if(in_array($outcome,['inside','escort'],true)){
        check(!isset($day['events'][$key]),'مسجل مسبقاً',409);
        put('event',$e,$d,compact('ref','key','outcome','browser','version')+['effective'=>(int)$a['stamp'],'assignment'=>$day['slots'],'site'=>$action['site']]);
    }
    $metrics=$gps?gpsMetrics($site,$p,$checkTime,$outcome,$clock):null;
    put('result',$e,$d,compact('ref','outcome','metrics')+['interface'=>$a['interface']??null,'release'=>ATTENDANCE_RELEASE]);
    return compact('outcome','ref')+['outsideBand'=>$outsideBand??null,'detail'=>$metrics['detail']??null];
}
function submit($c,$e,$d,$p){
    editable($e,$d);
    $type=$p['type'];$reason=note($p);
    $data=compact('type','reason');
    $day=day($c,$e,$d);
    if($type==='objection'){
        allow(can('self')&&person($e)['uid']==get_current_user_id());
        check(isset($p['day'])&&$d<=today());
        foreach(requests($e,$d,$d) as $old)check($old['type']!=='objection'||$old['status']!=='pending','اعتراض قيد المراجعة');
        return put('request',$e,$d,$data);
    }
    $slot=(int)($p['slot']??0);
    $s=$day['slots'][$slot]??null;
    if(!$s&&$type==='correction'&&isset($day['calendar']['saturday']))
        $s=schedule($c,$e,$d)[$slot]??null;
    check($s,'لا يوجد دوام في هذا التاريخ');
    $open=array_filter(requests($e,$d,$d),fn($r)=>in_array($r['status'],['pending','approved']));
    foreach($open as $r){
        if($type==='leave'||$r['type']==='leave')check(false,'يوجد طلب متعارض',409);
        if($r['type']===$type&&!in_array($type,['correction','permission'],true))check(false,'طلب مكرر',409);
    }
    switch($type){
        case 'permission':
            $start=at($d,$p['start']);$finish=at($d,$p['finish']);
            check($start>=$s['start']&&$finish>$start&&$finish<=$s['finish']);
            $purpose=$p['purpose']??'personal';
            $permit=permitTypes($c)[$purpose]??null;
            check($permit,'نوع مغادرة غير متاح');
            $mode=$permit['mode'];$pay=$permit['pay'];$limited=!empty($permit['limited']);
            check($mode!=='late'||($start===$s['start']&&!isset($s['morning'])),'ابدأ إذن التأخر من بداية الدوام المدرسي');
            check($mode!=='early'||($finish===$s['finish']&&!isset($s['afternoon'])),'ينتهي الإذن في نهاية الدوام المدرسي');
            $rules=permissionLimits($c,$e);
            $duration=($finish-$start)/60;
            $n=1;$same=[];
            foreach(requests($e,$d,$d) as $other){
                if($other['type']!=='permission')continue;
                // Numbers of cancelled requests stay reserved for their recorded taps.
                if($mode==='temp'&&permitMode($other)==='temp'&&(int)$other['slot']===$slot)$n=max($n,($other['n']??1)+1);
                if(!in_array($other['status'],['pending','approved'],true))continue;
                check($finish<=$other['start']||$start>=$other['finish'],'تتداخل المغادرة مع طلب آخر في اليوم نفسه',409);
                check($mode==='temp'||permitMode($other)!==$mode||(int)$other['slot']!==$slot,'طلب مكرر',409);
                $same[]=$other;
            }
            check($n<=9,'بلغت حد المغادرات في هذا اليوم');
            if($limited){
                $use=permissionUsage($e,$d);
                foreach(['minutes'=>[$duration,'مدة المغادرة الواحدة بالدقائق'],'daily'=>[$use['daily']+1,'عدد المغادرات في اليوم'],
                    'count'=>[$use['count']+1,'عدد المغادرات في الشهر'],'total'=>[$use['total']+$duration,'دقائق المغادرات في الشهر']] as $k=>[$value,$title])
                    check(empty($rules[$k])||$value<=$rules[$k],'تجاوز حد المغادرات المسموح · '.$title.' · الحد '.($rules[$k]??''));
            }
            if(isset($rules['retro']))check($start>=time()-$rules['retro']*86400,'انتهت مهلة المغادرة');
            if(!empty($rules['lead']))check($start>=time()+60*$rules['lead'],'يلزم تقديم الطلب مسبقاً');
            $data+=compact('start','finish','slot','purpose','mode','pay','limited','n')+['permitName'=>$permit['name']];
            $rule=!empty($permit['converts'])?convertRule($c,$e):null;
            $effect=null;
            if($rule){
                $data['convert']=$rule+['shift'=>array_sum(array_map(fn($x)=>$x['finish']-$x['start'],$day['slots']))];
                $before=leaveAccount($c,$e,$d)['converted'][$d]??[];
                $after=leaveAccount($c,$e,$d,[$data+['day'=>$d,'status'=>'pending']])['converted'][$d]??[];
                $sum=fn($x,$s='')=>($x['approved'.$s]??0)+($x['pending'.$s]??0);
                if($units=$sum($after)-$sum($before)){
                    $entitled=entitlements($c,$e)[$after['category']]??null;
                    $unpaid=($entitled['classification']??'paid')==='unpaid'?$units:max(0,$sum($after,'Over')-$sum($before,'Over'));
                    check(!$unpaid||($entitled['over']??'block')==='unpaid'||($entitled['classification']??'')==='unpaid','تتحول هذه المغادرة إلى إجازة، والرصيد المتاح غير كافٍ');
                    $effect=['units'=>$units,'name'=>$after['name'],'unpaid'=>$unpaid];
                }
            }
            if(!empty($p['preview']))return ['convert'=>$effect,'pay'=>$pay,'minutes'=>$duration,'limited'=>$limited];
            if($effect)$data['effect']=$effect;
            break;
        case 'correction':
            $key=$slot.'-'.$p['movement'];
            check(movementKey($key)!=='');
            $effective=at($d,$p['clock']);
            if(!empty($p['ref'])){
                $a=last(rows('attempt',$e,$d,$d,(int)$p['ref']));
                check($a&&$a['key']===$key);
                $effective=(int)$a['stamp'];$data['attempt']=$a['id'];
            }
            check($effective<=time(),'لا يمكن تسجيل وقت مستقبلي');
            foreach($open as $r)check(($r['key']??'')!==$key||$r['status']!=='pending','طلب قيد المراجعة');
            $data+=compact('key','effective')+['before'=>$day['events'][$key]??null];break;
        case 'overtime':
            $minutes=(int)$p['minutes'];check($minutes>0&&$minutes*60<=$day['extra']);
            $data+=compact('minutes');break;
        default:check(false);
    }
    return put('request',$e,$d,$data);
}
function decision($c,$e,$p){
    $ref=(int)$p['ref'];$r=requests($e)[$ref]??null;check($r);
    if(!empty($p['bulk']))check(($p['status']??'')==='approved'&&($p['range']??'one')==='one'&&bulkEligible($c,$e,$r),'يتطلب مراجعة فردية',409);
    if(($p['range']??'')==='all'&&!empty($r['batch'])){
        $ids=[];
        foreach(requests($e,$r['from'],$r['until']) as $other){
            if(($other['batch']??null)!==$r['batch']||$other['status']!==$r['status'])continue;
            if(isset($other['recommendation'])!==isset($r['recommendation']))continue;
            $ids[]=decision($c,$e,array_replace($p,['ref'=>$other['id'],'range'=>'one']));
        }
        return $ids;
    }
    $d=$r['day'];editable($e,$d);
    $status=$p['status'];$reason=note($p);
    if($r['type']==='overtime'&&$status==='cancelled'){
        foreach(rows('adjust',$e) as $entry)check(($entry['overtime']??0)!==$ref,'مرتبط برصيد تعويضي',409);
    }
    if($status==='withdrawn')allow($r['actor']==get_current_user_id()&&$r['status']==='pending');
    else{
        independent($e,$r);
        if($r['type']==='leave'){
            if($status==='recommended'){
                allow(can('review')&&!empty($r['recommend'])&&empty($r['recommendation'])&&$r['status']==='pending');
                return put('decision',$e,$d,compact('ref','status','reason'));
            }
            allow(can('leave')||delegated($c,$e,$r));
            if($status==='approved'){
                check(empty($r['recommend'])||isset($r['recommendation']),'تحتاج الإجازة توصية أولاً');
                allow(($r['recommendation']['actor']??0)!=get_current_user_id());
                check(!rows('event',$e,$d,$d),'توجد حركة مسجلة',409);
                if(!empty($r['evidence'])){
                    global $wpdb;
                    check($wpdb->get_var($wpdb->prepare('SELECT id FROM '.table().'_evidence WHERE id=%d AND expires>%d',$r['evidence'],time())),'انتهت صلاحية الوثيقة');
                }
            }
        }else allow(can(reviewCap($r['type'])));
        check(($r['status']==='pending'&&in_array($status,['approved','rejected'],true))||($r['status']==='approved'&&$status==='cancelled'),'تم اتخاذ القرار مسبقاً',409);
    }
    $id=put('decision',$e,$d,compact('ref','status','reason'));
    if($status==='approved'&&!in_array($r['type'],['leave','objection'],true)){
        $day=day($c,$e,$d);
        check(!$day['conflict']&&$day['slots'],'تعارض مع جدول الدوام',409);
    }
    return $id;
}
function reviewCap($type){return ['leave'=>'leave','overtime'=>'overtime'][$type]??'review';}
function notices($e,$d){
    $out=[];
    $from=substr($d,0,7).'-01';$to=date('Y-m-t',strtotime($d));
    foreach(rows(null,$e,$from,$to) as $r){
        $text=match($r['kind']){
            'browser'=>'المتصفح',
            'day_notice'=>['normal'=>'أُلغي قرار اليوم','outage'=>'عطل تقني عام · راجع الحركات وقدّم تصحيحاً عند الحاجة','closed'=>'تعطيل رسمي'][$r['outcome']],
            'decision'=>'قرار الطلب #'.$r['ref'],
            'trip'=>!empty($r['cancelled'])?'إلغاء تكليف الجولة':'تعديل تكليف الجولة · '.$r['clock'],
            'notice'=>$r['text'],
            'verdict'=>$r['subject']==='absence'?($r['outcome']==='excused'?'غياب بعذر':'غياب دون عذر · يمكنك تقديم طلب تصحيح أو إجازة'):($r['outcome']==='confirmed'?'تأكيد تحويل تجاوز المغادرة إلى إجازة':'تجاوز المغادرة دون تحويل'),
            'result'=>in_array($r['outcome'],['inside','escort'])?'':'تعذر التسجيل · يمكنك تقديم طلب تصحيح',
            default=>''
        };
        if($text)$out[]=['day'=>$r['day'],'text'=>$text,'status'=>in_array($r['kind'],['verdict','day_notice'],true)?'':($r['status']??$r['outcome']??'')];
    }
    return array_reverse($out);
}
function calendarInfo(){
    if(!function_exists('olama_core')||!method_exists(olama_core(),'academic_calendar'))return [];
    $calendar=olama_core()->academic_calendar();
    $years=[];
    foreach($calendar->years() as $year){
        $terms=[];
        foreach($calendar->semesters($year->id) as $term)$terms[]=$term->start_date.' – '.$term->end_date;
        $years[]=['id'=>$year->id,'start'=>$year->start_date,'end'=>$year->end_date,'terms'=>$terms];
    }
    return $years;
}
const CAMPUS=['lat'=>31.941411970560566,'lng'=>36.00130759685276];
// Campus weather enabled after the site owner confirmed the provider's terms.
const WEATHER_ENABLED=true;
function campusWeather(bool $enabled=WEATHER_ENABLED){
    if(!$enabled)return [];
    $key='oa_campus_weather';
    $cached=get_transient($key);
    if(is_array($cached)&&(!$cached||($cached['at']??0)>=time()-7200))return $cached;
    $result=[];
    $url='https://api.open-meteo.com/v1/forecast?'.http_build_query([
        'latitude'=>CAMPUS['lat'],'longitude'=>CAMPUS['lng'],
        'current'=>'temperature_2m,weather_code','timeformat'=>'unixtime'
    ]);
    $reply=wp_remote_get($url,['timeout'=>3,'redirection'=>0]);
    if(!is_wp_error($reply)&&wp_remote_retrieve_response_code($reply)===200){
        $row=json_decode(wp_remote_retrieve_body($reply),true)['current']??[];
        $at=$row['time']??null;$temp=$row['temperature_2m']??null;$code=$row['weather_code']??null;
        if(is_int($at)&&$at>=time()-7200&&$at<=time()+60&&is_int($code)&&
            (is_int($temp)||is_float($temp))&&$temp>=-100&&$temp<=70){
            foreach([[0,1,'clear'],[2,3,'cloudy'],[45,48,'fog'],[51,67,'rain'],[80,82,'rain'],
                [71,77,'snow'],[85,86,'snow'],[95,99,'thunderstorm']] as [$min,$max,$kind]){
                if($code>=$min&&$code<=$max){$result=compact('kind','temp','at');break;}
            }
        }
    }
    set_transient($key,$result,$result?1800:600);
    return $result;
}

function dispatch($op,$p){
    $GLOBALS['oaRead']=[];
    $c=config();$uid=get_current_user_id();
    $self=actor();
    $me=(string)($self->employee_id??'');
    $d=dateOK($p['day']??today());
    if($op==='weather'){allow($self&&can('self'));return campusWeather();}
    if($op==='readiness'){
        allow($self&&can('self'));
        // A short-lived probe exercises the same cookie policy without touching approval.
        $confirm=isset($p['confirm']);
        $cookie=is_ssl()&&($_COOKIE['__Host-oa-check']??'')==='1';
        if(is_ssl())setcookie('__Host-oa-check',$confirm?'':'1',[
            'expires'=>time()+($confirm?-60:60),'secure'=>true,'path'=>'/','httponly'=>true,'samesite'=>'Lax'
        ]);
        return ['now'=>time(),'serverMs'=>(int)round(microtime(true)*1000),'clockTolerance'=>clockTolerance(workPolicy($c,today())),'secure'=>is_ssl(),'cookie'=>$confirm&&$cookie,
            'accuracy'=>workPolicy($c,today())['sites']['school']['accuracy']??null];
    }
    if($op==='ledger'){
        $target=$p['employee']??$me;
        allow(is_string($target)&&$target!==''&&($target===$me?can('self'):(can('leave')&&scope($c,$target)&&isset(roster()[$target]))));
        return ledger($c,$target,$d);
    }
    if($op==='rounds')return transportMonth($c,$d);
    if($op==='trips')return transportCatalog($c,$d);
    if($op==='monthSummary')return monthSummary($c,$d);
    if($op==='outageCredit')return decideCredit($c,$d,$p);
    if($op==='dayNotice')return decideNotice($c,$d,$p);
    if($op==='exceptions'){
        allow(can('leave'));
        return dayExceptions($c,$d,true);
    }
    if($op==='leaveReport')return leaveReport($c,$d,$p);
    if(in_array($op,['settings','publish','draft','calendarPreview','leavePreview'],true)){
        allow(can('configure')&&can('manage_sites')&&can('manage_schedules'));
        $live=last(rows('config'));
        $version=$live['id']??0;
        $draft=last(rows('draft','admin:'.$uid));
        if(($draft['base']??null)!=$version||!$draft)$draft=[];
        if($op==='settings')return ['reviewStart'=>$c['reviewStart']??today(),'leaveYear'=>leavePeriod(['leave'=>['year'=>'academic']],today()),'campus'=>CAMPUS,'calendar'=>calendarInfo(),'settings'=>$c,'permitDefaults'=>DEFAULT_PERMITS,'staff'=>calendarStaff(settingsStaff()),
            'version'=>$version,'published'=>$live['stamp']??null,'author'=>$live['actor']??null,
            'draft'=>$draft['settings']??null,'revision'=>$draft['id']??0];
        check(($p['version']??null)==(last(rows('config'))['id']??0),'تغيّرت الإعدادات',409);
        check(($p['revision']??0)==($draft['id']??0),'تم تعديل المسودة. أعد تحميل الصفحة',409);
        $settings=$p['settings']??null;
        if(is_array($settings))unset($settings['_version'],$settings['_published']);
        check(is_array($settings)&&strlen(wp_json_encode($settings))<1000000);
        $settings['reviewStart']=dateOK($settings['reviewStart']??$c['reviewStart']??DEFAULT_REVIEW_START);
        guardCalendarGroups($draft['settings']??$c,$settings);
        validateClockTolerance($settings);
        $settings['clockTolerance']??=120;
        if(isset($settings['sites']['school'])){
            $settings['sites']['school']=CAMPUS+$settings['sites']['school'];
        }
        if($op==='calendarPreview'){
            validate($settings);
            return calendarPreview($settings,$d,$p['employee']??'');
        }
        if($op==='leavePreview'){
            validate($settings);validateLeaveSetup($settings);
            return leavePreview($settings,$d);
        }
        if($op==='draft'){
            foreach(['plans','sites','pilot','balances','scope'] as $field)check(is_array($settings[$field]??null));
            return ['revision'=>put('draft','admin:'.$uid,today(),['settings'=>$settings,'base'=>$version])];
        }
        validate($settings);
        guardContinuousTemplates($c,$settings);
        validateLeave($settings);
        return put('config','',today(),compact('settings')+['reason'=>note($p)]);
    }
    if($op==='monitor'||$op==='export')return monitor($c,$d,$p,$op==='export');
    if($op==='state'){
        $caps=array_values(array_filter(array_keys(CAPS),__NAMESPACE__.'\can'));
        check($caps,'يلزم ربط حسابك بموظف نشط ومنح صلاحية دوامي. راجع مسؤول الحسابات.',403);
        $base=compact('caps')+['today'=>today(),'now'=>time(),'mode'=>$c['mode']];
        if(!$self||!can('self'))return $base;
        $devices=browsers($me);
        $b=device($me,$devices);
        $previous=date('Y-m-d',strtotime("$d -1 day"));
        $y=day($c,$me,$previous,$base['now']);
        $current=day($c,$me,$d,$base['now']);
        if($d===today()&&$y['actions'])$current=$y;
        $state=$base+['person'=>['uid'=>$uid,'eid'=>$me,'name'=>$self->display_name],'device'=>$b['status'],'code'=>$b['status']==='pending'?$b['code']:null,
            'browserRef'=>$b['status']==='pending'?$b['ref']:null,
            'otherApproved'=>$b['status']!=='approved'&&(bool)array_filter($devices,fn($item)=>$item['uid']===$uid&&$item['status']==='approved'),
            'eligible'=>$c['mode']==='active'||($c['mode']==='pilot'&&in_array($me,$c['pilot'],true)),
        ];
        if($b['status']==='pending'){
            $mismatches=array_filter(rows('diagnostic',$me,today(),today()),fn($r)=>
                (int)($r['ref']??0)===(int)$b['ref']&&in_array($r['reason'],['codeMismatch','codeFormat','accountChanged'],true));
            $state['approvalIssue']=last($mismatches)['reason']??null;
        }
        if(!empty($p['lite'])){
            // Old devices may have no Intl support or outdated Jordan time zone rules.
            $slots=[];$zone=new \DateTimeZone('Asia/Amman');
            foreach($current['slots'] as $slot){
                $times=[];
                $slot['start']=$slot['authorizedStart']??$slot['start'];
                $slot['finish']=$slot['authorizedFinish']??$slot['finish'];
                foreach(['in','out','start','finish'] as $key){
                    $stamp=$slot[$key]??null;
                    $times[$key]=$stamp?(new \DateTimeImmutable('@'.$stamp))->setTimezone($zone)->format('H:i'):null;
                }
                $slots[]=array_intersect_key($slot,array_flip(['in','out','finish','awaySince','breaks']))+compact('times');
            }
            $offset=$zone->getOffset(new \DateTimeImmutable());
            return $state+['day'=>compact('offset')+array_intersect_key($current,array_flip(['d','actions','conflict','leave','events','nextAction','calendar','status','flags','durations','worked','missing']))+compact('slots')];
        }
        $history=[];
        if(isset($p['month']))foreach(monthDays($d) as $date)$history[]=day($c,$me,$date)+['restDay'=>restDay($c,$me,$date)];
        $week=[];
        if(isset($p['week'])){
            $period=period($me,$d);
            $days=isset($period['snapshot'])&&$period['stage']!=='reopen'
                ?array_column($period['snapshot'],'pay')
                :payEffects($c,$me,substr($d,0,7).'-01',date('Y-m-t',strtotime($d)));
            $state['deducted']=array_sum(array_column(array_filter($days),'absent'))+array_sum(array_column(array_filter($days),'unpaid'));
            $start=strtotime($d.' -'.date('w',strtotime($d)).' days');
            for($i=0;$i<7;$i++){
                $date=date('Y-m-d',$start+$i*86400);
                $one=day($c,$me,$date);
                $week[]=array_intersect_key($one,array_flip(['d','status','worked']))+['restDay'=>restDay($c,$me,$date)];
                if($date<today()&&!$one['pending']&&!$one['events']&&empty($one['absence'])&&!$one['leave']&&empty($one['partial'])
                    &&!isset($one['calendar']['saturday'])&&$one['slots']&&recordingOn($c,$me,$date)&&absenceWindowEnded($one['slots'],$c)
                    &&in_array(period($me,$date)['stage']??'open',['open','reopen'],true))$state['explain']=$date;
            }
        }
        return $state+compact('week')+[
            'requests'=>array_values(requests($me,substr($d,0,7).'-01',date('Y-m-t',strtotime($d)))),
            'notices'=>notices($me,$d),'balance'=>balance($c,$me,$d),'leaveInfo'=>leaveInfo($c,$me,$d),'history'=>$history,'day'=>$current];
    }
    $e=$p['employee']??$me;
    $review=in_array($op,['period','decide','request','adjust','evidence','verdict'],true);
    allow(is_string($e)&&$e!==''&&($e===$me||isset(roster()[$e])||($review&&isset(reportStaff(substr($d,0,7).'-01',date('Y-m-t',strtotime($d)))[$e]))));
    if($e===$me)allow(can('self'));
    else allow(scope($c,$e)&&in_array($op,['period','trip','browser','decide','request','adjust','evidence','milestone','verdict'],true));
    switch($op){
        case 'verdict':return decideDay($c,$e,$d,$p);
        case 'milestone':return milestone($c,$e,$d,$p);
        case 'adjust':return adjustLeave($c,$e,$d,$p);
        case 'evidence':return evidence($e,$p);
        case 'diagnostic':return clientDiagnostic($e,$p);
        case 'enroll':return enroll($c,$e,$p);
        case 'browser':return browserDecision($e,$p);
        case 'begin':case 'verify':return punch($op,$c,$e,$p);
        case 'request':
            if($e!==$me)allow(can('correct')&&$p['type']==='correction');
            return $p['type']==='leave'?leaveRange($c,$e,$d,$p):submit($c,$e,$d,$p);
        case 'decide':return decision($c,$e,$p);
        case 'trip':return assign($c,$e,$d,$p);
        case 'period':return closePeriod($c,$e,$d,$p);
    }
    allow(false);
}

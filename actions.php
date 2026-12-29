<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;
require_once __DIR__.'/reports.php';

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
function device($e){
    $token=$_COOKIE['__Host-oa']??'';
    if(is_string($token)&&$token!==''){
        foreach(browsers($e) as $b)
            if(hash_equals($b['digest'],hash('sha256',$token))&&$b['uid']===get_current_user_id())return $b;
    }
    return ['status'=>'unknown'];
}
function enroll($c,$e){
    check(is_ssl(),'يتطلب الاعتماد اتصال HTTPS',403);
    check(!in_array(device($e)['status'],['approved','pending','suspended']),'المتصفح مسجل بالفعل',409);
    $digest=hash('sha256',(string)($_COOKIE['__Host-oa']??''));
    foreach(rows('browser') as $b)if(($b['digest']??null)===$digest&&$b['employee']!==$e)
        allow(false);
    $recent=array_filter(browsers($e),fn($b)=>$b['stamp']>time()-3600);
    check(count($recent)<3,'حاول لاحقاً',429);
    $token=bin2hex(random_bytes(32));
    $expires=time()+86400*($c['validity']??365);
    $code=(string)random_int(100000,999999);
    put('browser',$e,today(),compact('expires','code')+['uid'=>get_current_user_id(),'digest'=>hash('sha256',$token),'status'=>'pending']);
    check(setcookie('__Host-oa',$token,['expires'=>$expires,'secure'=>true,'path'=>'/','httponly'=>true,'samesite'=>'Lax']));
    return compact('code');
}
function browserDecision($e,$p){
    allow(can('manage_browsers'));
    $all=browsers($e);$ref=(int)$p['ref'];$b=$all[$ref]??[];
    check($b);independent($e,$b);
    $status=$p['status'];$reason=note($p);
    $states=['pending'=>['approved','rejected'],'approved'=>['suspended','revoked'],'suspended'=>['revoked']];
    check(in_array($status,$states[$b['status']]??[],true),'حالة غير متاحة',409);
    if($status==='approved'){
        check($b['uid']===roster()[$e]['uid']&&hash_equals($b['code'],(string)$p['code']),'تحقق من رمز الهاتف');
        foreach($all as $id=>$old)if(in_array($old['status'],['approved','suspended']))
            put('browser',$e,today(),['ref'=>$id,'status'=>'revoked','reason'=>$reason]);
    }
    return put('browser',$e,today(),compact('ref','status','reason'));
}
function punch($op,$c,$e,$p){
    allow(is_ssl()&&($c['mode']==='active'||($c['mode']==='pilot'&&in_array($e,$c['pilot'],true))));
    $b=device($e);allow($b['status']==='approved');
    $browser=$b['ref'];$now=time();$d=today();
    $attempts=rows('attempt',$e,date('Y-m-d',strtotime("$d -1 day")),$d);
    if($op==='verify'){
        $a=last(array_filter($attempts,fn($a)=>$a['token']===($p['token']??'')));
        allow($a&&$a['actor']==get_current_user_id()&&$a['browser']===$browser);
        $ref=$a['id'];$d=$a['day'];
        foreach(rows('result',$e,$d,$d) as $r)if($r['ref']===$ref)return ['outcome'=>$r['outcome']];
        check($now-$a['stamp']<=60,'انتهت المحاولة',409);
    }else{
        check(count(array_filter($attempts,fn($a)=>$now-$a['stamp']<60))<6,'حاول لاحقاً',429);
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
    check($action&&$action['key']===$requested,'تغيّر الإجراء أو انتهت نافذته',409);
    $key=$action['key'];$gps=$action['gps'];
    $version=hash('sha256',serialize([$c['_version'],$day['slots'],$day['events'],$action]));
    if($op==='begin'){
        $previous=last($attempts);
        if($previous&&$previous['browser']===$browser&&$previous['version']===$version&&$previous['day']===$d&&$now-$previous['stamp']<60){
            $done=array_filter(rows('result',$e,$d,$d),fn($r)=>$r['ref']===$previous['id']);
            if(!$done)return ['token'=>$previous['token'],'gps'=>$gps];
        }
        $token=bin2hex(random_bytes(24));
        put('attempt',$e,$d,compact('token','browser','version','key','gps'));
        return compact('token','gps');
    }
    check($version===$a['version'],'تغيّر التكليف، حدّث الصفحة',409);
    $outcome=$gps?geo(workPolicy($c,$d)['sites'][$action['site']],$p['reading']??[],$now):'escort';
    if(in_array($outcome,['inside','escort'],true)){
        check(!isset($day['events'][$key]),'مسجل مسبقاً',409);
        put('event',$e,$d,compact('ref','key','outcome','browser','version')+['effective'=>(int)$a['stamp'],'assignment'=>$day['slots'],'site'=>$action['site']]);
    }
    put('result',$e,$d,compact('ref','outcome'));
    return compact('outcome','ref');
}
function submit($c,$e,$d,$p){
    editable($e,$d);
    $type=$p['type'];$reason=note($p);
    $data=compact('type','reason');
    $day=day($c,$e,$d);
    $slot=(int)($p['slot']??0);
    $s=$day['slots'][$slot]??null;
    check($s,'لا يوجد دوام في هذا التاريخ');
    $open=array_filter(requests($e,$d,$d),fn($r)=>in_array($r['status'],['pending','approved']));
    foreach($open as $r){
        if($type==='leave'||$r['type']==='leave')check(false,'يوجد طلب متعارض',409);
        if($r['type']===$type&&$type!=='correction')check(false,'طلب مكرر',409);
    }
    switch($type){
        case 'permission':
            $start=at($d,$p['start']);$finish=at($d,$p['finish']);
            check($start>=$s['start']&&$finish>$start&&$finish<=$s['finish']);
            $purpose=$p['purpose']??'personal';
            check(in_array($purpose,['personal','medical','official','late','early','outside'],true));
            check($purpose!=='late'||($start===$s['start']&&!isset($s['morning'])),'ابدأ إذن التأخر من بداية الدوام المدرسي');
            check($purpose!=='early'||($finish===$s['finish']&&!isset($s['afternoon'])),'ينتهي الإذن في نهاية الدوام المدرسي');
            $rules=$c['permissions']??[];
            $duration=($finish-$start)/60;
            $month=substr($d,0,7);
            $count=1;$sum=$duration;
            foreach(requests($e,$month.'-01',date('Y-m-t',strtotime($d))) as $other){
                if($other['type']==='permission'&&in_array($other['status'],['pending','approved'])){
                    $count++;$sum+=($other['finish']-$other['start'])/60;
                }
            }
            foreach(['minutes'=>$duration,'total'=>$sum,'count'=>$count] as $k=>$value)
                check(empty($rules[$k])||$value<=$rules[$k],'تجاوز حد المغادرات المسموح');
            if(isset($rules['retro']))check($start>=time()-$rules['retro']*86400,'انتهت مهلة المغادرة');
            if(!empty($rules['lead']))check($start>=time()+60*$rules['lead'],'يلزم تقديم الطلب مسبقاً');
            $data+=compact('start','finish','slot','purpose');break;
        case 'correction':
            $key=$slot.'-'.$p['movement'];
            check(in_array($p['movement'],['in','out','exit','return'],true));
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
    if($status==='approved'&&$r['type']!=='leave'){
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
            'decision'=>'قرار الطلب #'.$r['ref'],
            'trip'=>!empty($r['cancelled'])?'إلغاء تكليف الجولة':'تعديل تكليف الجولة · '.$r['clock'],
            'notice'=>$r['text'],
            'result'=>in_array($r['outcome'],['inside','escort'])?'':'تعذر التسجيل · يمكنك تقديم طلب تصحيح',
            default=>''
        };
        if($text)$out[]=['day'=>$r['day'],'text'=>$text,'status'=>$r['status']??''];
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
function dispatch($op,$p){
    $GLOBALS['oaRead']=[];
    $c=config();$uid=get_current_user_id();
    $self=actor();
    $me=(string)($self->employee_id??'');
    $d=dateOK($p['day']??today());
    if($op==='ledger'){
        $target=$p['employee']??$me;
        allow(is_string($target)&&$target!==''&&($target===$me?can('self'):(can('leave')&&scope($c,$target)&&isset(roster()[$target]))));
        return ledger($c,$target,$d);
    }
    if($op==='rounds')return transportMonth($c,$d);
    if($op==='trips')return transportCatalog($c,$d);
    if(in_array($op,['settings','publish','draft'],true)){
        allow(can('configure')&&can('manage_sites')&&can('manage_schedules'));
        $live=last(rows('config'));
        $version=$live['id']??0;
        $draft=last(rows('draft','admin:'.$uid));
        if(($draft['base']??null)!=$version||!$draft)$draft=[];
        if($op==='settings')return ['campus'=>CAMPUS,'calendar'=>calendarInfo(),'settings'=>$c,'staff'=>settingsStaff(),
            'version'=>$version,'published'=>$live['stamp']??null,'author'=>$live['actor']??null,
            'draft'=>$draft['settings']??null,'revision'=>$draft['id']??0];
        check(($p['version']??null)==(last(rows('config'))['id']??0),'تغيّرت الإعدادات',409);
        check(($p['revision']??0)==($draft['id']??0),'تم تعديل المسودة. أعد تحميل الصفحة',409);
        $settings=$p['settings']??null;
        if(is_array($settings))unset($settings['_version'],$settings['_published']);
        check(is_array($settings)&&strlen(wp_json_encode($settings))<1000000);
        if(isset($settings['sites']['school'])){
            $settings['sites']['school']=CAMPUS+$settings['sites']['school'];
        }
        if($op==='draft'){
            foreach(['plans','sites','pilot','balances','scope'] as $field)check(is_array($settings[$field]??null));
            return ['revision'=>put('draft','admin:'.$uid,today(),['settings'=>$settings,'base'=>$version])];
        }
        validate($settings);
        validateLeave($settings);
        return put('config','',today(),compact('settings')+['reason'=>note($p)]);
    }
    if($op==='monitor'||$op==='export')return monitor($c,$d,$p,$op==='export');
    if($op==='state'){
        $caps=array_values(array_filter(array_keys(CAPS),__NAMESPACE__.'\can'));
        check($caps,'يلزم ربط حسابك بموظف نشط ومنح صلاحية دوامي. راجع مسؤول الحسابات.',403);
        $base=compact('caps')+['today'=>today(),'now'=>time(),'mode'=>$c['mode']];
        if(!$self||!can('self'))return $base;
        $b=device($me);
        $previous=date('Y-m-d',strtotime("$d -1 day"));
        $y=day($c,$me,$previous,$base['now']);
        $current=day($c,$me,$d,$base['now']);
        if($d===today()&&$y['actions'])$current=$y;
        $history=[];
        if(isset($p['month']))foreach(monthDays($d) as $date)$history[]=day($c,$me,$date);
        return $base+['person'=>['uid'=>$uid,'eid'=>$me,'name'=>$self->display_name],'device'=>$b['status'],'code'=>$b['status']==='pending'?$b['code']:null,
            'eligible'=>$c['mode']==='active'||($c['mode']==='pilot'&&in_array($me,$c['pilot'],true)),
            'requests'=>array_values(requests($me,substr($d,0,7).'-01',date('Y-m-t',strtotime($d)))),
            'notices'=>notices($me,$d),'balance'=>balance($c,$me,substr($d,0,4)),'history'=>$history,'day'=>$current];
    }
    $e=$p['employee']??$me;
    allow(is_string($e)&&$e!==''&&($e===$me||isset(roster()[$e])));
    if($e===$me)allow(can('self'));
    else allow(scope($c,$e)&&in_array($op,['period','trip','browser','decide','request','adjust','evidence','milestone'],true));
    switch($op){
        case 'milestone':return milestone($c,$e,$d,$p);
        case 'adjust':return adjustLeave($c,$e,$d,$p);
        case 'evidence':return evidence($e,$p);
        case 'enroll':return enroll($c,$e);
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

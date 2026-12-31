<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;

const ALERT_MINIMUM=10;
const ALERT_PERCENT=80;

function dayNotice($e,$d){
    return last(rows('day_notice',$e,$d,$d))['outcome']??'normal';
}
function absenceWindowEnded($slots,$c,$date=null){
    $end=max(array_column($slots,'finish'))+($c['window']??0)*60;
    return $end<max(time(),at($date??today(),'00:00'));
}
function anomaly($required,$missing){
    return $required>=ALERT_MINIMUM && $missing*100 >= ALERT_PERCENT*$required;
}
function groupNames($policy,$e){
    $names=[];
    foreach($policy['calendarRules']['groups']??[] as $g)
        if(in_array($e,$g['staff'],true))$names[$g['id']]=$g['name'];
    return $names;
}
// Freeze recipients at decision time. A later transfer never changes a past decision.
function decideNotice($c,$d,$p){
    allow(can('leave')&&can('view'));
    check($d<=today(),'اختر اليوم أو يوماً سابقاً');
    $reason=note($p);
    $outcome=$p['outcome']??'';
    $groups=$p['groups']??null;
    check(is_array($groups)&&in_array($outcome,['closed','outage','normal'],true));
    $policy=workPolicy($c,$d);
    $known=array_column($policy['calendarRules']['groups']??[],'id');
    foreach($groups as $id)check(is_string($id)&&in_array($id,$known,true),'اختر مجموعة متاحة');
    $targets=[];
    foreach(reportStaff(substr($d,0,7).'-01',date('Y-m-t',strtotime($d))) as $u){
        $e=(string)$u['eid'];
        if(!scope($c,$e)||$u['uid']==get_current_user_id())continue;
        if($groups&&!array_intersect($groups,array_keys(groupNames($policy,$e))))continue;
        $prior=dayNotice($e,$d);
        if($prior===$outcome)continue;
        if($prior==='normal'&&($outcome==='normal'||!schedule($c,$e,$d)))continue;
        editable($e,$d);
        if($outcome==='closed'){
            if(rows('event',$e,$d,$d))continue;
            foreach(requests($e,$d,$d) as $r)if($r['status']==='approved'&&$r['type']!=='objection')continue 2;
        }
        $targets[]=$e;
    }
    check($targets,'لا توجد أيام مؤهلة ضمن نطاقك. يُستثنى حسابك والحضور والطلبات المعتمدة عند التعطيل.',409);
    foreach($targets as $e)put('day_notice',$e,$d,compact('outcome','reason','groups'));
    return count($targets);
}
function attemptEvidence($e,$d,$r=null){
    $nearest=null;$distance=1801;
    $results=[];
    foreach(rows('result',$e,$d,$d) as $result)$results[$result['ref']]=$result;
    foreach(rows('attempt',$e,$d,$d) as $a){
        $result=$results[$a['id']]??[];
        $outcome=$result['outcome']??'pending';
        if($r){
            $diff=abs((int)$a['stamp']-$r['effective']);
            if($a['key']!==$r['key']||$diff>1800||$diff>=$distance)continue;
            if(!empty($r['attempt'])&&$a['id']!=$r['attempt'])continue;
            $distance=$diff;
        }elseif(in_array($outcome,['inside','escort'],true)){
            continue;
        }
        $nearest=['ref'=>$a['id'],'stamp'=>$a['stamp'],'outcome'=>$outcome,'accuracy'=>$result['metrics']['accuracy']??null];
    }
    return $nearest;
}
function bulkEligible($c,$e,$r){
    if($r['status']!=='pending'||!empty($r['recommend'])&&empty($r['recommendation']))return false;
    if($r['type']==='correction'){
        $proof=attemptEvidence($e,$r['day'],$r);
        return $proof && in_array($proof['outcome'],['inside','escort'],true)
            && $proof['stamp']==$r['effective'] && !empty($r['attempt']);
    }
    if($r['type']!=='leave'||($r['classification']??'')!=='paid'||!can('leave')||!empty($r['over']))return false;
    $b=balance($c,$e,$r['day'])[$r['category']]??[];
    return ($b['classification']??'')==='paid'&&empty($b['open'])&&($b['available']??-1)>=0
        && ($b['pending']??0)>=($r['units']??1);
}
function auditText($r){
    $label=['diagnostic'=>'رُصدت مشكلة تقنية','attempt'=>'بدأت محاولة تسجيل','event'=>'سُجّلت حركة دوام',
        'decision'=>'اتُخذ قرار بشأن طلب','request'=>'قُدّم طلب','period'=>'تغيّرت مرحلة اعتماد الشهر',
        'browser'=>'تغيّرت حالة المتصفح','adjust'=>'عُدّل رصيد الإجازات','verdict'=>'رُوجعت حالة الدوام',
        'day_notice'=>'تغيّرت حالة اليوم','result'=>'انتهت محاولة تسجيل','trip'=>'عُدّل تكليف جولة'];
    $actor=function_exists('get_userdata')?get_userdata((int)$r['actor']):null;
    return ($label[$r['kind']]??'حُفظ إجراء إداري').' · '.($actor->display_name??'النظام').' · #'.$r['id'];
}

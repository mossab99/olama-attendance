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
    $target=$p['target']??null;
    if($target!==null)allow(is_string($target)&&$target!==''&&scope($c,$target));
    $targets=$skipped=$locked=[];
    foreach(reportStaff(substr($d,0,7).'-01',date('Y-m-t',strtotime($d))) as $u){
        $e=(string)$u['eid'];
        if(!scope($c,$e)||($target!==null&&$target!==$e))continue;
        if($groups&&!array_intersect($groups,array_keys(groupNames($policy,$e))))continue;
        $entry=['eid'=>$e,'name'=>$u['name']];
        $prior=dayNotice($e,$d);
        $why='';
        if($u['uid']==get_current_user_id())$why='حسابك الشخصي';
        elseif($prior===$outcome)$why='لا تغيير';
        elseif($prior==='normal'&&!schedule($c,$e,$d))$why='لا يوجد جدول';
        elseif(!in_array(period($e,$d)['stage']??'open',['open','reopen'],true))$locked[]=$u['name'].' ('.$e.')';
        elseif($outcome==='closed'){
            if(rows('event',$e,$d,$d))$why='توجد حركات تسجيل';
            else foreach(requests($e,$d,$d) as $r)
                if($r['status']==='approved'&&!in_array($r['type'],['leave','objection'],true))$why='طلب معتمد';
        }
        if($why)$skipped[]=$entry+['reason'=>$why];
        else $targets[]=$e;
    }
    check(!$locked,'لم يُطبّق القرار على أحد. الفترة قيد الاعتماد أو مغلقة لدى '.implode('، ',$locked),409);
    foreach($targets as $e)put('day_notice',$e,$d,compact('outcome','reason','groups'));
    return ['affected'=>count($targets),'skipped'=>$skipped];
}

// Frozen days retain their original charge treatment across later policy changes.
function exemptCharge($c,$e,$d){
    $period=period($e,$d);
    if(isset($period['snapshot'][$d])&&$period['stage']!=='reopen'){
        $r=$period['snapshot'][$d];
        return !empty($r['excluded'])||!empty($r['closure'])||!empty($r['credited']);
    }
    if($d<($c['reviewStart']??''))return true;
    $notice=dayNotice($e,$d);
    return $notice==='closed'||($notice==='outage'&&hasCredit($e,$d));
}
// Match the exact notice so a second outage never revives an old credit.
function hasCredit($e,$d){
    $notice=last(rows('day_notice',$e,$d,$d));
    if(($notice['outcome']??'')!=='outage')return false;
    $credit=last(rows('outage_credit',$e,$d,$d));
    return !empty($credit['credit'])&&$credit['notice']==$notice['id'];
}
function decideCredit($c,$d,$p){
    allow(can('leave')&&can('view'));
    $reason=note($p);$credit=$p['credit']??null;$ids=$p['employees']??[];
    check($d<=today()&&is_bool($credit)&&is_array($ids)&&$ids,'اختر الموظفين بعد مراجعة محاولاتهم');
    $staff=reportStaff(substr($d,0,7).'-01',date('Y-m-t',strtotime($d)));
    $batch=[];
    foreach($ids as $e){
        allow(is_string($e)&&isset($staff[$e])&&scope($c,$e)&&$staff[$e]['uid']!=get_current_user_id());
        editable($e,$d);
        $n=last(rows('day_notice',$e,$d,$d));
        check(($n['outcome']??'')==='outage'&&hasCredit($e,$d)!==$credit,'تغيّرت حالة العطل. حدّث الصفحة',409);
        if($credit){
            $r=day($c,$e,$d);
            check($r['missing']&&!$r['conflict']&&$r['slots']&&!$r['leave'],'راجع حركات الموظف '.$staff[$e]['name'],409);
        }
        $batch[$e]=$n['id'];
    }
    foreach($batch as $e=>$notice)put('outage_credit',(string)$e,$d,compact('notice','credit','reason'));
    return count($batch);
}
function failedAttempts($e,$d){
    $results=$out=[];
    foreach(rows('result',$e,$d,$d) as $r)$results[$r['ref']]=$r;
    foreach(rows('attempt',$e,$d,$d) as $a){
        $r=$results[$a['id']]??[];
        if(in_array($r['outcome']??'',['inside','escort'],true))continue;
        $out[]=['ref'=>$a['id'],'stamp'=>$a['stamp'],'outcome'=>$r['outcome']??'pending','accuracy'=>$r['metrics']['accuracy']??null];
    }
    foreach(rows('diagnostic',$e,$d,$d) as $r){
        if(!empty($r['attempt'])||!in_array($r['reason']??'',['network','window','unrecognized','throttled','expiredAttempt','changed'],true))continue;
        $out[]=['ref'=>$r['id'],'stamp'=>$r['stamp'],'outcome'=>$r['reason'],'accuracy'=>null];
    }
    return $out;
}
// Collect a person once per population. Whole-school alerts take precedence.
function alertMember(&$counts,$c,$u,$missing,$attempted){
    $e=(string)$u['eid'];
    foreach(['*'=>'']+groupNames($c,$e) as $id=>$name){
        $counts[$id]??=['group'=>$id==='*'?'':(string)$id,'name'=>$name,'required'=>0,'missing'=>0,'failed'=>[],'none'=>[]];
        $counts[$id]['required']++;
        if(!$missing)continue;
        $counts[$id]['missing']++;
        $counts[$id][$attempted?'failed':'none'][]=['eid'=>$e,'name'=>$u['name']];
    }
}
function alertRows($counts,$day){
    $list=[];
    foreach($counts as $x){
        if(!anomaly($x['required'],$x['missing']))continue;
        $list[]=$x+['day'=>$day,'suggestOutage'=>count($x['failed'])>count($x['none'])];
        if($x['group']==='')break;
    }
    return $list;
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
        'outage_credit'=>'مراجعة احتساب ساعات العطل التقني','day_notice'=>'تغيّرت حالة اليوم','result'=>'انتهت محاولة تسجيل','trip'=>'عُدّل تكليف جولة'];
    $actor=function_exists('get_userdata')?get_userdata((int)$r['actor']):null;
    return ($label[$r['kind']]??'حُفظ إجراء إداري').' · '.($actor->display_name??'النظام').' · #'.$r['id'];
}

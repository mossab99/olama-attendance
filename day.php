<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;

require_once __DIR__.'/day-review.php';
require_once __DIR__.'/work-calendar.php';
require_once __DIR__.'/leave-policy.php';
require_once __DIR__.'/attendance-status.php';

function at($day,$clock){
    check(is_string($clock)&&preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/D',$clock));
    return (new \DateTimeImmutable("$day $clock",new \DateTimeZone('Asia/Amman')))->getTimestamp();
}
function geo($site,$reading,$now,$clock=[],&$outsideBand=null){
    foreach(['lat'=>90,'lng'=>180,'accuracy'=>100000,'timestamp'=>PHP_INT_MAX] as $key=>$limit){
        $v=$reading[$key]??null;
        if(!(is_int($v)||is_float($v))||!is_finite($v)||abs($v)>$limit)return 'invalid';
    }
    $ageMs=$now*1000-$reading['timestamp']+($clock['appliedMs']??0);
    if(!empty($clock['reject'])||$ageMs>30000||$ageMs< -5000)return 'stale';
    $a=$reading['accuracy'];
    if($a<=0||$a>$site['accuracy'])return 'inaccurate';
    $x=deg2rad($site['lat']);$y=deg2rad($reading['lat']);
    $h=sin(($x-$y)/2)**2+cos($x)*cos($y)*sin(deg2rad($site['lng']-$reading['lng'])/2)**2;
    $d=12742000*asin(sqrt(min(1,$h)));
    if($d-$a>$site['radius'])$outsideBand=min(500,max(10,10*(int)round(($d-$site['radius'])/10)));
    return $d+$a<=$site['radius']+1e-6?'inside':($d-$a>$site['radius']?'outside':'boundary');
}
function validateClockTolerance($c){
    check(!array_key_exists('clockTolerance',$c)||in_array($c['clockTolerance'],CLOCK_TOLERANCES,true),'اختر 30 أو 60 أو 120 ثانية لفرق توقيت الجهاز');
}
function validate($c){
    validateClockTolerance($c);
    check(in_array($c['mode']??'', ['off','pilot','active','suspended'],true));
    foreach(['scope','sites','plans','pilot','balances'] as $k)check(is_array($c[$k]??null));
    foreach(['validity'=>730,'window'=>240,'late'=>120,'early'=>120] as $k=>$limit)
        check(is_int($c[$k]??null)&&$c[$k]>=($k==='late'||$k==='early'?0:1)&&$c[$k]<=$limit);
    foreach($c['sites'] as $s){
        foreach(['lat'=>90,'lng'=>180,'radius'=>5000,'accuracy'=>500] as $key=>$limit)
            check(is_numeric($s[$key]??null)&&abs($s[$key])<=$limit,['lat'=>'تحقق من خط العرض','lng'=>'تحقق من خط الطول والفاصلة العشرية','accuracy'=>'الدقة يجب ألا تتجاوز 500 متر','radius'=>'نصف القطر يجب ألا يتجاوز 5000 متر'][$key]);
        check($s['accuracy']>0&&$s['radius']>0);
    }
    foreach(array_merge([$c['pilot']],array_values($c['scope'])) as $ids)
        foreach($ids as $e)check(is_string($e)&&knownStaff($e),'رقم الموظف غير صحيح');
    foreach($c['balances'] as $types) foreach($types as $n)check(is_int($n)&&$n>=0);
    validateRecipients($c);
    foreach($c['permissions']??[] as $v)check(is_int($v)&&$v>=0&&$v<=44640,'تحقق من حدود المغادرات');
    check(($c['permissions']['daily']??1)<=9,'الحد اليومي للمغادرات لا يتجاوز 9');
    $seen=[];
    foreach(array_merge($c['plans'],validatedCalendarPlans($c)) as $plan){
        $from=dateOK($plan['from']);$to=dateOK($plan['to']);check($from<=$to);
        check(is_array($plan['days'])&&is_array($plan['shifts'])&&is_array($plan['staff']));
        $end=0;
        foreach($plan['shifts'] as $shift){
            [$a,$b,$site]=$shift;
            $start=at($from,$a);$finish=at($from,$b);
            check(isset($c['sites'][$site])&&$finish!==$start&&$start>=$end,'تداخل الفترات أو موقع غير معروف');
            $end=$finish+($finish<$start?86400:0);
        }
        foreach($plan['staff'] as $e){
            check(is_string($e)&&knownStaff($e),'موظف غير معروف');
            if(isset($plan['saturday']))
                check(annualCategory(entitlements($c,$e))!==null,'حدّد رصيداً سنوياً للموظف قبل تكليف السبت · '.roster()[$e]['name']);
            foreach($plan['days'] as $weekday){
                check(is_int($weekday)&&$weekday>=0&&$weekday<=6);
                foreach($seen[$e][$weekday]??[] as [$l,$r,$priority])
                    check($r<$from||$l>$to||$priority!==($plan['priority']??0),'تعارض جداول بنفس الأولوية');
                $seen[$e][$weekday][]=[$from,$to,$plan['priority']??0];
            }
        }
    }
    if($c['mode']==='pilot')foreach($c['pilot'] as $id)check(isset($seen[$id]),'أضف كل مشارك في التجربة إلى جدول دوام');
    if(in_array($c['mode'],['pilot','active']))check($seen&&$c['sites']&&($c['mode']==='active'||$c['pilot']),'أكمل إعداد الموقع والجدول والتجربة');
}
function schedule($c,$e,$d,&$calendar=null){
    $c=workPolicy($c,$d);
    $plan=calendarDate($c,$e,$d);
    if(!isset(roster()[$e])&&!in_array($e,array_column($c['calendarRules']['service']??[],'eid'),true)&&$d>lastPunch($e))
        $plan=['type'=>'inactive','name'=>'','shifts'=>[]];
    $notice=dayNotice($e,$d);
    if($notice==='closed'&&$plan['type']!=='inactive')$plan=['type'=>'holiday','kind'=>'official','name'=>'تعطيل رسمي','shifts'=>[]];
    $calendar=['notice'=>$notice]+array_diff_key($plan,['shifts'=>1]);
    $slots=[];
    foreach($plan['shifts'] as [$a,$b,$site]){
        $start=at($d,$a);$end=at($d,$b);
        $finish=$end+($end<$start?86400:0);
        $slots[]=compact('start','finish','site')+['campusStart'=>$start,'campusEnd'=>$finish];
    }
    return $slots;
}
function trips($year,$dir){
    static $cache=[];
    if(!class_exists('Olama_Transportation_Shared_Trips'))return [];
    $key=$year.$dir;
    if(!isset($cache[$key])){
        $cache[$key]=[];
        foreach(\Olama_Transportation_Shared_Trips::list_for_context($year,$dir) as $t)
            if($t['status']==='published')$cache[$key][$t['id']]=array_intersect_key($t,array_flip(['id','bus_id','bus_number','bus_trip_number','companion_user_id','driver_user_id']));
    }
    return $cache[$key];
}
function assignments($d){
    if(isset($GLOBALS['oaRead']['trips'][$d]))return $GLOBALS['oaRead']['trips'][$d];
    $out=[];
    foreach(rows('trip',null,$d,$d) as $r)$out[$r['direction'].':'.$r['trip']]=$r;
    return $GLOBALS['oaRead']['trips'][$d]=array_filter($out,fn($a)=>empty($a['cancelled']));
}
function requests($e,$from=null,$to=null){
    $out=[];
    $list=array_merge(rows('request',$e,$from,$to),rows('decision',$e,$from,$to));
    foreach($list as $r){
        if($r['kind']==='request')$out[$r['id']]=$r+['status'=>'pending'];
        if($r['kind']==='decision'&&isset($out[$r['ref']])){
            $out[$r['ref']]['history'][]=$r;
            if($r['status']==='recommended'){
                $out[$r['ref']]['recommendation']=$r;
                continue;
            }
            $out[$r['ref']]['status']=$r['status'];
            $out[$r['ref']]['decision']=$r;
        }
    }
    return $out;
}
function period($e,$d){return last(rows('period',$e,substr($d,0,7).'-01',substr($d,0,7).'-01'));}
function editable($e,$d){
    check(in_array(period($e,$d)['stage']??'open',['open','reopen'],true),'الفترة قيد الاعتماد أو مغلقة',409);
}
function day($c,$e,$d,?int $now=null){
    $now??=time();
    $state=period($e,$d);
    if(isset($state['snapshot'][$d])&&$state['stage']!=='reopen')return $state['snapshot'][$d];
    $start=$c['reviewStart']??'';
    $c=['reviewStart'=>$start]+workPolicy($c,$d);
    $slots=schedule($c,$e,$d,$calendar);
    $partial='';$leaveClass='';$coverage=false;$conflict=false;$leave=false;$pending=0;$events=[];$permissions=[];$approved=0;
    foreach(assignments($d) as $a){
        if($a['employee']!==$e)continue;
        $dir=$a['direction'];$field=$dir==='morning'?'start':'finish';
        $i=$dir==='morning'?0:count($slots)-1;
        $coverage=true;
        if(!isset($slots[$i])){$conflict=true;continue;}
        if(($a['source']??'catalog')!=='manual'&&$d>=today()){
            $catalog=trips($a['year'],$dir)[$a['trip']]??null;
            if(!$catalog||$catalog['bus_id']!=$a['bus_id']||$catalog['bus_trip_number']!=$a['round'])$conflict=true;
        }
        $slots[$i][$field]=at($d,$a['clock']);
        $slots[$i][$dir]=['bus'=>$a['bus'],'trip'=>$a['trip'],'version'=>$a['id'],'window'=>$a['window']??$c['window'],'round'=>$a['round'],'replacement'=>!empty($a['prior'])];
    }
    foreach(rows('event',$e,$d,$d) as $r)$events[$r['key']]=$r['effective'];
    foreach(requests($e,$d,$d) as $r){
        if($r['status']==='pending')$pending++;
        if($r['status']!=='approved')continue;
        switch($r['type']){
            case 'leave':
                $leave=($r['part']??'full')==='full';
                $partial=$leave?'':$r['part'];
                $leaveClass=$r['classification']??'paid';
                if($coverage)$conflict=true;
                break;
            case 'correction':$events[$r['key']]=$r['effective'];break;
            case 'permission':$permissions[$r['slot']][]=$r;break;
            case 'overtime':$approved+=$r['minutes']*60;break;
        }
    }
    $permissionStats=[];$segments=null;$stops=[];
    $excluded=$d<$start;
    $credited=!$excluded&&$calendar['notice']==='outage'&&hasCredit($e,$d);
    $closure=$calendar['notice']==='closed';
    $saturday=isset($calendar['saturday']);
    if($saturday){
        $calendar['eligible']=recordingOn($c,$e,$d,$calendar['notice'])&&!$leave&&!$partial;
        // Keep today's punch window accessible. An unused Saturday is settled
        // by the monthly leave rule, never by the daily absence workflow.
        if(!$events&&!$leave&&!$partial&&!$coverage&&!$permissions&&$now>=$slots[0]['finish']){
            $slots=[];
            $calendar['type']='rest';
        }
    }
    $absence=!$saturday&&!$excluded&&$calendar['notice']==='normal'&&$slots&&!$leave&&!$partial&&!$events?dayVerdict($e,$d,'absence')['outcome']??null:null;
    $pay=!$excluded&&!$credited&&!$closure&&($leave||$partial||$permissions||$absence)?payEffects($c,$e,$d,$d)[$d]??null:null;
    // A converted day charges a leave unit, so its time away is never a deficit too.
    $converted=$pay['converted']??0;$proposed=$pay['proposed']??0;
    $durations=[];
    $running=$settled=$required=$worked=$late=$beyond=$early=$missing=$credit=0;
    $actions=[];$nextAction=$missedAction=null;
    foreach($slots as $i=>&$s){
        if($leave||$partial){
            $s['start']=$s['campusStart'];$s['finish']=$s['campusEnd'];
            unset($s['morning'],$s['afternoon']);
        }
        if($partial){
            if(count($slots)!==1)$conflict=true;
            $half=intdiv($s['finish']-$s['start'],2);
            $credit+=$half;$required+=$half;$settled+=$half;
            if($partial==='first')$s['start']+=$half;
            else $s['finish']-=$half;
        }
        $a=$s['start'];$b=$s['finish'];
        if($b<=$a||($leave&&(isset($s['morning'])||isset($s['afternoon']))))$conflict=true;
        $required+=max(0,$b-$a);
        if($leave)continue;
        $in=$events["$i-in"]??null;$out=$events["$i-out"]??null;
        $s['in']=$in;$s['out']=$out;
        $temps=[];$opening=$closing=$current=null;
        foreach($permissions[$i]??[] as $p){
            match(permitMode($p)){'late'=>$opening=$p,'early'=>$closing=$p,default=>$temps[]=$p};
        }
        usort($temps,fn($x,$y)=>$x['start']<=>$y['start']);
        $settle=function($p,$covered,$actual)use(&$credit,&$permissionStats,$converted){
            $free=$converted&&!empty($p['convert']);
            $counted=$free?$actual:(($p['pay']??'paid')==='unpaid'?0:$covered);
            $credit+=$counted;
            $permissionStats[]=['purpose'=>$p['purpose']??'personal','name'=>$p['permitName']??'','allowed'=>$p['finish']-$p['start'],
                'actual'=>$actual,'credited'=>$counted,'excess'=>max(0,$actual-$covered)];
        };
        if($opening){
            $covered=$in?max(0,min($in,$opening['finish'])-$a):0;
            $a=$opening['finish'];
            $s['authorizedStart']=$a;
            $settle($opening,$covered,$in?max(0,$in-$s['start']):0);
        }
        if($closing){
            $b=$closing['start'];
            $s['authorizedFinish']=$b;
        }
        $late+=$in?max(0,$in-$a):0;
        $beyond+=$in?max(0,$in-$a-$c['late']*60):0;
        $early+=$out?max(0,$b-$out-$c['early']*60):0;
        $steps=['in'=>[$a,isset($s['morning'])]];
        $away=0;$previous=null;$breaks=[];
        foreach($temps as $p){
            [$exitKey,$returnKey]=permitKeys($p);
            $steps[explode('-',$exitKey)[1]]=[$p['start'],false];
            $steps[explode('-',$returnKey)[1]]=[$p['finish'],false];
            $x=$events[$exitKey]??null;$y=$events[$returnKey]??null;
            $breaks[]=['limit'=>$p['finish'],'exit'=>$x,'return'=>$y,'name'=>$p['permitName']??''];
            if($x&&!$y)$current=$x;
            $covered=$actual=0;
            if($x&&$y){
                if($x>=$y||$x<$in||($out&&$y>$out)||($previous&&$x<$previous))$conflict=true;
                $previous=$y;
                $actual=max(0,$y-$x);
                $away+=$actual;
                $covered=max(0,min($y,$p['finish'])-max($x,$p['start']));
            }
            $settle($p,$covered,$actual);
        }
        if($closing)$settle($closing,$out?max(0,$s['finish']-max($out,$closing['start'])):0,$out?max(0,$s['finish']-$out):0);
        if($breaks)$s['breaks']=$breaks;
        $s['awaySince']=$out?null:$current;
        if(isset($s['morning'])||isset($s['afternoon'])){
            $stops=confirmedStops($e,$d,$s);
            $segments=escortSegments($s,$stops,$away);
        }
        $steps['out']=[$b,isset($s['afternoon'])];
        $durations[$i]=null;
        if($in&&$out){
            if($in>=$out)$conflict=true;
            $durations[$i]=max(0,$out-$in-$away);
            $worked+=$durations[$i];
        }
        if($in&&!$out&&$now<$b){
            $durations[$i]=max(0,($current??$now)-$in-$away);
            $running+=$durations[$i];
        }
        if($out||$now>=$b)$settled+=max(0,$s['finish']-$s['start']);
        foreach($steps as $key=>[$due,$bus]){
            $id="$i-$key";
            if(isset($events[$id]))continue;
            if($saturday&&!$in&&$key==='out')continue;
            $missing++;
            if($key==='in'&&$out){$missedAction??=$id;continue;}
            if($key==='out'&&$current)continue;
            $exits=str_starts_with($key,'exit');$returns=str_starts_with($key,'return');
            if(($exits||$returns)&&(!$in||$out||($returns&&!isset($events[str_replace('return','exit',$id)]))))continue;
            if($exits&&($current||isset($events[str_replace('exit','return',$id)])))continue;
            $window=($bus?$s[$key==='in'?'morning':'afternoon']['window']:$c['window'])*60;
            $opens=$due-$window;
            $closes=$due+$window;
            // Keep campus punches available during the shift. Escort and permission
            // taps retain their own windows, including on mixed school/bus days.
            if($key==='in'&&!$bus)$closes=min($b,$s['campusEnd'])-1;
            if($key==='out'){
                if(!$in)$opens=max($opens,$b-$c['early']*60);
                elseif(!$bus)$opens=max($in+1,min($opens,max($a,$s['campusStart'])));
            }
            $action=['key'=>$id,'due'=>$due,'gps'=>!$bus,'site'=>$s['site'],'opens'=>$opens,'closes'=>$closes];
            if($key==='out'&&!$bus&&$in)$action['earlyUntil']=$b-$c['early']*60;
            if($now>$closes)$missedAction??=$id;
            elseif($now>=$opens)$actions[]=$action;
            elseif(!$nextAction||$opens<$nextAction['opens'])$nextAction=$action;
        }
    }
    unset($s);
    foreach($events as $eventKey=>$stamp){
        if(!isset($slots[(int)explode('-',$eventKey)[0]]))$conflict=true;
    }
    if($leave){$credit=$required;if($events)$conflict=true;}
    // A decided absence is charged as a day or excused. It is not a missing punch.
    if($absence){$credit=$required;$missing=0;$actions=[];$nextAction=null;}
    if($conflict){$actions=[];$nextAction=$missedAction=null;}
    // A scheduled permission takes precedence over an early final checkout.
    usort($actions,fn($x,$y)=>[($x['earlyUntil']??0)>$now,abs($now-$x['due'])]<=>[($y['earlyUntil']??0)>$now,abs($now-$y['due'])]);
    $extra=max(0,$worked-$required);
    $deficit=max(0,$settled-$worked-$credit);
    $approved=min($extra,$approved);
    if($saturday&&!$events&&!$leave&&!$partial){
        $missing=$deficit=$required=0;
        $missedAction=null;
    }
    if($excluded||$credited){
        $missing=$deficit=$late=$beyond=$early=0;
        $missedAction=null;
        if($excluded)$required=$credit=0;
        else $credit=max(0,$required-$worked);
    }
    $row=compact('excluded','credited','closure','pay','absence','proposed','calendar','durations','permissionStats','segments','stops','partial','leaveClass','running','d','slots','events','leave','pending','conflict','missing','actions','nextAction','missedAction','required','worked','credit','late','beyond','early','deficit','extra','approved');
    return $row+classifyDay($row,$now);
}

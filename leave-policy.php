<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;

require_once __DIR__.'/saturday.php';

// Leave rules resolve in three layers: employee exception, then the policy of the
// employee or group, then the definition of the leave type. Configurations without a
// `leave` section keep their per-employee balances exactly as before.
const LEAVE_FIELDS=['classification','annual','half','calendar','recommend','evidence','limit','retro'];
const DEFAULT_PERMITS=[
    ['id'=>'personal','name'=>'مغادرة شخصية','mode'=>'temp','pay'=>'paid','limited'=>true,'converts'=>true],
    ['id'=>'medical','name'=>'موعد طبي','mode'=>'temp','pay'=>'paid','limited'=>true,'converts'=>true],
    ['id'=>'official','name'=>'مغادرة رسمية','mode'=>'temp','pay'=>'paid','limited'=>true,'converts'=>false],
    ['id'=>'late','name'=>'إذن تأخر','mode'=>'late','pay'=>'paid','limited'=>true,'converts'=>true],
    ['id'=>'early','name'=>'انصراف مبكر','mode'=>'early','pay'=>'paid','limited'=>true,'converts'=>true],
    ['id'=>'outside','name'=>'مهمة خارجية مع عودة','mode'=>'temp','pay'=>'paid','limited'=>true,'converts'=>false],
];
const LIMIT_FIELDS=['minutes'=>1440,'daily'=>9,'count'=>366,'total'=>44640,'lead'=>44640,'retro'=>366];

function leaveSetup($c){
    return ($c['leave']??[])+['year'=>'calendar','types'=>[],'permits'=>[],'policies'=>[],'limits'=>[]];
}
function permitTypes($c){
    return array_column(leaveSetup($c)['permits']?:DEFAULT_PERMITS,null,'id');
}
function policyOf($c,$e){
    $setup=leaveSetup($c);$group=null;$ids=[];
    if(!$setup['policies'])return null;
    foreach($c['calendarRules']['groups']??[] as $g)if(in_array($e,$g['staff'],true))$ids[]=$g['id'];
    foreach($setup['policies'] as $p){
        if(in_array($e,$p['staff']??[],true))return $p;
        if(array_intersect($p['groups']??[],$ids))$group??=$p;
    }
    return $group;
}
// Returns [type => complete rule]. `opening` is the entitlement for one leave year.
function entitlements($c,$e){
    $types=array_column(leaveSetup($c)['types'],null,'id');
    $base=['monthly'=>0,'carryYear'=>0,'carry'=>0,'expires'=>12,'limit'=>0,'retro'=>36600,'half'=>false,
        'classification'=>'paid','annual'=>false,'recommend'=>false,'evidence'=>false,'calendar'=>false,
        'eligible'=>'','until'=>'','sla'=>48,'retain'=>90,'delegate'=>0,'delegateEnd'=>'',
        'grant'=>'full','open'=>false,'over'=>'block'];
    $define=fn($k)=>array_intersect_key($types[$k]??[],array_flip(LEAVE_FIELDS));
    $out=[];
    $policy=policyOf($c,$e);
    foreach($policy['entitlements']??[] as $x){
        $k=(string)$x['type'];
        $out[$k]=['opening'=>$x['days'],'name'=>$types[$k]['name']??$k]+
            array_intersect_key($x,array_flip(['grant','open','over']))+$define($k)+$base;
        if($out[$k]['annual']&&$policy['basis']==='flex'&&!empty($policy['senior']['years']))$out[$k]['senior']=$policy['senior'];
    }
    foreach($c['balances'][$e]??[] as $k=>$n){
        $k=(string)$k;
        $own=$c['leaveRules'][$e][$k]??[];
        // An unset carry year keeps its earlier meaning, the current calendar year.
        $own+=['carryYear'=>(int)substr(today(),0,4)];
        $out[$k]=['opening'=>$n,'name'=>$types[$k]['name']??$k]+$own+
            array_diff_key($out[$k]??[],['opening'=>1,'name'=>1,'senior'=>1])+$define($k)+$base;
    }
    return $out;
}
// Continuous service starts with the recorded service period, else the appointment date.
function serviceStart($c,$e,$d){
    $periods=array_filter($c['calendarRules']['service']??[],fn($s)=>$s['eid']===$e&&$s['from']<=$d);
    if($periods)return max(array_column($periods,'from'));
    static $dates=null;
    $dates??=array_column(calendarStaff(array_values(roster())),'appointed','eid');
    $date=(string)($dates[$e]??'');
    return $date!==''&&strtotime($date)&&strtotime($date)>0?date('Y-m-d',strtotime($date)):'';
}
// The higher entitlement covers the whole leave year in which the years are completed.
function isSenior($c,$e,$senior,$reached){
    if(empty($senior['years']))return false;
    $start=serviceStart($c,$e,$reached);
    return $start!==''&&date('Y-m-d',strtotime("$start +{$senior['years']} years"))<=$reached;
}
function fixedTarget($c,$e,$policy,$d){
    $senior=$policy['senior']??[];
    return isSenior($c,$e,$senior,min(leavePeriod($c,$d)['to'],max($d,today())))?$senior['days']:$policy['fixed'];
}
function academicYears(){
    static $years;
    if($years!==null)return $years;
    $years=[];
    if(!function_exists('olama_core')||!method_exists(olama_core(),'academic_calendar'))return $years;
    foreach(olama_core()->academic_calendar()->years() as $y){
        if(!empty($y->start_date)&&strtotime($y->start_date))$years[]=date('Y-m-d',strtotime($y->start_date));
    }
    $years=array_values(array_unique($years));
    sort($years);
    return $years;
}
// The leave year runs from one academic start to the day before the next, so the
// summer weeks after the last school day still belong to a year.
function leavePeriod($c,$d){
    $d=(string)$d;
    if(strlen($d)===4)$d.='-01-01';
    $starts=leaveSetup($c)['year']==='academic'?academicYears():[];
    if(!$starts){
        $y=substr($d,0,4);
        return ['from'=>"$y-01-01",'to'=>"$y-12-31",'label'=>$y,'academic'=>false];
    }
    $shift=fn($day,$by)=>date('Y-m-d',strtotime("$day $by"));
    $from=$starts[0];
    while($from>$d)$from=$shift($from,'-1 year');
    foreach($starts as $s)if($s<=$d&&$s>$from)$from=$s;
    for(;;){
        $to=$shift($shift($from,'+1 year'),'-1 day');
        foreach($starts as $s){
            // Consecutive years rarely start on the same date. Absorb the difference.
            if($s>$from&&strtotime($s)-strtotime($from)<500*86400){$to=$shift($s,'-1 day');break;}
        }
        if($d<=$to)break;
        $from=$shift($to,'+1 day');
    }
    return ['from'=>$from,'to'=>$to,'label'=>substr($from,0,4).'/'.substr($to,0,4),'academic'=>true];
}
function carryEnd($p,$month){
    if($p['academic']&&(int)$month===12)return $p['to'];
    foreach([0,1] as $n){
        $end=date('Y-m-t',strtotime(sprintf('%04d-%02d-01',(int)substr($p['from'],0,4)+$n,$month)));
        if($end>=$p['from'])return min($end,$p['to']);
    }
    return $p['to'];
}

function permitMode($r){
    return $r['mode']??(in_array($r['purpose']??'',['late','early'],true)?$r['purpose']:'temp');
}
// The number is fixed at submission. A later request never renames recorded taps.
function permitKeys($r){
    $n=(int)($r['n']??1);
    return array_map(fn($k)=>$r['slot'].'-'.$k.($n>1?$n:''),['exit','return']);
}
function permitActual($r,$events){
    $mode=permitMode($r);
    if($mode==='late')return isset($events[$r['slot'].'-in'])?max(0,$events[$r['slot'].'-in']-$r['start']):null;
    if($mode==='early')return isset($events[$r['slot'].'-out'])?max(0,$r['finish']-$events[$r['slot'].'-out']):null;
    [$x,$y]=permitKeys($r);
    return isset($events[$x],$events[$y])?max(0,$events[$y]-$events[$x]):null;
}
// Actual time decides when both taps exist. Otherwise the authorized time applies.
// The rule travels with each request, so publishing a policy never rewrites old days.
function conversionUnits($list,$events){
    $total=$count=0;
    foreach($list as $r){
        $away=permitActual($r,$events)??$r['finish']-$r['start'];
        $total+=$away;
        if($away)$count++;
    }
    $rule=$list?end($list)['convert']:[];
    if(!(!empty($rule['minutes'])&&$total>$rule['minutes']*60)&&!(!empty($rule['count'])&&$count>$rule['count']))return 0;
    return match($rule['units']??'auto'){
        'half'=>0.5,'full'=>1,
        default=>!empty($rule['shift'])&&$total*2>$rule['shift']?1:0.5
    };
}
// Authorized time converts as approved. Extra time taken without approval only proposes a
// conversion, and an authorized reviewer decides it.
function conversions($requests,$loadEvents){
    $days=[];$out=[];
    foreach($requests as $r){
        if($r['type']==='permission'&&!empty($r['convert'])&&in_array($r['status'],['pending','approved'],true))$days[$r['day']][]=$r;
    }
    if(!$days)return [];
    ksort($days);
    [$events,$verdicts]=$loadEvents();
    foreach($requests as $r){
        if($r['type']==='correction'&&$r['status']==='approved')$events[$r['day']][$r['key']]=$r['effective'];
    }
    foreach($days as $day=>$list){
        $done=array_values(array_filter($list,fn($r)=>$r['status']==='approved'));
        $planned=conversionUnits($done,[]);
        $actual=conversionUnits($done,$events[$day]??[]);
        $approved=min($planned,$actual);$proposed=0;
        if($actual>$planned){
            // A decision covers the facts it was made on. New facts need a new decision.
            $v=$verdicts[$day]??null;
            if($v&&(float)$v['units']===(float)$actual)$approved=$v['outcome']==='confirmed'?$actual:$planned;
            else $proposed=$actual-$planned;
        }
        $pending=max(0,conversionUnits($list,[])-$planned);
        if($approved||$pending||$actual)$out[$day]=['category'=>end($list)['convert']['type'],'approved'=>$approved,'pending'=>$pending,'proposed'=>$proposed,'actual'=>$actual];
    }
    return $out;
}
// One projection for balances, conversions and pay. Nothing derived is stored.
function leaveAccount($cfg,$e,$year,$extra=[]){
    $live=$cfg;
    $start=$cfg['reviewStart']??'';
    $p=leavePeriod($cfg,$year);
    if($p['to']<today())$cfg=workPolicy($cfg,$p['to']);
    $rules=entitlements($cfg,$e);$out=$early=$ends=[];
    $reached=min($p['to'],today());
    foreach($rules as $k=>$r){
        if((int)$r['carryYear']!==(int)substr($p['from'],0,4))$r['carry']=0;
        $earned=$months=$eligible=0;
        for($first=date('Y-m-01',strtotime($p['from']));$first<=$p['to'];$first=date('Y-m-d',strtotime("$first +1 month"))){
            if($first<$p['from'])continue;
            $months++;
            if($first<=$reached&&(!$r['eligible']||$first>=$r['eligible'])&&(!$r['until']||$first<=$r['until']))$eligible++;
        }
        $opening=$r['opening'];
        if(isset($r['senior'])&&isSenior($cfg,$e,$r['senior'],$reached))$opening=max($opening,$r['senior']['days']);
        if($r['grant']==='monthly'){
            $earned=$months?floor($opening*$eligible/$months*2)/2:0;
            $opening=0;
        }
        $ends[$k]=carryEnd($p,$r['expires']);
        $out[$k]=['name'=>$r['name'],'opening'=>$opening,'earned'=>$earned+$eligible*$r['monthly'],'carry'=>$r['carry'],'expired'=>0,'adjusted'=>0,
            'available'=>0,'pending'=>0,'approved'=>0,'converted'=>0,'unpaid'=>0,'half'=>$r['half'],'classification'=>$r['classification'],
            'evidence'=>$r['evidence'],'open'=>(bool)$r['open'],'over'=>$r['over']];
    }
    foreach(rows('adjust',$e,$p['from'],$p['to']) as $a){
        if(isset($out[$a['category']]))$out[$a['category']]['adjusted']+=$a['amount'];
    }
    $requests=requests($e,$p['from'],$p['to']);
    foreach($requests as $id=>$r){
        if(in_array($r['type'],['leave','permission'],true)&&exemptCharge(['reviewStart'=>$start],$e,$r['day']))unset($requests[$id]);
    }
    foreach($extra as $i=>$r)$requests["new$i"]=$r;
    foreach($requests as $r){
        if($r['type']!=='leave'||!in_array($r['status'],['pending','approved'],true))continue;
        $k=$r['category'];
        if(!isset($out[$k]))continue;
        $units=$r['units']??1;$over=$r['over']??0;
        $out[$k][$r['status']]+=$units-$over;
        if($r['status']==='approved')$out[$k]['unpaid']+=($r['classification']??'paid')==='unpaid'?$units:$over;
        if($r['day']<=$ends[$k])$early[$k]=($early[$k]??0)+$units-$over;
    }
    $saturdays=saturdayDebits($live,$e,$p,$rules,$out);
    foreach($saturdays as $entry){
        $k=$entry['category'];
        if($entry['day']<=$ends[$k])$early[$k]=($early[$k]??0)-$entry['units'];
    }
    $room=[];
    foreach($out as $k=>&$b){
        if($reached>$ends[$k])$b['expired']=max(0,$b['carry']-($early[$k]??0));
        $room[$k]=$b['opening']+$b['earned']+$b['carry']+$b['adjusted']-$b['expired']-$b['pending']-$b['approved'];
    }
    unset($b);
    $converted=conversions($requests,function()use($e,$p){
        $events=$verdicts=[];
        foreach(rows('event',$e,$p['from'],$p['to']) as $r)$events[$r['day']][$r['key']]=$r['effective'];
        foreach(rows('verdict',$e,$p['from'],$p['to']) as $r)if($r['subject']==='overrun')$verdicts[$r['day']]=$r;
        return [$events,$verdicts];
    });
    foreach($converted as $day=>&$item){
        $k=$item['category'];$b=$out[$k]??null;
        $free=!$b?0:($b['open']||$b['classification']==='duty'?INF:max(0,$room[$k]));
        $item['name']=$b['name']??$k;
        foreach(['approved','pending'] as $status){
            $take=min($free,$item[$status]);
            $item[$status.'Over']=$item[$status]-$take;
            $free-=$take;
            if($b){
                $out[$k][$status]+=$take;$out[$k]['converted']+=$take;
                $room[$k]-=$take;
            }
        }
        $item['unpaid']=($b['classification']??'paid')==='unpaid'?$item['approved']:$item['approvedOver'];
        if($b)$out[$k]['unpaid']+=$item['unpaid'];
    }
    unset($item);
    // Apply the debit after conversions so a shortage never becomes unpaid leave.
    foreach($out as $k=>&$b)$b['available']=$b['classification']==='duty'||$b['open']?0:$room[$k]-($b['saturdayDeducted']??0);
    unset($b);
    return ['period'=>$p,'balance'=>$out,'converted'=>$converted,'saturdays'=>$saturdays];
}
// Units of a day and seconds of unpaid departures. Amounts of money stay in payroll.
function payEffects($c,$e,$from,$to){
    $out=[];
    $add=function($d,$key,$n)use(&$out){
        $out[$d]??=['paid'=>0,'unpaid'=>0,'absent'=>0,'converted'=>0,'proposed'=>0,'away'=>0,'seconds'=>0];
        $out[$d][$key]+=$n;
    };
    $list=requests($e,$from,$to);$permits=[];$account=[];
    foreach($list as $r){
        if($r['status']!=='approved')continue;
        if(exemptCharge($c,$e,$r['day']))continue;
        if($r['type']==='leave'){
            $units=$r['units']??1;
            $unpaid=($r['classification']??'paid')==='unpaid'?$units:($r['over']??0);
            $add($r['day'],'unpaid',$unpaid);
            $add($r['day'],'paid',$units-$unpaid);
        }
        if($r['type']==='permission')$permits[$r['day']][]=$r;
    }
    $absences=[];
    foreach(rows('verdict',$e,$from,$to) as $r)if($r['subject']==='absence')$absences[$r['day']]=$r['outcome'];
    foreach($absences as $d=>$outcome){
        // A later punch, correction or approved leave replaces the absence.
        if(exemptCharge($c,$e,$d)||dayNotice($e,$d)!=='normal'||$outcome!=='unexcused'||rows('event',$e,$d,$d)||!schedule($c,$e,$d,$cal)||isset($cal['saturday']))continue;
        foreach($list as $r)if($r['day']===$d&&$r['status']==='approved'&&in_array($r['type'],['leave','correction'],true))continue 2;
        $add($d,'absent',1);
    }
    foreach($permits as $d=>$day){
        $events=[];
        foreach(rows('event',$e,$d,$d) as $r)$events[$r['key']]=$r['effective'];
        foreach($list as $r)if($r['type']==='correction'&&$r['status']==='approved'&&$r['day']===$d)$events[$r['key']]=$r['effective'];
        $item=null;
        if(array_filter($day,fn($r)=>!empty($r['convert']))){
            $key=leavePeriod($c,$d)['from'];
            $account[$key]??=leaveAccount($c,$e,$d);
            $item=$account[$key]['converted'][$d]??null;
            if($item)$add($d,'proposed',$item['proposed']);
            if($item&&$item['approved']){
                $add($d,'converted',$item['approved']);
                $add($d,'unpaid',$item['unpaid']);
                $add($d,'paid',$item['approved']-$item['unpaid']);
            }
        }
        foreach($day as $r){
            $away=permitActual($r,$events)??$r['finish']-$r['start'];
            $add($d,'away',$away);
            // A converted day already carries its charge. Never charge its minutes too.
            if(($r['pay']??'paid')==='unpaid'&&!(($item['approved']??0)&&!empty($r['convert'])))$add($d,'seconds',$away);
        }
    }
    return $out;
}

function permissionLimits($c,$e){
    $policy=policyOf($c,$e);
    $limits=[];
    foreach([leaveSetup($c)['limits'][$e]??[],$policy['limits']??[],$c['permissions']??[]] as $layer)
        foreach($layer as $k=>$v)if($v!==null&&$v!=='')$limits[$k]??=$v;
    return $limits+['daily'=>1];
}
function convertRule($c,$e){
    $rule=policyOf($c,$e)['convert']??[];
    return !empty($rule['type'])&&(!empty($rule['minutes'])||!empty($rule['count']))?$rule:null;
}
function permissionUsage($e,$d){
    $use=['count'=>0,'daily'=>0,'total'=>0];
    foreach(requests($e,substr($d,0,7).'-01',date('Y-m-t',strtotime($d))) as $r){
        if($r['type']!=='permission'||!in_array($r['status'],['pending','approved'],true)||!($r['limited']??true))continue;
        $use['count']++;$use['total']+=($r['finish']-$r['start'])/60;
        if($r['day']===$d)$use['daily']++;
    }
    return $use;
}
// Working days the published seasonal holidays give this employee in a leave year.
// Official holidays and ordinary rest days inside the season are not counted.
function fixedHolidays($c,$e,$d){
    $p=leavePeriod($c,$d);
    $out=['planned'=>0,'past'=>0,'gaps'=>0];
    $seen=[];
    foreach($c['calendarRules']['holidays']??[] as $h){
        if(($h['kind']??'official')!=='season')continue;
        for($day=max($h['from'],$p['from']);$day<=min($h['to'],$p['to']);$day=date('Y-m-d',strtotime("$day +1 day"))){
            if(isset($seen[$day]))continue;
            $now=calendarDate($c,$e,$day);
            if($now['type']!=='holiday'||($now['kind']??'')!=='season')continue;
            $seen[$day]=true;
            $base=calendarDate($c,$e,$day,null,true);
            if($base['type']==='gap')$out['gaps']++;
            if($base['type']!=='work')continue;
            $out['planned']++;
            if($day<today())$out['past']++;
        }
    }
    return $out;
}
function leaveInfo($c,$e,$d){
    $policy=policyOf($c,$e);
    $first=substr($d,0,7).'-01';
    $saturday=saturdayMonths($c,$e,$first,date('Y-m-t',strtotime($first)))[$first]??null;
    return ['saturday'=>$saturday,'period'=>leavePeriod($c,$d),'policy'=>$policy['name']??'','basis'=>$policy['basis']??'',
        'fixed'=>($policy['basis']??'')==='fixed'?['target'=>fixedTarget($c,$e,$policy,$d)]+fixedHolidays($c,$e,$d):null,
        'permits'=>array_values(array_map(fn($p)=>array_intersect_key($p,array_flip(['id','name','mode','pay'])),permitTypes($c))),
        'limits'=>permissionLimits($c,$e),'usage'=>permissionUsage($e,$d),'convert'=>convertRule($c,$e)];
}

function validateLeaveSetup($c){
    if(!isset($c['leave']))return;
    check(is_array($c['leave']));
    $s=leaveSetup($c);
    check(in_array($s['year'],['academic','calendar'],true),'اختر أساس سنة الإجازات');
    check($s['year']!=='academic'||academicYears(),'لا توجد سنة أكاديمية معرّفة في النظام. أضفها أو اختر السنة الميلادية.');
    foreach(['types','permits','policies','limits'] as $k)check(is_array($s[$k])&&count($s[$k])<=1000);
    $whole=fn($v,$max)=>is_int($v)&&$v>=0&&$v<=$max;
    $named=function($list,$title)use(&$named){
        $ids=$names=[];
        foreach($list as $x){
            $id=$x['id']??null;$name=trim((string)($x['name']??''));
            check(is_string($id)&&$id!==''&&strlen($id)<150&&!isset($ids[$id])&&$name!==''&&strlen($name)<200&&!isset($names[$name]),"أدخل اسماً غير مكرر · $title");
            $ids[$id]=$x;$names[$name]=true;
        }
        return $ids;
    };
    $types=$named($s['types'],'أنواع الإجازات');
    foreach($types as $t){
        check(in_array($t['classification']??'',['paid','unpaid','duty'],true)&&$whole($t['limit']??0,366)&&$whole($t['retro']??0,36600),'راجع نوع الإجازة · '.$t['name']);
    }
    foreach($named($s['permits'],'أنواع المغادرات') as $t){
        check(in_array($t['mode']??'',['temp','late','early'],true)&&in_array($t['pay']??'',['paid','unpaid'],true),'راجع نوع المغادرة · '.$t['name']);
    }
    $limits=function($list,$where)use($whole){
        check(is_array($list));
        foreach($list as $k=>$v)check(isset(LIMIT_FIELDS[$k])&&($v===null||$whole($v,LIMIT_FIELDS[$k])),"تحقق من حدود المغادرات · $where");
    };
    foreach($s['limits'] as $e=>$list)$limits($list,(string)$e);
    $groups=array_column($c['calendarRules']['groups']??[],null,'id');
    $taken=$direct=$member=[];
    foreach($named($s['policies'],'سياسات الإجازات') as $p){
        $title=$p['name'];
        check(in_array($p['basis']??'',['flex','fixed'],true)&&$whole($p['fixed']??0,366)&&is_array($p['groups']??null)&&is_array($p['staff']??null)&&is_array($p['entitlements']??null),"راجع السياسة · $title");
        $limits($p['limits']??[],$title);
        foreach($p['groups'] as $g){
            check(isset($groups[$g]),"مجموعة غير موجودة · $title");
            check(!isset($taken[$g]),'المجموعة مرتبطة بأكثر من سياسة · '.$groups[$g]['name']);
            $taken[$g]=true;
            foreach($groups[$g]['staff'] as $e)$member[$e][$p['id']]=true;
        }
        foreach($p['staff'] as $e){
            check(is_string($e)&&!isset($direct[$e]),'الموظف مرتبط بأكثر من سياسة · '.$e);
            $direct[$e]=true;
        }
        $senior=$p['senior']??[];
        check(!$senior||(is_array($senior)&&$whole($senior['years']??null,50)&&$whole($senior['days']??null,366)&&$senior['days']>=($p['basis']==='fixed'?$p['fixed']:0)),"راجع الرصيد الأعلى بعد سنوات الخدمة · $title");
        $seen=[];
        foreach($p['entitlements'] as $x){
            $t=$types[$x['type']??'']??null;
            check($t&&!isset($seen[$t['id']]),"راجع أنواع الإجازات في السياسة · $title");
            $seen[$t['id']]=true;
            check($whole($x['days']??null,366)&&in_array($x['grant']??'full',['full','monthly'],true)&&in_array($x['over']??'block',['block','unpaid'],true)&&is_bool($x['open']??false),"راجع رصيد {$t['name']} · $title");
            // Otherwise the same entitlement would be granted twice.
            check($p['basis']!=='fixed'||empty($t['annual'])||(!$x['days']&&empty($x['open'])),"رصيد {$t['name']} مرصود مسبقاً كعطل في سياسة «{$title}». اجعل الرصيد صفراً.");
        }
        $rule=$p['convert']??[];
        check(is_array($rule));
        if($rule){
            check($whole($rule['minutes']??0,1440)&&$whole($rule['count']??0,8)&&in_array($rule['units']??'auto',['auto','half','full'],true),"راجع تحويل المغادرة · $title");
            if(!empty($rule['minutes'])||!empty($rule['count']))
                check(isset($seen[$rule['type']??'']),"اختر من رصيد السياسة نوع الإجازة الذي تتحول إليه المغادرة · $title");
            $daily=$p['limits']['daily']??$c['permissions']['daily']??1;
            // A zero daily cap is unlimited, as in request admission.
            $first=($rule['count']??0)+1;
            check(!$daily||$first===1||$first<=$daily,"سياسة «{$title}» · الحد اليومي $daily والتحويل يبدأ عند المغادرة رقم $first. ارفع الحد إلى $first أو خفّض عدد المغادرات قبل التحويل.");
        }
    }
    foreach($member as $e=>$ids){
        $e=(string)$e;
        check(count($ids)<2||isset($direct[$e]),'الموظف في مجموعتين بسياستين مختلفتين. اربطه بسياسة مباشرة · '.((roster()[$e]['name']??'').' '.$e));
    }
}

function leaveReport($c,$d,$p){
    $manage=can('leave');
    allow($manage||can('final_reports'));
    $out=[];$from=substr($d,0,7).'-01';$to=date('Y-m-t',strtotime($d));
    $open=[];
    foreach(dayExceptions($c,$d,false)['open'] as $x)$open[$x['eid']]=($open[$x['eid']]??0)+1;
    foreach(reportStaff($from,$to) as $person){
        $e=(string)$person['eid'];
        if(!scope($c,$e))continue;
        $period=period($e,$d);$stage=$period['stage']??'open';
        $final=in_array($stage,['approve','close'],true);
        if(!$manage&&!$final)continue;
        // Approved months report the figures that were approved.
        $days=($final||$stage==='prepare')?array_column($period['snapshot']??[],'pay'):payEffects(['reviewStart'=>$c['reviewStart']??'']+workPolicy($c,$to),$e,$from,$to);
        $sum=['paid'=>0,'unpaid'=>0,'absent'=>0,'converted'=>0,'away'=>0,'seconds'=>0];
        foreach($days as $x)foreach($sum as $k=>$v)$sum[$k]+=$x[$k]??0;
        $policy=policyOf($c,$e);
        $out[]=$person+$sum+['stage'=>$stage,'open'=>$open[$e]??0,'policy'=>$policy['name']??'','basis'=>$policy['basis']??'',
            'fixed'=>($policy['basis']??'')==='fixed'?['target'=>fixedTarget($c,$e,$policy,$d)]+fixedHolidays($c,$e,$d):null];
    }
    if(!empty($p['export'])){
        allow(can('export'));
        put('export','',$d,['count'=>count($out),'cutoff'=>time(),'filter'=>'leave']);
    }
    return ['rows'=>$out,'period'=>leavePeriod($c,$d)];
}
// Settings summary for a draft, before anything is published.
function leavePreview($c,$d){
    $rows=[];
    foreach(roster() as $person){
        $e=$person['eid'];$policy=policyOf($c,$e);
        $rows[]=$person+['service'=>empty($policy['senior']['years'])?null:serviceStart($c,$e,$d),'policy'=>$policy['name']??'','basis'=>$policy['basis']??'',
            'fixed'=>($policy['basis']??'')==='fixed'?['target'=>fixedTarget($c,$e,$policy,$d)]+fixedHolidays($c,$e,$d):null,
            'balance'=>leaveAccount($c,$e,$d)['balance']];
    }
    return ['period'=>leavePeriod($c,$d),'rows'=>$rows];
}

function dayVerdict($e,$d,$subject){
    return last(array_filter(rows('verdict',$e,$d,$d),fn($r)=>$r['subject']===$subject));
}
// No absence is proposed before recording started, or for someone outside the pilot.
function recordingOn($c,$e,$d,$notice=null){
    if($d<($c['reviewStart']??'')||($notice??dayNotice($e,$d))!=='normal')return false;
    static $first=[];
    $key=$c['_version']??0;
    if(!$key||!isset($first[$key]))$first[$key]=rows('config')[0]['day']??'';
    if($first[$key]!==''&&$d<$first[$key])return false;
    $policy=workPolicy($c,$d);
    return $policy['mode']==='active'||($policy['mode']==='pilot'&&in_array($e,$policy['pilot'],true));
}
// Days that need a decision in one month. Proposals never change pay by themselves.
function dayExceptions($c,$d,$scoped){
    $from=substr($d,0,7).'-01';$to=min(date('Y-m-t',strtotime($d)),date('Y-m-d',strtotime(today().' -1 day')));
    $open=$decided=$convertible=$alerts=[];
    if($to<$from)return compact('open','decided','alerts');
    $staff=reportStaff($from,date('Y-m-t',strtotime($d)));
    $today=today();
    try{
        for($date=$from;$date<=$to;$date=date('Y-m-d',strtotime("$date +1 day"))){
            primeDay($date);$counts=[];$policy=workPolicy($c,$date);
            foreach($staff as $person){
                $e=(string)$person['eid'];
                if($scoped&&!scope($c,$e))continue;
                $list=requests($e,$date,$date);
                foreach($list as $r)if($r['type']==='permission'&&$r['status']==='approved'&&!empty($r['convert']))$convertible[$e]=true;
                if(!recordingOn($c,$e,$date))continue;
                if(!($slots=schedule($c,$e,$date,$cal))||isset($cal['saturday']))continue;
                if(!absenceWindowEnded($slots,$c,$today))continue;
                foreach($list as $r)if($r['status']==='pending'||($r['status']==='approved'&&in_array($r['type'],['leave','correction'],true)))continue 2;
                if(!in_array(period($e,$date)['stage']??'open',['open','reopen'],true))continue;
                $punched=rows('event',$e,$date,$date);
                $v=dayVerdict($e,$date,'absence');
                if(!$v)alertMember($counts,$policy,$person,!$punched,!$punched&&(bool)failedAttempts($e,$date));
                if($punched)continue;
                $item=$person+['day'=>$date,'subject'=>'absence','units'=>1,'start'=>$slots[0]['start'],'finish'=>end($slots)['finish']];
                if($v)$decided[]=$item+['outcome'=>$v['outcome'],'reason'=>$v['reason']];
                else $open[]=$item;
            }
            array_push($alerts,...alertRows($counts,$date));
        }
    }finally{$GLOBALS['oaRead']=[];}
    foreach(array_keys($convertible) as $e){
        $e=(string)$e;$accounts=[];
        foreach([$from,$to] as $edge)$accounts[leavePeriod($c,$edge)['from']]??=leaveAccount($c,$e,$edge)['converted'];
        foreach($accounts as $days)foreach($days as $date=>$x){
            if($date<$from||$date>$to||!in_array(period($e,$date)['stage']??'open',['open','reopen'],true))continue;
            $v=dayVerdict($e,$date,'overrun');
            $item=$staff[$e]+['day'=>$date,'subject'=>'overrun','units'=>$x['actual'],'category'=>$x['name']];
            foreach(requests($e,$date,$date) as $r)if($r['type']==='permission'&&$r['status']==='approved')$item['allowed']=($item['allowed']??0)+$r['finish']-$r['start'];
            $item['away']=payEffects($c,$e,$date,$date)[$date]['away']??0;
            if($x['proposed'])$open[]=$item;
            elseif($v&&(float)$v['units']===(float)$x['actual'])$decided[]=$item+['outcome'=>$v['outcome'],'reason'=>$v['reason']];
        }
    }
    foreach([&$open,&$decided] as &$list)usort($list,fn($a,$b)=>[$a['day'],$a['name']]<=>[$b['day'],$b['name']]);
    unset($list);
    return compact('open','decided','alerts');
}
function decideDay($c,$e,$d,$p){
    allow(can('leave')&&person($e)['uid']!==get_current_user_id());
    editable($e,$d);
    $subject=$p['subject']??'';$outcome=$p['outcome']??'';$reason=note($p);
    check(in_array($outcome,['absence'=>['unexcused','excused'],'overrun'=>['confirmed','waived']][$subject]??[],true));
    check($d<today(),'يُتخذ القرار بعد انتهاء اليوم');
    if($subject==='absence'){
        $units=1;
        check(recordingOn($c,$e,$d)&&($slots=schedule($c,$e,$d,$cal))&&!isset($cal['saturday'])&&absenceWindowEnded($slots,$c),'لا يوجد دوام مطلوب في هذا التاريخ',409);
        check(!rows('event',$e,$d,$d),'توجد حركة مسجلة في هذا اليوم',409);
        foreach(requests($e,$d,$d) as $r)
            check($r['status']!=='pending'&&($r['status']!=='approved'||!in_array($r['type'],['leave','correction'],true)),'يوجد طلب معلّق أو معتمد لهذا اليوم. راجعه أولاً.',409);
    }else{
        $item=leaveAccount($c,$e,$d)['converted'][$d]??null;
        $old=dayVerdict($e,$d,'overrun');
        check($item&&($item['proposed']||($old&&(float)$old['units']===(float)$item['actual'])),'لا يوجد تجاوز يحتاج إلى قرار',409);
        $units=$item['actual'];
        check(!isset($p['units'])||(float)$p['units']===(float)$units,'تغيّرت حركات اليوم. حدّث الصفحة.',409);
    }
    return put('verdict',$e,$d,compact('subject','outcome','units','reason'));
}

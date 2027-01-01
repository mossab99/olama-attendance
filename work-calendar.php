<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;

require_once __DIR__.'/calendar-assignments.php';
function guardCalendarGroups($previous,$next){
    $groups=$next['calendarRules']['groups']??[];
    check(is_array($groups),'تعريف المجموعات غير صالح');
    $ids=[];$names=[];
    foreach($groups as $g){
        $id=$g['id']??null;
        $name=trim((string)($g['name']??''));
        check(is_string($id)&&$id!==''&&!isset($ids[$id])&&$name!==''&&!isset($names[$name]),'أدخل اسم مجموعة جديداً وغير مكرر');
        check(is_array($g['staff']??null),'راجع أعضاء المجموعة');
        $names[$name]=$ids[$id]=true;
    }
    foreach($previous['calendarRules']['groups']??[] as $g){
        if(!empty($g['staff']))check(isset($ids[$g['id']]),'لا يمكن حذف مجموعة مرتبطة بموظفين. احفظ فك الربط أولاً.',409);
    }
    foreach(array_merge($next['calendarRules']['rules']??[],$next['calendarRules']['duties']??[]) as $rule){
        if(!empty($rule['group']))check(isset($ids[$rule['group']]),'المجموعة مرتبطة بتكليف');
    }
    foreach($next['calendarRules']['holidays']??[] as $h)
        foreach($h['groups']??[] as $g)check(is_string($g)&&isset($ids[$g]),'المجموعة مرتبطة بعطلة');
    foreach($next['leave']['policies']??[] as $p)
        foreach($p['groups']??[] as $g)check(is_string($g)&&isset($ids[$g]),'المجموعة مرتبطة بسياسة إجازات');
}

// Preserve published legacy rows until an administrator converts them.
function guardContinuousTemplates($previous,$next){
    $prior=array_column($previous['calendarRules']['templates']??[],null,'id');
    foreach($next['calendarRules']['templates']??[] as $template){
        foreach($template['week'] as $day=>$hours){
            check(count($hours)<=1||$hours===($prior[$template['id']]['week'][$day]??null),
                'حدّد دواماً متصلاً لكل يوم · '.$template['name']);
        }
    }
}

function validatedCalendarPlans($c){
    $cal=$c['calendarRules']??[];
    check(is_array($cal));
    $groups=$templates=$periods=[];
    foreach(['groups','templates','rules','service','types','individuals','holidays','duties'] as $list)
        check(is_array($cal[$list]??[])&&count($cal[$list]??[])<=3000);
    foreach($cal['service']??[] as $s){
        $id=$s['eid'];
        check(is_string($id)&&knownStaff($id),'اختر الموظف لفترة الخدمة');
        $start=dateOK($s['from']);$end=dateOK($s['to']?:'9999-12-31');
        check($start<=$end,'راجع فترة الخدمة');
        foreach($periods[$id]??[] as [$a,$b])check($end<$a||$start>$b,'تداخل فترات الخدمة');
        $periods[$id][]=[$start,$end];
    }
    foreach(['groups','templates'] as $list)foreach($cal[$list]??[] as $item){
        $id=$item['id'];
        check(is_string($id)&&preg_match('/^[a-z0-9_-]{1,60}$/iD',$id)&&is_string($item['name'])&&trim($item['name'])!=='','أكمل أسماء المجموعات والنماذج');
        if($list==='groups'){
            check(!isset($groups[$id])&&is_array($item['staff']),'مجموعة مكررة أو غير صالحة');
            foreach($item['staff'] as $eid)check(is_string($eid)&&knownStaff($eid),'راجع أعضاء المجموعة');
            $groups[$id]=$item['staff'];
        }else{
            check(!isset($templates[$id])&&is_array($item['week'])&&array_keys($item['week'])===range(0,6),'راجع أيام النموذج');
            $working=false;
            foreach($item['week'] as $weekday=>$shifts){
                check(is_array($shifts));
                $end=0;
                foreach($shifts as $shift){
                    check(is_array($shift)&&count($shift)===3&&isset($c['sites'][$shift[2]]),'موقع غير معروف');
                    $working=true;
                    $a=at('2026-01-01',$shift[0]);$b=at('2026-01-01',$shift[1]);
                    if($b<$a){
                        $tomorrow=$item['week'][($weekday+1)%7];
                        check(!$tomorrow||$shift[1]<=$tomorrow[0][0],'تداخل دوام ليلي مع اليوم التالي');
                    }
                    check($a>=$end&&$a!==$b,'تداخل فترات النموذج');
                    $end=$b+($b<$a?86400:0);
                }
            }
            check($working,'حدّد يوم عمل واحدًا على الأقل للنموذج');
            $templates[$id]=$item;
        }
    }
    foreach($cal['rules']??[] as $r){
        $kind=$r['kind'];
        check(in_array($kind,['weekly','season','holiday','exception'],true)&&is_string($r['name'])&&trim($r['name'])!=='','أدخل اسم التكليف أو العطلة');
        check(is_int($r['priority'])&&abs($r['priority'])<=9999,'راجع الأولوية');
        $staff=$groups[$r['group']]??null;
        check($staff!==null,'مجموعة غير موجودة');
        $template=$templates[$r['template']??'']??null;
        check($kind==='holiday'||$template,'اختر نموذج الدوام');
        check(dateOK($r['from'])<=dateOK($r['to']),'راجع تواريخ التكليف');
    }
    validateCalendarAssignments($cal,$templates,$groups);
    return calendarPlansForRead($c);
}

function calendarIndex($c){
    $idx=['service'=>[],'plans'=>[],'groups'=>[]];
    foreach($c['calendarRules']['groups']??[] as $g)foreach($g['staff'] as $eid)$idx['groups'][$eid][]=$g['id'];
    foreach($c['calendarRules']['service']??[] as $period)$idx['service'][$period['eid']][]=$period;
    foreach(array_merge($c['plans']??[],calendarPlansForRead($c)) as $plan){
        foreach($plan['staff'] as $eid)foreach($plan['days'] as $dow)$idx['plans'][$eid][$dow][]=$plan;
    }
    return $idx;
}

function calendarPlansForRead($c){
    // Published versions are already validated. Historical members may have left.
    $cal=$c['calendarRules']??[];
    $groups=array_column($cal['groups']??[],'staff','id');
    $plans=[];
    $definitions=array_column($cal['templates']??[],null,'id');
    foreach($cal['rules']??[] as $r){
        $definition=$definitions[$r['template']??'']??[];
        if($r['kind']!=='holiday'&&isset($definition['from'],$definition['to'])){
            $r['from']=max($r['from'],$definition['from']);
            $r['to']=min($r['to'],$definition['to']);
            if($r['from']>$r['to'])continue;
        }
        foreach(range(0,6) as $day){
            $plans[]=['days'=>[$day],'staff'=>$groups[$r['group']],
                'shifts'=>$r['kind']==='holiday'?[]:$definition['week'][$day]]+
                array_intersect_key($r,array_flip(['from','to','name','priority','kind']));
        }
    }
    foreach(assignmentPlans($cal,$groups) as $plan)$plans[]=$plan;
    return $plans;
}

// $ordinary ignores seasonal holidays, to tell a working day from a rest day in a season.
function calendarDate($c,$e,$d,$idx=null,$ordinary=false){
    static $published=[];
    if($idx===null){
        if(isset($c['_version'],$c['_published']))$idx=$published[$c['_version']]??=calendarIndex($c);
        else $idx=calendarIndex($c);
    }
    $service=false;
    foreach($idx['service'][$e]??[] as $s){
        $service=true;
        if($s['from']<=$d&&(!$s['to']||$s['to']>=$d)){$service=false;break;}
    }
    if($service)return ['type'=>'inactive','name'=>'','shifts'=>[]];
    $best=$duty=null;
    foreach($idx['plans'][$e][date('w',strtotime($d))]??[] as $plan){
        if($d<$plan['from']||$d>$plan['to'])continue;
        if(($plan['kind']??'')==='duty'){
            if(!$duty||$duty['priority']<$plan['priority'])$duty=$plan;
            continue;
        }
        if(!$best||($best['priority']??0)<($plan['priority']??0))$best=$plan;
    }
    foreach($c['calendarRules']['holidays']??[] as $holiday){
        if($holiday['from']>$d||$d>$holiday['to'])continue;
        if(!empty($holiday['groups'])&&!array_intersect($holiday['groups'],$idx['groups'][$e]??[]))continue;
        $nature=$holiday['kind']??'official';
        if($ordinary&&$nature==='season')continue;
        $best=['name'=>$holiday['name'],'kind'=>'holiday','nature'=>$nature,'shifts'=>[]];
        // An official holiday inside a season is never charged to the entitlement.
        if($nature==='official')break;
    }
    if(isset($duty['saturday'])){
        // Keep ordinary working hours when Saturday was already scheduled.
        if(empty($best['shifts']))$best=$duty;
        else $best['saturday']=$duty['saturday'];
    }elseif($duty&&$best&&!$best['shifts'])$best=$duty;
    if(!$best)return ['type'=>'gap','name'=>'','shifts'=>[]];
    $type=$best['shifts']?'work':(($best['kind']??'holiday')==='holiday'?'holiday':'rest');
    return ['type'=>$type,'name'=>$best['name']??'','shifts'=>$best['shifts']]+array_intersect_key($best,['saturday'=>1])+($type==='holiday'&&isset($best['nature'])?['kind'=>$best['nature']]:[]);
}

// Display only. Resolve a private index without exceptional work or holidays.
function restDay($config,$employee,$date){
    $period=period($employee,$date);
    if(isset($period['snapshot'][$date])&&$period['stage']!=='reopen')
        return ($period['snapshot'][$date]['status']??'')==='rest';
    $policy=workPolicy($config,$date);
    // Keep a separate index per published version. Never change calendarDate's cache.
    static $display=[];
    $version=$policy['_version']??null;
    $idx=$display[$version]??null;
    if($idx===null){
        $policy['calendarRules']['duties']=[];
        $policy['calendarRules']['rules']=array_filter($policy['calendarRules']['rules']??[],
            fn($rule)=>$rule['kind']!=='holiday');
        $policy['plans']=array_filter($policy['plans']??[],
            fn($plan)=>!empty($plan['shifts'])||($plan['kind']??'')==='weekly');
        $idx=calendarIndex($policy);
        if($version!==null)$display[$version]=$idx;
    }
    $policy['calendarRules']['holidays']=[];
    return calendarDate($policy,$employee,$date,$idx)['type']==='rest';
}

function calendarPreview($c,$d,$employee){
    $idx=calendarIndex($c);$rows=[];$detail=[];$dates=monthDays($d);
    foreach(roster() as $person){
        $id=$person['eid'];$gaps=[];$work=$covered=$flex=$target=0;
        foreach($dates as $date){
            $day=calendarDate($c,$id,$date,$idx);
            if($day['type']==='gap')$gaps[]=$date;
            if(in_array($day['saturday']??'',['one','two'],true)){
                $flex++;
                $target=max($target,$day['saturday']==='two'?2:1);
            }elseif($day['type']==='work')$work++;
            if(!in_array($day['type'],['inactive','gap'],true))$covered++;
            if($employee===$id)$detail[$date]=$day;
        }
        $work+=min($flex,$target);
        $rows[]=compact('id','work','gaps','covered');
    }
    return compact('rows','detail');
}

function calendarStaff($people){
    if(!function_exists('olama_core')||!method_exists(olama_core(),'employees')||!method_exists(olama_core()->employees(),'get_by_employee_ids'))return $people;
    $records=olama_core()->employees()->get_by_employee_ids(array_column($people,'eid'));
    $byId=array_column($records,null,'employee_id');
    foreach($people as &$person){
        $record=$byId[$person['eid']]??[];
        $person['appointed']=$record['appointment_date']??'';
    }
    return $people;
}

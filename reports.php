<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;
function monthDays($d){
    $out=[];
    for($i=1;$i<=date('t',strtotime($d));$i++)$out[]=substr($d,0,8).sprintf('%02d',$i);
    return $out;
}
function assign($c,$e,$d,$p){
    allow(can('transport')&&$e!==(string)(\Olama_Employees_Employee_Directory::get(get_current_user_id())->employee_id??''));
    editable($e,$d);
    $direction=$p['direction'];$year=(int)$p['year'];$trip=(int)$p['trip'];$clock=$p['clock'];
    check(in_array($direction,['morning','afternoon'],true)&&$d>=today());
    $t=trips($year,$direction)[$trip]??null;check($t,'الجولة غير منشورة');
    $bus=$t['bus_number']??$t['bus_id'];$reason=note($p);
    $all=assignments($d);
    $prior=$all[$direction.':'.$trip]['employee']??'';
    $endpoint=$direction==='morning'?'0-in':'0-out';
    foreach(array_unique(array_filter([$e,$prior])) as $person){
        allow(scope($c,$person));
        editable($person,$d);
        $day=day($c,$person,$d);
        check(count($day['slots'])===1&&!$day['leave']&&!isset($day['events'][$endpoint]),'تعارض مع الدوام أو إجازة أو تسجيل');
    }
    foreach($all as $a)check($a['direction']!==$direction||$a['employee']!==$e||$a['trip']===$trip,'تغطية مكررة');
    $s=day($c,$e,$d)['slots'][0];
    check($direction==='morning'?at($d,$clock)<=$s['start']:at($d,$clock)>=$s['finish']);
    if($prior!==''&&$prior!==$e)put('notice',$prior,$d,['text'=>'تم نقل تكليف الجولة إلى موظف آخر']);
    return put('trip',$e,$d,compact('direction','year','trip','clock','bus','reason','prior')+['round'=>$t['bus_trip_number'],'bus_id'=>$t['bus_id']]);
}
function closePeriod($c,$e,$d,$p){
    $stage=$p['stage'];$reason=note($p);
    $old=period($e,$d);
    $transitions=['prepare'=>['open','reopen'],'approve'=>['prepare'],'close'=>['approve'],'reopen'=>['prepare','approve','close']];
    allow(isset($transitions[$stage])&&can($stage)&&roster()[$e]['uid']!==get_current_user_id());
    check(in_array($old['stage']??'open',$transitions[$stage],true),'خطوة غير متاحة',409);
    $snapshot=$old['snapshot']??[];
    if($stage==='prepare'){
        $snapshot=[];
        foreach(monthDays($d) as $date){
            $row=day($c,$e,$date);
            check($date<today()&&!$row['conflict']&&!$row['pending']&&!$row['missing'],'الفترة لم تنته أو توجد حالات معلقة بتاريخ '.$date,409);
            $snapshot[$date]=$row;
        }
    }
    if($stage==='approve')independent($e,$old);
    return put('period',$e,substr($d,0,7).'-01',compact('stage','reason','snapshot')+['previous'=>$old['id']??0]);
}
function monitor($c,$d,$p,$export){
    primeReport($d);
    $policy=workPolicy($c,$d);
    $view=can('view');$final=can('final_reports');
    allow($view||$final||can('manage_browsers')||can('transport')||can('review')||can('leave')||can('overtime'));
    if($export)allow(can('export')&&($view||$final));
    $digest=['missing'=>[],'leave'=>[],'late'=>[],'boarding'=>[]];
    $staff=[];$queue=[];$devices=[];$due=$arrived=$later=0;$audit=[];
    $cutoff=isset($p['cutoff'])?min(time(),at($d,$p['cutoff'])):time();
    foreach(roster() as $person){
        $e=$person['eid'];
        if(!scope($c,$e)||(!empty($p['employee'])&&$p['employee']!==$e))continue;
        if($export&&isset($p['visible'])&&!in_array($e,$p['visible'],true))continue;
        $period=period($e,$d);$stage=$period['stage']??'open';
        if(!$export&&can('manage_browsers'))foreach(browsers($e) as $b)
            $devices[]=$person+array_intersect_key($b,array_flip(['ref','stamp','expires','status']));
        if(!$export)foreach(requests($e,$d,$d) as $r)
            if(can(reviewCap($r['type'])))$queue[]=$person+$r;
        if(!$export&&can('audit'))foreach(rows(null,$e,$d,$d) as $r)
            $audit[]=$person+array_intersect_key($r,array_flip(['kind','actor','stamp','id','status','outcome','ref']));
        if(!$view){
            if($final&&in_array($stage,['approve','close'])){
                $totals=[];
                foreach(['worked','required','credit','deficit','approved'] as $k)$totals[$k]=array_sum(array_column($period['snapshot'],$k));
                $staff[]=$person+compact('stage','totals')+['version'=>$period['id']];
            }elseif(!$export&&can('transport'))$staff[]=$person;
            continue;
        }
        $row=day($c,$e,$d);
        if($row['leave'])$digest['leave'][]=$person['name'];
        $first=true;
        if(!$row['leave'])foreach($row['slots'] as $s){
            if($s['start']>$cutoff)continue;
            $ok=!empty($s['in'])&&$s['in']<=$cutoff;
            if($first&&!$ok)$digest['missing'][]=$person['name'];
            if(!$ok&&isset($s['morning']))$digest['boarding'][]=$person['name'];
            if($ok&&$s['in']>$s['start']+$policy['late']*60)$digest['late'][]=$person['name'];
            if($first){$due++;$arrived+=(int)$ok;$first=false;}
            elseif(!$ok)$later++;
        }
        $history=[];
        if(!empty($p['employee']))foreach(monthDays($d) as $date)$history[]=day($c,$e,$date);
        $staff[]=$person+compact('stage','row','history')+['version'=>$period['id']??$policy['_version']??0];
    }
    if($export)put('export','',$d,['count'=>count($staff),'cutoff'=>$cutoff,'filter'=>sanitize_key($p['filter']??'all')]);
    if($export)return ['staff'=>array_map(function($u){
        $r=$u['row']??$u['totals'];
        return array_intersect_key($u,array_flip(['eid','name','version']))+['totals'=>array_intersect_key($r,array_flip(['worked','deficit','approved']))];
    },$staff),'cutoff'=>$cutoff];
    $morning=readDigest($c,$d);
    return compact('morning','digest','staff','queue','devices','due','arrived','later','cutoff','audit');
}
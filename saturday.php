<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;

// One monthly quota for flexible dates. Each named date is independent.
function saturdayCount(&$totals,$mode,$in){
    $totals??=['options'=>0,'minimum'=>0,'punched'=>0,'fixed'=>0,'attended'=>0];
    if(in_array($mode,['one','two'],true)){
        $totals['options']++;
        $totals['minimum']=max($totals['minimum'],$mode==='two'?2:1);
        $totals['punched']+=(int)$in;
    }else{
        $totals['fixed']++;
        $totals['attended']+=(int)$in;
    }
    $quota=min($totals['options'],$totals['minimum']);
    $totals['required']=$quota+$totals['fixed'];
    $totals['completed']=min($quota,$totals['punched'])+$totals['attended'];
    $totals['missing']=$totals['required']-$totals['completed'];
}

// Use the effective policy for each Saturday and frozen facts for closed days.
// Never call day() here: its permission calculations themselves read leave balances.
function saturdayMonths($c,$e,$from,$to){
    $months=[];$periods=$in=$leave=$notices=null;
    $first=substr($from,0,7).'-01';
    for($d=date('Y-m-d',strtotime('saturday',strtotime($first)));$d<=$to;$d=date('Y-m-d',strtotime($d.' +7 days'))){
        $policy=workPolicy($c,$d);
        $version=$policy['_version']??0;
        $hasDuty[$version]??=(bool)array_column($policy['calendarRules']['duties']??[],'saturday');
        if(!$hasDuty[$version])continue;
        $mode=calendarDate($policy,$e,$d)['saturday']??null;
        if(!$mode)continue;
        $month=substr($d,0,7).'-01';
        $periods??=array_column(rows('period',$e,$first,$to),null,'day');
        $period=$periods[$month]??[];
        if(isset($period['snapshot'][$d])&&$period['stage']!=='reopen'){
            $row=$period['snapshot'][$d];
            if(empty($row['calendar']['eligible']))continue;
            saturdayCount($months[$month],$row['calendar']['saturday'],isset($row['events']['0-in']));
            continue;
        }
        $notices??=array_column(rows('day_notice',$e,$first,$to),'outcome','day');
        if(!recordingOn($c,$e,$d,$notices[$d]??'normal'))continue;
        if($in===null){
            $in=$leave=[];
            foreach(rows('event',$e,$first,$to) as $r)if($r['key']==='0-in')$in[$r['day']]=true;
            foreach(requests($e,$first,$to) as $r){
                if($r['status']!=='approved')continue;
                if($r['type']==='correction'&&$r['key']==='0-in')$in[$r['day']]=true;
                if($r['type']==='leave')$leave[$r['day']]=true;
            }
        }
        if(!isset($leave[$d]))saturdayCount($months[$month],$mode,isset($in[$d]));
    }
    return $months;
}

function annualCategory($rules){
    foreach($rules as $key=>$r)if(($r['annual']||in_array($key,['سنوية','annual'],true))&&!$r['open']&&$r['classification']==='paid')return $key;
    return null;
}

function saturdayDebits($cfg,$e,$period,$rules,&$out){
    $entries=[];
    $last=min($period['to'],date('Y-m-d',strtotime(substr(today(),0,7).'-01 -1 day')));
    if($last<$period['from'])return [];
    foreach(saturdayMonths($cfg,$e,$period['from'],$last) as $month=>$totals){
        $day=date('Y-m-t',strtotime($month));
        $missing=$totals['missing'];
        if(!$missing||$day>$last||$day<$period['from'])continue;
        $k=annualCategory($rules);
        check($k!==null,'تعذر تحديد رصيد الإجازة السنوية لتكليف السبت');
        $out[$k]['saturdayDeducted']=($out[$k]['saturdayDeducted']??0)+$missing;
        $entries[]=['category'=>$k,'name'=>$out[$k]['name'],'units'=>-$missing,'ref'=>'','day'=>$day,
            'stamp'=>at($day,'23:59'),'operation'=>'saturday'];
    }
    return $entries;
}

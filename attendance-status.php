<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;

// A missing event is an exception for review, never proof of absence.
function classifyDay($r,$now){
    $flags=[];
    if($r['pending'])$flags[]='pending';
    if($r['partial'])$flags[]='partial';
    if($r['beyond'])$flags[]='late';
    if($r['early'])$flags[]='early';
    if($r['permissionStats'])$flags[]='permission';
    if(!empty($r['proposed']))$flags[]='proposed';
    if(!empty($r['pay']['converted']))$flags[]='converted';
    if(!empty($r['pay']['unpaid'])||!empty($r['pay']['absent'])||!empty($r['pay']['seconds']))$flags[]='unpaid';
    $status=$r['calendar']['type'];
    if($r['conflict'])$status='conflict';
    elseif(!empty($r['absence']))$status=$r['absence']==='excused'?'excused':'absent';
    elseif($r['leave'])$status=$r['leaveClass']==='duty'?'duty':'leave';
    elseif($r['slots']){
        $status='scheduled';
        foreach($r['slots'] as $i=>$s){
            if($s['in']&&$s['out']){$status='present';continue;}
            if($now>=($s['authorizedFinish']??$s['finish'])||$s['out']){
                $status='incomplete';break;
            }
            if($s['in']){
                $status=!empty($s['awaySince'])?'away':'working';
            }else $status=$now>=($s['authorizedStart']??$s['start'])?'awaiting':'scheduled';
            break;
        }
    }
    if(!empty($r['closure']))$status='holiday';
    if(!empty($r['credited']))$status='credited';
    if(!empty($r['excluded']))$status='excluded';
    return compact('status','flags');
}

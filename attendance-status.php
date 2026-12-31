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
    $status=$r['calendar']['type'];
    if($r['conflict'])$status='conflict';
    elseif($r['leave'])$status=$r['leaveClass']==='duty'?'duty':'leave';
    elseif($r['slots']){
        $status='scheduled';
        foreach($r['slots'] as $i=>$s){
            if($s['in']&&$s['out']){$status='present';continue;}
            if($now>=($s['authorizedFinish']??$s['finish'])||$s['out']){
                $status='incomplete';break;
            }
            if($s['in']){
                $status=isset($r['events']["$i-exit"])&&!isset($r['events']["$i-return"])?'away':'working';
            }else $status=$now>=($s['authorizedStart']??$s['start'])?'awaiting':'scheduled';
            break;
        }
    }
    return compact('status','flags');
}

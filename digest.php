<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;

const DIGEST_JOB='olama_staff_morning_digest';
function syncDigest(){
    $cfg=config();
    $on=!empty($cfg['digest'])&&in_array($cfg['mode'],['pilot','active'],true);
    $next=wp_next_scheduled(DIGEST_JOB);
    if(!$on){
        if($next)wp_clear_scheduled_hook(DIGEST_JOB);
        return;
    }
    if(!$next)wp_schedule_event(at(today(),'08:00'),'daily',DIGEST_JOB);
}
register_deactivation_hook(__DIR__.'/olama-attendance.php',function(){wp_clear_scheduled_hook(DIGEST_JOB);});

function digestAllowed($cfg,$person){
    $uid=$person['uid'];
    return in_array($person['eid'],$cfg['digest']??[],true)
        && (user_can($uid,'manage_options')||user_can($uid,'olama_attendance_view'));
}

// Store identifiers only. Resolve current names and scope on each read.
function digestItems($c,$d,$allowed){
    $cutoff=at($d,'08:00');
    $items=[];
    foreach($allowed as $e){
        if($c['mode']==='pilot'&&!in_array($e,$c['pilot'],true))continue;
        $row=day($c,$e,$d);
        $slot=$row['slots'][0]??null;
        if(!$slot||($slot['authorizedStart']??$slot['start'])>$cutoff)continue;
        $in=$slot['in']??0;
        if($row['leave'])$key='leave';
        elseif(!$in||$in>$cutoff)$key=isset($slot['morning'])?'boarding':'missing';
        elseif($in>($slot['authorizedStart']??$slot['start'])+$c['late']*60)$key='late';
        else $key='present';
        $items[$key][]=$e;
    }
    return $items;
}
function morningDigest(){
    global $wpdb;
    if(!ready()||time()<at(today(),'08:00'))return;
    try{
        check($wpdb->query('START TRANSACTION')!==false);
        check($wpdb->get_var('SELECT id FROM '.table().' WHERE id=1 FOR UPDATE')==1);
        $cfg=config();$d=today();
        if(!empty($cfg['digest'])&&in_array($cfg['mode'],['pilot','active'],true)){
            $staff=roster();
            primeReport($d);
            foreach($cfg['digest'] as $id){
                if(!isset($staff[$id])||!digestAllowed($cfg,$staff[$id]))continue;
                $uid=$staff[$id]['uid'];
                if(rows('digest',$id,$d,$d))continue;
                $allowed=[];
                foreach($staff as $person){
                    $e=$person['eid'];
                    if(user_can($uid,'manage_options')||in_array($e,$cfg['scope'][$uid]??[],true))$allowed[]=$e;
                }
                $items=digestItems($cfg,$d,$allowed);
                if($items)put('digest',$id,$d,compact('items','uid'));
            }
        }
        check($wpdb->query('COMMIT')!==false);
    }catch(\Throwable $error){
        $wpdb->query('ROLLBACK');
        error_log('Olama Attendance morning digest failed. Check staff directory and storage.');
    }
}
add_action(DIGEST_JOB,__NAMESPACE__.'\\morningDigest');
function readDigest($cfg,$d){
    $me=actor();
    if(!$me||empty($cfg['digest'])||!can('view'))return [];
    $id=(string)$me->employee_id;
    $entry=last(rows('digest',$id,$d,$d));
    if(!$entry||$entry['uid']!==get_current_user_id())return [];
    $staff=roster();
    if(!isset($staff[$id])||!digestAllowed($cfg,$staff[$id]))return [];
    $out=[];
    foreach($entry['items'] as $category=>$ids){
        foreach($ids as $e)if(isset($staff[$e])&&scope($cfg,$e))$out[$category][]=$staff[$e]['name'];
    }
    return $out;
}

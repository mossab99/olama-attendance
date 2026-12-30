<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;

// Report only coarse, allowlisted client information. Never copy request bodies into the log.
function phoneInfo($p){
    $info=[];
    foreach(['os'=>['iOS','Android','Other'],'agent'=>['Safari','Chrome','Firefox','Edge','Samsung','Other'],'interface'=>['full','lite']] as $field=>$values)
        if(in_array($p[$field]??null,$values,true))$info[$field]=$p[$field];
    return $info;
}
function movementKey($key){
    return is_string($key)&&preg_match('/^[0-9]{1,3}-(in|out|exit|return)$/D',$key)?$key:'';
}
function rejectIssue($e,$reason,$message,$status=400,$details=[],$day=null){
    $error=new Fault($message,$status);
    $error->diagnostic=['employee'=>$e,'day'=>$day??today(),'data'=>['reason'=>$reason]+$details];
    throw $error;
}
function recordDiagnostic($e,$d,$data){
    $recent=rows('diagnostic',$e,$d,$d);
    if(count($recent)>=100)return;
    $previous=last($recent);
    if($previous&&time()-$previous['stamp']<($data['reason']==='opened'?900:3)&&!array_diff_assoc($data,$previous))return;
    put('diagnostic',$e,$d,$data);
}
// Called only after the original transaction has rolled back. A logging problem must
// not change the outcome of the operation or disclose its input.
function recordRejected($error){
    if(!($error instanceof Fault)||!$error->diagnostic)return;
    $entry=$error->diagnostic;
    try{recordDiagnostic($entry['employee'],$entry['day'],$entry['data']);}catch(\Throwable $ignored){}
}
function clientDiagnostic($e,$p){
    allow((int)($p['owner']??0)===get_current_user_id());
    $reason=$p['reason']??null;
    check(in_array($reason,['opened','cookieMissing','storageBlocked','network'],true));
    $d=today();$data=compact('reason')+phoneInfo($p);
    if($reason==='network'){
        $key=movementKey($p['key']??'');
        check($key!==''&&in_array($p['day']??null,[$d,date('Y-m-d',strtotime("$d -1 day"))],true));
        $d=$p['day'];$data['key']=$key;
        // A client timestamp is a hint only. Never use it as an effective time.
        $stamp=(int)($p['reported']??0);
        if(abs(time()-$stamp)<86400)$data['reported']=$stamp;
    }
    recordDiagnostic($e,$d,$data);
    return ['ok'=>true];
}
// Project the append-only events onto an employee/day timeline. A failure does not
// create, correct or replace an attendance event.
function technicalHistory($rows,$now){
    $attempts=[];$results=[];$first=[];$succeeded=[];$timeline=[];$problems=[];$pending=[];
    foreach($rows as $r){
        if($r['kind']==='attempt'){
            $attempts[$r['id']]=$r;
            $first[$r['key']]??=(int)$r['stamp'];
        }
        if($r['kind']==='diagnostic'&&!empty($r['attempt']))$results[$r['attempt']]=true;
        if($r['kind']==='result')$results[$r['ref']]=true;
    }
    $resolve=function($group,$stamp)use(&$pending,&$problems){
        foreach($pending[$group]??[] as $i)$problems[$i]['resolved']=$stamp;
        unset($pending[$group]);
    };
    foreach($rows as $r){
        $stamp=(int)$r['stamp'];$key='';$ref=0;$failure=false;$group='';$info=phoneInfo($r);
        switch($r['kind']){
            case 'diagnostic':
                $reason=$r['reason'];$key=movementKey($r['key']??'');$ref=(int)($r['ref']??0);
                $failure=$reason!=='opened';
                $group=$ref?'approval:'.$ref:($key?'punch:'.$key:'browser');
                if(isset($r['reported']))$info['reported']=(int)$r['reported'];
                break;
            case 'browser':
                $ref=(int)($r['ref']??$r['id']);$reason=$r['status'];
                if($reason==='approved'){
                    $resolve('approval:'.$ref,$stamp);
                    $resolve('browser',$stamp);
                }
                break;
            case 'attempt':
                $ref=(int)$r['id'];$key=$r['key'];$group='punch:'.$key;
                $failure=!isset($results[$ref])&&$now-$stamp>60;
                $reason=$failure?'unfinished':'started';
                $resolve('browser',$stamp);
                break;
            case 'result':
                $ref=(int)$r['ref'];$attempt=$attempts[$ref]??null;
                if(!$attempt)continue 2;
                $key=$attempt['key'];$info+=phoneInfo($attempt);
                $reason=$r['outcome'];$group='punch:'.$key;
                $failure=!in_array($reason,['inside','escort'],true);
                if(!$failure){$resolve($group,$stamp);$succeeded[$key]=$stamp;}
                break;
            default:continue 2;
        }
        $entry=compact('stamp','reason','ref','key','failure')+$info;
        if(isset($r['day']))$entry['day']=$r['day'];
        $timeline[]=$entry;
        if($failure){
            $resolved=null;
            if($reason==='network'&&isset($r['reported'],$succeeded[$key])&&$r['reported']<=$succeeded[$key])$resolved=$succeeded[$key];
            if(!$resolved)$pending[$group][]=count($problems);
            $problems[]=$entry+['first'=>$first[$key]??null,'resolved'=>$resolved];
        }
    }
    if(!$problems)return null;
    $open=count(array_filter($problems,fn($p)=>!$p['resolved']));
    return compact('timeline','problems','open');
}

// Follow the same request if the administrator finishes approval on a later day.
function reviewHistory($e,$d,$events){
    $history=technicalHistory($events,time());
    if(!$history||!$history['open']||$d>=today())return $history;
    $refs=[];
    foreach($history['problems'] as $p)if(!$p['resolved']&&$p['ref']&&!$p['key'])$refs[$p['ref']]=true;
    if(!$refs)return $history;
    foreach(rows('browser',$e) as $r)
        if($r['day']>$d&&$r['status']==='approved'&&isset($refs[$r['ref']]))$events[]=$r;
    return technicalHistory($events,time());
}

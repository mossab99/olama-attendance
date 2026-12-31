<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;

const ATTENDANCE_RELEASE='0.6.1';
const CLOCK_TOLERANCES=[30,60,120];
function clockTolerance($policy){
    $seconds=$policy['clockTolerance']??120;
    return in_array($seconds,CLOCK_TOLERANCES,true)?$seconds:120;
}
function clockSample($started,$tolerance=120){
    $ms=(int)round(microtime(true)*1000);
    return ['serverMs'=>$ms,'remainingMs'=>max(0,($started+60)*1000-$ms),'clockTolerance'=>$tolerance];
}
// Anchor the first device clock observation to this server-side attempt.
// Never accept an offset, policy or corrected GPS time supplied by the client.
function clockAnchor($payload,$serverMs){
    $sent=$payload['clockSentMs']??null;
    if(!is_int($sent)||abs($sent-$serverMs)>86400000)return [];
    return ['anchorMs'=>$serverMs,'offsetFloorMs'=>$sent-$serverMs];
}
function assessClock($attempt,$payload,$nowMs,$tolerance){
    $base=['tolerance'=>$tolerance];
    $stamp=$payload['reading']['timestamp']??null;
    if((!is_int($stamp)&&!is_float($stamp))||!is_finite($stamp)||$stamp<=0||$stamp>1e14)return $base;
    $anchor=$attempt['anchorMs']??null;
    $low=$attempt['offsetFloorMs']??null;
    $received=$payload['clockReceivedMs']??null;
    $sent=$payload['clockSentMs']??null;
    if(!is_int($anchor)||!is_int($low)||!is_int($received)||!is_int($sent))return $base;
    // Device minus server time is bracketed by sending and receiving begin.
    // Check the verification packet independently and allow for transit delay.
    $high=$received-$anchor;
    $last=$sent-$nowMs;
    $localAge=$sent-$stamp;
    if($high<$low||$high-$low>4000||$sent<$received||$last>$high+2||$last<$low-4000)
        return $base+['clockIssue'=>'unstableClock','reject'=>$localAge>30000||$localAge< -5000];
    $delta=($low+$high)/2;
    $base['estimatedMs']=$delta;
    if(abs($delta)>$tolerance*1000)return $base+['clockIssue'=>'clockLimit','reject'=>true];
    $rawAge=$nowMs-$stamp;
    $base['adjustedAgeMs']=(int)round($rawAge+$delta);
    $base['appliedMs']=$delta;
    // The entire possible age range must fit, even with network uncertainty.
    if($localAge>30000||$rawAge+$high>30000)return $base+['clockIssue'=>'oldFix','reject'=>true];
    if($localAge< -5000||$rawAge+$low< -5000)return $base+['clockIssue'=>'futureFix','reject'=>true];
    return $base;
}
// This is a diagnostic projection only. Never use a client clock estimate to
// change the raw timestamp or make a location decision.
function gpsMetrics($site,$payload,$now,$outcome,$clock=[]){
    $m=['limit'=>(float)$site['accuracy']];
    $reading=$payload['reading']??null;
    $client=$payload['timing']??null;
    if(is_array($client)){
        foreach(['clockDeltaMs'=>[-86400000,86400000],'rttMs'=>[0,60000],'sampleMs'=>[0,60000],'rounds'=>[1,3]] as $field=>[$min,$max]){
            $v=$client[$field]??null;
            if(is_int($v)&&$v>=$min&&$v<=$max)$m[$field]=$v;
        }
        $causes=['timeout','unavailable','inaccurate','oldFix','futureFix','malformed'];
        foreach(array_slice(is_array($client['retries']??null)?$client['retries']:[],0,2) as $cause)
            if(in_array($cause,$causes,true))$m['retries'][]=$cause;
    }
    if(is_array($reading)){
        $a=$reading['accuracy']??null;
        if((is_float($a)||is_int($a))&&$a>0&&$a<=100000)$m['accuracy']=round($a,2);
        $stamp=$reading['timestamp']??null;
        if((is_int($stamp)||is_float($stamp))&&$stamp>0&&$stamp<1e14){
            $age=$now*1000-$stamp;
            $m['ageMs']=(int)round($age);
        }
    }
    if($outcome==='invalid'){
        $m['detail']=match($payload['locationError']??null){
            'futureFix'=>'futureFix','invalid'=>'malformed',default=>empty($reading)?'missingFix':'malformed'
        };
    }elseif($outcome==='stale'){
        $m['detail']=isset($age)?($age<0?'futureFix':'oldFix'):'badTime';
        // A slow request makes a clock estimate unreliable. Require the
        // reported skew to explain the failure within half a round trip.
        if(isset($age,$m['clockDeltaMs'],$m['rttMs'])&&$m['rttMs']<=4000){
            $drift=$m['clockDeltaMs'];$localAge=$age+$drift;
            if($localAge>=-5000&&$localAge<=30000&&abs($drift)>5000+$m['rttMs']/2)
                $m['detail']=$age<0?'clockAhead':'clockBehind';
        }
    }
    if($outcome==='stale'&&isset($clock['clockIssue']))$m['detail']=$clock['clockIssue'];
    return $m+array_intersect_key($clock,array_flip(['tolerance','estimatedMs','appliedMs','adjustedAgeMs','clockIssue']));
}

// Report only coarse, allowlisted client information. Never copy request bodies into the log.
function phoneInfo($p){
    $info=[];
    foreach(['os'=>['iOS','Android','Other'],'agent'=>['Safari','Chrome','Firefox','Edge','Samsung','Embedded','Other'],'interface'=>['full','lite']] as $field=>$values)
        if(in_array($p[$field]??null,$values,true))$info[$field]=$p[$field];
    if(isset($info['os'])&&$info['os']!=='Other'&&is_int($p['osMajor']??null)&&$p['osMajor']>=1&&$p['osMajor']<=99)$info['osMajor']=$p['osMajor'];
    return $info;
}
function movementKey($key){
    return is_string($key)&&preg_match('/^[0-9]{1,3}-(in|out|(exit|return)[2-9]?)$/D',$key)?$key:'';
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
    put('diagnostic',$e,$d,['release'=>ATTENDANCE_RELEASE]+$data);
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
                if($reason==='cancelled')break;
                $failure=!in_array($reason,['inside','escort'],true);
                if(!$failure){$resolve($group,$stamp);$succeeded[$key]=$stamp;}
                break;
            default:continue 2;
        }
        $entry=compact('stamp','reason','ref','key','failure')+$info;
        $entry['release']=$r['release']??'unknown';
        if($r['kind']==='result'&&isset($r['metrics']))$entry['metrics']=$r['metrics'];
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

// Build aggregates from all scoped attempts, including employees with no issues.
// GPS acquisition retries are not separate punches. No raw events leave this accumulator.
function countPunches(&$groups,$rows,$now){
    $results=[];$stops=[];
    foreach($rows as $r){
        if($r['kind']==='result')$results[$r['ref']]=$r;
        if($r['kind']==='diagnostic'&&!empty($r['attempt']))$stops[$r['attempt']]=$r;
    }
    $employee=[];$starts=[];$tries=[];
    $zone=new \DateTimeZone('Asia/Amman');
    foreach($rows as $r){
        if($r['kind']!=='attempt')continue;
        $id=$r['id'];$key=$r['key'];$start=(int)$r['stamp'];
        $result=$results[$id]??null;
        if(($result['outcome']??null)==='cancelled')continue;
        $reason=$result['outcome']??$stops[$id]['reason']??($now-$start>60?'unfinished':'pending');
        $ok=in_array($reason,['inside','escort'],true);
        $release=$result['release']??$r['release']??'unknown';
        $gps=!empty($r['gps']);
        $os=phoneInfo($r)['os']??'Unknown';
        $metrics=$result['metrics']??[];
        foreach(['all',$release] as $version){
            $groups[$version]??=[
                'employees'=>0,'firstSuccess'=>0,'firstPending'=>0,'attempts'=>0,'pending'=>0,'completed'=>0,
                'triesToSuccess'=>0,'secondsToSuccess'=>0,'recovered'=>0,'devices'=>[],'hours'=>[],'reasons'=>[]
            ];
            $g=&$groups[$version];
            if(!isset($employee[$version])){
                $employee[$version]=true;
                $g['employees']++;
                if($ok)$g['firstSuccess']++;
                if($reason==='pending')$g['firstPending']++;
            }
            $g['attempts']++;
            $starts[$version][$key]??=$start;
            $tries[$version][$key]=($tries[$version][$key]??0)+1;
            if($reason==='pending'){$g['pending']++;continue;}
            if($gps){
                $g['devices'][$os]??=['success'=>0,'total'=>0];
                $g['devices'][$os]['total']++;
                if($ok)$g['devices'][$os]['success']++;
            }
            if($ok){
                $g['completed']++;
                $g['triesToSuccess']+=$tries[$version][$key];
                $g['secondsToSuccess']+=max(0,(int)$result['stamp']-$starts[$version][$key]);
                if(($metrics['rounds']??0)>1)$g['recovered']++;
            }else{
                $hour=(new \DateTimeImmutable('@'.$start))->setTimezone($zone)->format('H:00');
                $g['hours'][$hour]=($g['hours'][$hour]??0)+1;
                if($gps){
                    $cause=$metrics['detail']??$reason;
                    $g['reasons'][$cause]=($g['reasons'][$cause]??0)+1;
                }
            }
        }
        unset($g);
    }
}

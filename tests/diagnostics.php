<?php
namespace Olama\Attendance;
if(PHP_SAPI!=='cli')exit;
define('ABSPATH',__DIR__);
require __DIR__.'/../store.php';
require __DIR__.'/../actions.php';
function verifyTest($ok,$name){
    if(!$ok)throw new \Exception($name);
    echo "PASS $name\n";
}
$rows=[
    ['kind'=>'browser','id'=>1,'stamp'=>10,'status'=>'pending','digest'=>'secret','code'=>'hidden'],
    ['kind'=>'diagnostic','stamp'=>11,'reason'=>'codeMismatch','ref'=>1],
    ['kind'=>'browser','stamp'=>12,'status'=>'approved','ref'=>2],
    ['kind'=>'attempt','id'=>4,'key'=>'0-in','stamp'=>20,'os'=>'iOS','token'=>'hidden'],
    ['kind'=>'result','ref'=>4,'stamp'=>25,'outcome'=>'denied'],
    ['kind'=>'attempt','id'=>6,'key'=>'0-out','stamp'=>28],
    ['kind'=>'result','ref'=>6,'stamp'=>29,'outcome'=>'inside']
];
$a=technicalHistory($rows,100);
verifyTest($a['open']===2,'unrelated approval or different punch cannot resolve failure');
$rows[]=['kind'=>'browser','stamp'=>32,'status'=>'approved','ref'=>1];
$rows[]=['kind'=>'attempt','id'=>8,'stamp'=>40,'key'=>'0-in'];
$rows[]=['kind'=>'result','ref'=>8,'stamp'=>46,'outcome'=>'inside'];
$a=technicalHistory($rows,100);
verifyTest(!$a['open']&&$a['problems'][1]['resolved']===46,'matching successes resolve previous failures');
verifyTest($a['problems'][1]['first']===20&&$a['problems'][1]['os']==='iOS','first server timestamp remains available');
verifyTest(!preg_match('/hidden|secret|digest|token|latitude|longitude/',json_encode($a)),'sensitive fields excluded');
$rows[]=['kind'=>'attempt','id'=>10,'stamp'=>70,'key'=>'1-in'];
verifyTest(technicalHistory($rows,130)['open']===0,'no failure before verification expires');
$b=technicalHistory($rows,131);
verifyTest($b['open']===1&&$b['problems'][2]['reason']==='unfinished'&&$b['problems'][2]['first']===70,'interruption flagged after expiry by shift');
$rows[]=['kind'=>'diagnostic','stamp'=>132,'key'=>'1-in','attempt'=>10,'reason'=>'expiredAttempt'];
verifyTest(technicalHistory($rows,133)['open']===1,'one expired attempt counted once');
verifyTest(phoneInfo(['agent'=>'untrusted string','os'=>'iOS','code'=>'secret','interface'=>'lite'])===['os'=>'iOS','interface'=>'lite'],'device metadata restricted');

require_once __DIR__.'/../day.php';
$site=['lat'=>0,'lng'=>0,'accuracy'=>35,'radius'=>100];
$now=1800000000;
$reading=['lat'=>0,'lng'=>0,'accuracy'=>35,'timestamp'=>$now*1000];
foreach([[-30001,'stale'],[-30000,'inside'],[5000,'inside'],[5001,'stale']] as [$offset,$expected]){
    $raw=['timestamp'=>$now*1000+$offset]+$reading;
    verifyTest(geo($site,$raw,$now)===$expected,"original timestamp bound $offset ms");
}
verifyTest(geo($site,['accuracy'=>35.01]+$reading,$now)==='inaccurate','accuracy limit unchanged');
verifyTest(geo($site,['lat'=>rad2deg(70/6371000)]+$reading,$now)==='boundary','accuracy circle must stay inside radius');
verifyTest(geo($site,['lat'=>rad2deg(200/6371000)]+$reading,$now)==='outside','outside school denied');
foreach([[12000,12000,'clockAhead'],[-45000,-45000,'clockBehind'],[-45000,0,'oldFix'],[11000,0,'futureFix']] as [$offset,$delta,$why]){
    $raw=['timestamp'=>$now*1000+$offset]+$reading;
    $detail=gpsMetrics($site,['reading'=>$raw,'timing'=>['clockDeltaMs'=>$delta,'rttMs'=>20,'sampleMs'=>500,'rounds'=>2,'retries'=>['oldFix','sensitive data'],'lat'=>5]],$now,geo($site,$raw,$now));
    verifyTest($detail['detail']===$why&&$detail['ageMs']===-$offset&&geo($site,$raw,$now)==='stale',"diagnose $why without changing outcome");
    verifyTest($detail['retries']===['oldFix']&&!isset($detail['lat'],$detail['lng'],$detail['timestamp']),'only whitelisted measurements');
}
$groups=[];
$events=[
 ['kind'=>'attempt','id'=>1,'stamp'=>$now-30,'key'=>'0-in','gps'=>true,'os'=>'iOS','release'=>'0.3.5'],
 ['kind'=>'result','ref'=>1,'stamp'=>$now-29,'outcome'=>'stale','metrics'=>['detail'=>'oldFix'],'release'=>'0.3.5'],
 ['kind'=>'attempt','id'=>2,'stamp'=>$now-20,'key'=>'0-in','gps'=>true,'os'=>'iOS','release'=>'0.3.5'],
 ['kind'=>'result','ref'=>2,'stamp'=>$now-10,'outcome'=>'inside','metrics'=>['rounds'=>2],'release'=>'0.3.5']
];
countPunches($groups,$events,$now);
countPunches($groups,[
 ['kind'=>'attempt','id'=>3,'stamp'=>$now-30,'key'=>'0-in','gps'=>true,'os'=>'Android'],
 ['kind'=>'result','ref'=>3,'stamp'=>$now-26,'outcome'=>'inside']
],$now);
countPunches($groups,[['kind'=>'attempt','id'=>4,'stamp'=>$now-2,'key'=>'0-in','gps'=>true]],$now);
$all=$groups['all'];
verifyTest($all['employees']===3&&$all['firstSuccess']===1&&$all['firstPending']===1,'distinct employees, include successes and separate pending');
verifyTest($all['completed']===2&&$all['secondsToSuccess']===24&&$all['triesToSuccess']===3&&$all['recovered']===1,'duration, retries and automatic recovery');
verifyTest($all['devices']['iOS']===['success'=>1,'total'=>2]&&$all['devices']['Android']['total']===1,'platform denominators');
verifyTest($groups['unknown']['attempts']===2&&$groups['0.3.5']['attempts']===2&&$all['reasons']===['oldFix'=>1]&&array_sum($all['hours'])===1,'version, cause and hourly breakdown');

verifyTest(clockTolerance([])===120,'existing configurations default to 120 seconds');
foreach([30,60,120] as $limit){
    validateClockTolerance(['clockTolerance'=>$limit]);
    verifyTest(clockTolerance(['clockTolerance'=>$limit])===$limit,"policy accepts $limit seconds");
}
foreach([null,'120',0,15,121,300] as $value){
    try{validateClockTolerance(['clockTolerance'=>$value]);throw new \Exception('accepted invalid tolerance');}
    catch(Fault $expected){}
}
verifyTest(true,'invalid settings rejected');
function clockCase($offset,$age,$tolerance=120,$trip=0,$jump=0,$changes=[]){
    global $now,$reading,$site;
    $ms=$now*1000;$start=$ms-10000;
    $a=clockAnchor(['clockSentMs'=>$start+$offset-intdiv($trip,2)],$start);
    $p=['clockReceivedMs'=>$start+$offset+intdiv($trip,2),'clockSentMs'=>$ms+$offset+$jump,
        'reading'=>$changes+['timestamp'=>$ms+$offset-$age]+$reading];
    $check=assessClock($a,$p,$ms,$tolerance);
    return [geo($site,$p['reading'],$now,$check),$check,gpsMetrics($site,$p,$now,'inside',$check)];
}
foreach([30,60,120] as $limit)foreach([-1,1] as $sign){
    $delta=$limit*$sign*1000;
    [$result,$clock,$metrics]=clockCase($delta,2000,$limit,200);
    verifyTest($result==='inside'&&$metrics['appliedMs']===$delta&&$metrics['adjustedAgeMs']===2000,"fresh fix compensated at $delta ms");
    verifyTest(clockCase($delta+$sign,2000,$limit,200)[0]==='stale',"reject beyond $delta ms");
}
foreach([[-5001,'stale'],[-5000,'inside'],[30000,'inside'],[30001,'stale'],[110000,'stale']] as [$age,$expected]){
    verifyTest(clockCase(90000,$age)[0]===$expected&&clockCase(-90000,$age)[0]===$expected,"freshness preserved at $age ms after compensation");
}
verifyTest(clockCase(90000,29990,120,200)[0]==='stale','uncertainty cannot extend freshness window');
verifyTest(clockCase(-90000,1000,120,4500)[0]==='stale','slow round trip cannot authorize compensation');
verifyTest(clockCase(90000,1000,120,50,8000)[0]==='stale','clock change disables compensation');
verifyTest(clockCase(90000,1000,120,50,0,['accuracy'=>40])[0]==='inaccurate','compensation still checks accuracy');
verifyTest(clockCase(-90000,1000,120,50,0,['lat'=>0.01])[0]==='outside','compensation still checks geofence');
$old=['timestamp'=>$now*1000-90000]+$reading;
$fake=assessClock([],['reading'=>$old,'timing'=>['clockDeltaMs'=>-90000],'clockTolerance'=>500],$now*1000,120);
verifyTest(geo($site,$old,$now,$fake)==='stale','unanchored timing fields never authorize an old reading');

verifyTest(phoneInfo(['agent'=>'Embedded','ua'=>'private'])===['agent'=>'Embedded'],'embedded browser classification excludes raw agent');
$band=null;
verifyTest(geo($site,['lat'=>rad2deg(144/6371000)]+$reading,$now,[],$band)==='outside'&&$band===40,'rounded distance beyond perimeter');
verifyTest(geo($site,['lat'=>1]+$reading,$now,[],$band)==='outside'&&$band===500,'distance capped at 500 m');
$cancel=[
    ['kind'=>'attempt','id'=>10,'stamp'=>$now-90,'key'=>'0-in','gps'=>true],
    ['kind'=>'result','ref'=>10,'stamp'=>$now-85,'outcome'=>'cancelled']
];
$counts=[];
countPunches($counts,$cancel,$now);
verifyTest(!$counts&&technicalHistory($cancel,$now)===null,'cancelled location acquisition is neither a failure nor a success');

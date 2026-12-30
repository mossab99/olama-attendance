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

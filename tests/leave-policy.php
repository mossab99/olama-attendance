<?php
// Leave year, group policies, seasonal holidays, departure limits and conversion.
namespace {
    if(PHP_SAPI!=='cli')exit;
    define('ABSPATH',__DIR__);
    $schoolYears=['2025-08-24','2026-08-23'];
    function olama_core(){return new class{
        function academic_calendar(){return $this;}
        function years(){return array_map(fn($d)=>(object)['id'=>1,'start_date'=>$d,'end_date'=>''],$GLOBALS['schoolYears']);}
    };}
    function sanitize_text_field($s){return trim((string)$s);}
    function wp_generate_uuid4(){return uniqid('',true);}
}
namespace Olama\Attendance {
class Fault extends \RuntimeException{public ?array $diagnostic=null;public bool $recorded=false;}
function check($ok,$msg='invalid',$code=400){if(!$ok)throw new Fault($msg,$code);}
function allow($ok){check($ok,'denied',403);}
function dateOK($d){check(is_string($d)&&date('Y-m-d',strtotime($d))===$d);return $d;}
function today(){return $GLOBALS['now']??'2027-02-01';}
function last($rows){return end($rows)?:[];}
function roster(){
    if(isset($GLOBALS['testStaff']))return $GLOBALS['testStaff'];
    static $list;
    foreach(['admin'=>11,'teacher'=>12,'driver'=>13,'new'=>14] as $e=>$uid)$list[$e]=['eid'=>$e,'uid'=>$uid,'name'=>$e];
    return $list;
}
function config(){return $GLOBALS['live'];}
function knownStaff($e){return isset(roster()[$e])||$e==='gone';}
function formerStaff($ids){$o=[];foreach($ids as $e)$o[$e]=['eid'=>$e,'uid'=>0,'name'=>$e,'former'=>true];return $o;}
function person($e){return roster()[$e]??formerStaff([$e])[$e];}
function lastPunch($e){return max(array_column(rows('event',$e),'day')?:['']);}
function reportStaff($from,$to){
    $ids=[];foreach(rows(null,null,$from,$to) as $r)if($r['employee']&&!isset(roster()[$r['employee']]))$ids[$r['employee']]=$r['employee'];
    return roster()+formerStaff($ids);
}
function primeDay($d){}
function workPolicy($c,$d){return $c;}
function scope($c,$e){return true;}
function can($cap){return true;}
function independent($e,$r){}
if(!defined('OA_TEST_DIGEST')){function validateRecipients($c){}}
function get_current_user_id(){return $GLOBALS['uid'];}
function note($p){return $p['reason']??'test';}
function rows($kind=null,$e=null,$from=null,$to=null,$id=null){
    return array_values(array_filter($GLOBALS['store'],fn($r)=>($kind===null||$r['kind']===$kind)&&($e===null||$r['employee']===$e)&&
        ($from===null||$r['day']>=$from)&&($to===null||$r['day']<=$to)&&($id===null||$r['id']===$id)));
}
function put($kind,$employee,$day,$data){
    $id=count($GLOBALS['store'])+2;
    $GLOBALS['store'][]=compact('id','kind','employee','day')+['actor'=>get_current_user_id(),'stamp'=>1]+$data;
    return $id;
}
require __DIR__.'/../leave.php';
require __DIR__.'/../day.php';
require __DIR__.'/../actions.php';
require __DIR__.'/../transport.php';
function expect($ok,$name){if(!$ok)throw new \Exception('FAIL '.$name);echo "PASS $name\n";}
function same($a,$b,$name){if($a!=$b)throw new \Exception("FAIL $name: ".json_encode($a).' expected '.json_encode($b));echo "PASS $name\n";}
function refused($fn,$text,$name){
    try{$fn();}catch(Fault $e){expect(str_contains($e->getMessage(),$text),$name.' · '.$e->getMessage());return;}
    throw new \Exception('FAIL accepted '.$name);
}
$store=[];$uid=1;
$week=array_fill(0,5,[['07:30','14:30','school']]);$week[]=[];$week[]=[];
$type=fn($id,$class='paid',$more=[])=>['id'=>$id,'name'=>$id,'classification'=>$class]+$more+['annual'=>false,'half'=>false,'calendar'=>false,'evidence'=>false,'recommend'=>false,'limit'=>0,'retro'=>400];
$grant=fn($type,$days,$over='block',$open=false)=>compact('type','days','over','open')+['grant'=>'full'];
$c=['mode'=>'off','scope'=>[],'pilot'=>[],'balances'=>[],'plans'=>[],'window'=>60,'early'=>10,'late'=>5,'validity'=>365,
    'sites'=>['school'=>['lat'=>0,'lng'=>0,'radius'=>100,'accuracy'=>25]],
    'permissions'=>['minutes'=>240,'count'=>8],
    'calendarRules'=>[
        'types'=>[['id'=>'s','name'=>'مدرسي']],
        'templates'=>[['id'=>'t','name'=>'دوام','type'=>'s','from'=>'2025-08-24','to'=>'2027-08-31','week'=>$week]],
        'groups'=>[['id'=>'ga','name'=>'إداريون','staff'=>['admin'],'template'=>'t'],['id'=>'gt','name'=>'معلمون','staff'=>['teacher'],'template'=>'t'],['id'=>'gd','name'=>'سائقون','staff'=>['driver'],'template'=>'t']],
        'holidays'=>[
            ['name'=>'عطلة الشتاء','from'=>'2027-01-17','to'=>'2027-01-30','kind'=>'season','groups'=>['gt','gd']],
            ['name'=>'عطلة رسمية','from'=>'2027-01-20','to'=>'2027-01-20'],
        ]],
    'leave'=>['year'=>'academic','types'=>[$type('سنوية','paid',['annual'=>true,'half'=>true]),$type('مرضية'),$type('دون راتب','unpaid'),$type('مهمة','duty')],'permits'=>[],'limits'=>[],
        'policies'=>[
            ['id'=>'flex','name'=>'إداري','basis'=>'flex','fixed'=>0,'groups'=>['ga'],'staff'=>[],'limits'=>['daily'=>3],
                'entitlements'=>[$grant('سنوية',14),$grant('مرضية',14,'unpaid'),$grant('دون راتب',0,'block',true),$grant('مهمة',0,'block',true)],
                'convert'=>['minutes'=>120,'count'=>2,'type'=>'سنوية','units'=>'auto']],
            ['id'=>'fixed','name'=>'معلم وسائق','basis'=>'fixed','fixed'=>14,'groups'=>['gt','gd'],'staff'=>[],'limits'=>['daily'=>3,'count'=>4],
                'entitlements'=>[$grant('سنوية',0,'unpaid'),$grant('مرضية',2,'unpaid')],
                'convert'=>['minutes'=>120,'count'=>2,'type'=>'سنوية','units'=>'auto']],
        ]]];
$live=$c;
if(defined('OA_REVIEW_TEST'))return;
validate($c);validateLeave($c);
expect(true,'configuration accepted');

$p=leavePeriod($c,'2027-02-01');
same([$p['from'],$p['to'],$p['label']],['2026-08-23','2027-08-22','2026/2027'],'current academic year');
same(leavePeriod($c,'2026-07-15')['to'],'2026-08-22','summer belongs to the ending year');
same(leavePeriod($c,'2028-01-01')['from'],'2027-08-23','year not yet entered in the system');
same(leavePeriod($c,'2024-10-01')['from'],'2024-08-24','date before the first known year');
same(leavePeriod(['leave'=>['year'=>'calendar']],'2027-02-01')['to'],'2027-12-31','calendar year option');

same(schedule($c,'teacher','2027-01-18'),[],'seasonal holiday applies to teachers');
expect(count(schedule($c,'admin','2027-01-18'))===1,'administrators keep working in the season');
same(schedule($c,'admin','2027-01-20'),[],'official holiday applies to everyone');
same(calendarDate($c,'teacher','2027-01-20')['kind'],'official','official holiday wins inside a season');
same(fixedHolidays($c,'teacher','2027-02-01'),['planned'=>9,'past'=>9,'gaps'=>0],'weekends and official holidays not charged');

$ask=function($e,$from,$to,$category,$more=[])use(&$c){return leaveRange($c,$e,$from,$more+['until'=>$to,'category'=>$category]);};
$approve=function($e,$ids)use(&$c){foreach((array)$ids as $ref)decision($c,$e,['ref'=>$ref,'status'=>'approved']);};
$q=$ask('admin','2027-02-07','2027-02-09','سنوية',['preview'=>true]);
same([$q['paid'],$q['unpaid']],[3,0],'administrator leave paid from balance');
same($store,[],'preview stores nothing');
$approve('admin',$ask('admin','2027-02-07','2027-02-09','سنوية'));
same(balance($c,'admin','2027-02-01')['سنوية']['available'],11,'balance used');
same([last(rows('request','admin'))['from'],last(rows('request','admin'))['until']],['2027-02-07','2027-02-09'],'request keeps its own dates');
refused(fn()=>$ask('admin','2027-03-01','2027-03-31','سنوية'),'غير كاف','administrator cannot exceed balance');
$approve('admin',$ask('admin','2027-02-10','2027-02-10','دون راتب'));
same(day($c,'admin','2027-02-10')['pay']['unpaid'],1,'unpaid leave deducted');

$q=$ask('teacher','2027-02-07','2027-02-08','سنوية',['preview'=>true]);
same([$q['paid'],$q['unpaid']],[0,2],'teacher annual leave on duty days deducted');
$ids=$ask('teacher','2027-02-07','2027-02-08','سنوية');$approve('teacher',$ids);
$row=day($c,'teacher','2027-02-07');
expect($row['leave']&&$row['pay']['unpaid']==1&&$row['deficit']===0,'deducted once as a day, never again as a deficit');
$q=$ask('teacher','2027-02-14','2027-02-16','مرضية',['preview'=>true]);
same([$q['paid'],$q['unpaid']],[2,1],'sick leave paid to its limit, then deducted');
$ids=$ask('teacher','2027-02-14','2027-02-16','مرضية');$approve('teacher',$ids);
same(array_sum(array_column(payEffects($c,'teacher','2027-02-14','2027-02-16'),'unpaid')),1,'only the excess day deducted');
decision($c,'teacher',['ref'=>$ids[0],'status'=>'cancelled']);
same(balance($c,'teacher','2027-02-01')['مرضية']['available'],1,'cancellation returns the paid day');

$leave=function($e,$d,$a,$b,$purpose='personal',$more=[])use(&$c){return submit($c,$e,$d,$more+['type'=>'permission','purpose'=>$purpose,'start'=>$a,'finish'=>$b]);};
$d='2027-03-01';
$e1=$leave('admin',$d,'09:00','10:00',more:['preview'=>true]);
same($e1['convert'],null,'one hour does not convert');
$approve('admin',$leave('admin',$d,'09:00','10:00'));
refused(fn()=>$leave('admin',$d,'09:30','10:30'),'تتداخل','overlapping departures refused');
$approve('admin',$leave('admin',$d,'11:00','11:30'));
same($leave('admin',$d,'12:00','12:15',more:['preview'=>true])['convert']['units'],0.5,'third departure converts by count');
same(array_column(day($c,'admin',$d)['permissionStats'],'allowed'),[3600,1800],'several departures in a day');
$approve('admin',$leave('admin',$d,'12:00','12:15'));
same(balance($c,'admin',$d)['سنوية']['available'],10.5,'converted half day charged to balance');
refused(fn()=>$leave('admin',$d,'13:00','13:10'),'في اليوم','daily limit');
$at=fn($k,$t)=>put('event','admin',$d,['key'=>$k,'effective'=>at($d,$t)]);
$at('0-in','07:30');$at('0-exit','09:00');
same(array_column(day($c,'admin',$d,at($d,'10:00'))['actions'],'key'),['0-return'],'away blocks checkout and other exits');
$at('0-return','10:00');
expect(in_array('0-exit2',array_column(day($c,'admin',$d,at($d,'11:00'))['actions'],'key'),true),'second departure has its own taps');
$at('0-exit2','11:00');$at('0-return2','11:30');$at('0-out','14:30');
$row=day($c,'admin',$d,at($d,'16:00'));
expect(!$row['conflict']&&$row['pay']['converted']==0.5&&in_array('converted',$row['flags'],true),'converted day flagged');

$d='2027-03-02';
$approve('teacher',$leave('teacher',$d,'08:00','10:30'));
$row=day($c,'teacher',$d);
same([$row['pay']['converted'],$row['pay']['unpaid']],[0.5,0.5],'teacher departure over two hours deducted as half a day');
put('event','teacher',$d,['key'=>'0-in','effective'=>at($d,'07:30')]);
put('event','teacher',$d,['key'=>'0-exit','effective'=>at($d,'08:00')]);
put('event','teacher',$d,['key'=>'0-return','effective'=>at($d,'09:00')]);
put('event','teacher',$d,['key'=>'0-out','effective'=>at($d,'14:30')]);
same(day($c,'teacher',$d)['pay']['converted'],0,'actual return within two hours cancels conversion');
$d='2027-03-03';
$approve('teacher',$leave('teacher',$d,'08:00','09:00'));
foreach(['0-in'=>'07:30','0-exit'=>'08:00','0-return'=>'12:00','0-out'=>'14:30'] as $k=>$t)put('event','teacher',$d,['key'=>$k,'effective'=>at($d,$t)]);
$row=day($c,'teacher',$d,at($d,'16:00'));
same([$row['pay']['proposed'],$row['pay']['unpaid'],$row['proposed']],[1,0,1],'unapproved overrun only proposes a deduction');
$now='2027-03-10';
expect(count(array_filter(dayExceptions($c,$d,true)['open'],fn($x)=>$x['subject']==='overrun'&&$x['day']===$d))===1,'overrun listed for a decision');
$judge=function($e,$d,$subject,$outcome,$more=[])use(&$c){return decideDay($c,$e,$d,$more+compact('subject','outcome')+['reason'=>'reviewed']);};
refused(fn()=>$judge('teacher',$d,'overrun','confirmed',['units'=>0.5]),'تغيّرت','stale overrun figures refused');
$judge('teacher',$d,'overrun','waived');
$row=day($c,'teacher',$d,at($d,'16:00'));
same([$row['pay']['unpaid'],$row['proposed'],$row['deficit']>0],[0,0,true],'waived overrun stays visible as lost time');
$judge('teacher',$d,'overrun','confirmed',['units'=>1]);
$row=day($c,'teacher',$d,at($d,'16:00'));
same([$row['pay']['unpaid'],$row['deficit']],[1,0],'confirmed overrun charged once');
put('event','teacher',$d,['key'=>'0-return','effective'=>at($d,'10:30')]);
same(day($c,'teacher',$d)['proposed'],0.5,'changed punches need a new decision');
array_pop($store);

$live=$c=['mode'=>'active']+$c;
$store[]=['id'=>900,'kind'=>'config','employee'=>'','day'=>'2027-03-01','actor'=>1,'stamp'=>1,'settings'=>[]];
$gone=function($e,$d)use(&$c){return (bool)array_filter(dayExceptions($c,$d,true)['open'],fn($x)=>$x['subject']==='absence'&&$x['eid']===$e&&$x['day']===$d);};
expect($gone('teacher','2027-03-08')&&!$gone('teacher','2027-03-05')&&!$gone('teacher','2027-03-10'),'absence proposed for past working days only');
expect(!$gone('new','2027-03-08'),'no absence without a schedule');
same(dayExceptions($c,'2027-02-15',true)['open'],[],'no absence before recording started');
expect(anomaly(10,8)&&!anomaly(9,9)&&!anomaly(10,7),'collective alert thresholds');
$c['reviewStart']='2027-03-09';
expect(!$gone('teacher','2027-03-08'),'official start excludes historical absences');
unset($c['reviewStart']);
foreach(['outage','closed','normal'] as $result){
    decideNotice($c,'2027-03-08',['outcome'=>$result,'groups'=>['gt'],'reason'=>'test']);
    expect($gone('teacher','2027-03-08')===($result==='normal')&&$gone('driver','2027-03-08'),'scope of day decision '.$result);
    expect((bool)schedule($c,'teacher','2027-03-08')===($result!=='closed'),'schedule after '.$result);
}
same(day($c,'teacher','2027-03-08')['pay'],null,'undecided absence never deducted');
$judge('teacher','2027-03-08','absence','unexcused');
$row=day($c,'teacher','2027-03-08');
same([$row['status'],$row['pay']['absent'],$row['missing'],$row['deficit']],['absent',1,0,0],'confirmed absence charged as one day');
$id=put('request','teacher','2027-03-08',['type'=>'leave','category'=>'مرضية','units'=>1,'classification'=>'paid']);put('decision','teacher','2027-03-08',['ref'=>$id,'status'=>'approved']);
same([day($c,'teacher','2027-03-08')['status'],payEffects($c,'teacher','2027-03-08','2027-03-08')['2027-03-08']['absent']],['leave',0],'later approved leave replaces the absence');
$judge('teacher','2027-03-09','absence','excused');
same([day($c,'teacher','2027-03-09')['status'],day($c,'teacher','2027-03-09')['pay']],['excused',null],'excused absence has no deduction');
refused(fn()=>$judge('teacher','2027-03-07','absence','confirmed'),'invalid','mismatched decision refused');
$uid=12;refused(fn()=>$judge('teacher','2027-03-07','absence','excused'),'denied','nobody decides their own absence');$uid=1;

$c['calendarRules']['groups'][1]['staff'][]='gone';
put('event','gone','2027-03-03',['key'=>'0-in','effective'=>1]);
expect($gone('gone','2027-03-02')&&!$gone('gone','2027-03-04'),'former employee stays reportable until the last punch');
expect(isset(array_column(leaveReport($c,'2027-03-01',[])['rows'],null,'eid')['gone']),'former employee kept in the pay report');
validate($c);array_pop($c['calendarRules']['groups'][1]['staff']);

$c['leave']['policies'][0]['senior']=$c['leave']['policies'][1]['senior']=['years'=>5,'days'=>21];
$before=balance($c,'admin',$now)['سنوية']['available'];
$c['calendarRules']['service']=[['eid'=>'admin','from'=>'2022-03-11','to'=>''],['eid'=>'teacher','from'=>'2020-09-01','to'=>'']];
same(balance($c,'admin',$now)['سنوية']['available'],$before,'one day short of five years');
$now='2027-03-11';
same(balance($c,'admin',$now)['سنوية']['available'],$before+7,'21 days from the fifth anniversary');
same(leaveInfo($c,'teacher',$now)['fixed']['target'],21,'scheduled holidays follow the same seniority');
$c['calendarRules']['service']=[];unset($c['leave']['policies'][0]['senior'],$c['leave']['policies'][1]['senior']);
$c['leave']['policies'][0]['convert']['units']='full';
same($leave('admin','2027-03-15','08:00','10:30',more:['preview'=>true])['convert']['units'],1,'full day conversion');
$now='2027-02-01';
same($leave('teacher','2027-03-04','08:00','12:00','official',['preview'=>true])['convert'],null,'official departure never converts');

$c['mode']='off';
$before=payEffects($c,'teacher','2027-03-03','2027-03-03');
$changed=$c;$changed['leave']['policies'][1]['convert']['minutes']=600;
same(payEffects($changed,'teacher','2027-03-03','2027-03-03'),$before,'a new policy never rewrites earlier days');

$c['leave']['limits']['driver']=['minutes'=>30];
refused(fn()=>$leave('driver','2027-03-07','08:00','09:00'),'30','employee limit overrides the group');
unset($c['leave']['limits']['driver']);
$c['leave']['permits']=[['id'=>'u','name'=>'خاصة','mode'=>'temp','pay'=>'unpaid','limited'=>true,'converts'=>false]];
$approve('driver',$leave('driver','2027-03-07','08:00','09:00','u'));
same(payEffects($c,'driver','2027-03-07','2027-03-07')['2027-03-07']['seconds'],3600,'unpaid departure reported in time');
refused(fn()=>$leave('driver','2027-03-08','08:00','09:00','personal'),'غير متاح','removed departure type refused');

$c['balances']['driver']=['سنوية'=>5];
same(balance($c,'driver','2027-02-01')['سنوية']['available'],5,'employee exception overrides group');
same(balance($c,'driver','2027-02-01')['مرضية']['available'],2,'other types still follow the group');
unset($c['balances']['driver']);
same(entitlements($c,'new'),[],'employee without policy has no leave');
$monthly=$c;$monthly['leave']['policies'][0]['entitlements'][0]['grant']='monthly';
same(balance($monthly,'admin','2027-02-01')['سنوية']['earned'],7,'monthly accrual follows the academic year');

$report=array_column(leaveReport($c,'2027-02-01',[])['rows'],null,'eid');
same([$report['teacher']['paid'],$report['teacher']['unpaid'],$report['teacher']['fixed']['planned']],[1,3,9],'monthly pay report');

$bad=$c;$bad['leave']['policies'][1]['entitlements'][0]['days']=14;
refused(fn()=>validateLeaveSetup($bad),'مرصود مسبقاً','annual entitlement cannot be granted twice');
$bad=$c;$bad['leave']['policies'][1]['groups'][]='ga';
refused(fn()=>validateLeaveSetup($bad),'أكثر من سياسة','group in two policies');
$bad=$c;$bad['calendarRules']['groups'][0]['staff'][]='teacher';
refused(fn()=>validateLeaveSetup($bad),'مجموعتين','employee in two groups with different policies');
$bad['leave']['policies'][0]['staff']=['teacher'];validateLeaveSetup($bad);
same(policyOf($bad,'teacher')['id'],'flex','direct link settles the overlap');
$bad=$c;
$bad['leave']['policies'][0]['limits']=['daily'=>2];
$bad['leave']['policies'][0]['convert']['count']=1;
validateLeaveSetup($bad);
$bad['leave']['policies'][0]['limits']['daily']=0;
validateLeaveSetup($bad);
$bad['leave']['policies'][0]['limits']['daily']=1;
refused(fn()=>validateLeaveSetup($bad),'المغادرة رقم 2','show actual conversion number');
refused(fn()=>validateLeaveSetup($bad),'الحد اليومي','count conversion must be reachable');
$bad=$c;array_shift($bad['leave']['policies'][0]['entitlements']);$bad['leave']['policies'][0]['convert']=[];
refused(fn()=>validateLeave($bad),'لا يمكن حذف فئة','used leave type cannot disappear');
$bad=$c;$bad['calendarRules']['holidays'][]=['name'=>'x','from'=>'2027-01-28','to'=>'2027-02-02','kind'=>'season','groups'=>['gt']];
refused(fn()=>validatedCalendarPlans($bad),'تداخل','overlapping seasons for the same group');
$bad['calendarRules']['holidays'][2]['groups']=['ga'];validatedCalendarPlans($bad);
$bad=$c;array_pop($bad['calendarRules']['groups']);$bad['calendarRules']['holidays']=[];
refused(fn()=>guardCalendarGroups(['calendarRules'=>[]],$bad),'بسياسة إجازات','group used by a policy cannot be deleted');
$store=[];$uid=1;$now='2027-03-11';$d='2027-03-08';
$attempt=put('attempt','teacher',$d,['key'=>'0-in','token'=>'private']);
put('result','teacher',$d,['ref'=>$attempt,'outcome'=>'inaccurate','metrics'=>['accuracy'=>85,'lat'=>1]]);
$correction=['day'=>$d,'type'=>'correction','key'=>'0-in','effective'=>1,'status'=>'pending','attempt'=>$attempt];
$proof=attemptEvidence('teacher',$d,$correction);
same(array_keys($proof),['ref','stamp','outcome','accuracy'],'correction evidence is redacted');
expect(!bulkEligible($c,'teacher',$correction),'failure cannot authorize bulk approval');
expect(!attemptEvidence('teacher',$d,['key'=>'0-out']+$correction),'evidence must match the movement');
expect(!attemptEvidence('teacher',$d,['effective'=>1802]+$correction),'strict evidence time window');
put('period','teacher','2027-03-01',['stage'=>'prepare']);
refused(fn()=>decideNotice($c,$d,['outcome'=>'closed','groups'=>['gt'],'reason'=>'test']),'الفترة','prepared month blocked');
expect(!rows('day_notice'),'blocked mass change is atomic');
$store=[];
$pending=['status'=>'pending','expires'=>time()+3600,'uid'=>12,'code'=>'001122'];
$a=put('browser','teacher',$d,$pending);
$b=put('browser','teacher',$d,$pending);
browserDecision('teacher',['ref'=>$b,'status'=>'approved','code'=>'001122','reason'=>'test']);
same([browsers('teacher')[$a]['status'],browsers('teacher')[$b]['status']],['rejected','approved'],'code match retires duplicate pending browser');
echo "All leave policy checks passed\n";
}

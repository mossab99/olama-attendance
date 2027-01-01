<?php
namespace Olama\Attendance;
if(PHP_SAPI!=='cli')exit;
define('ABSPATH',__DIR__);
require __DIR__.'/../diagnostics.php';
require __DIR__.'/../day.php';
require __DIR__.'/../reports.php';
function check($ok,$msg='invalid',$code=400){if(!$ok)throw new \RuntimeException($msg);}
function dateOK($d){check(date('Y-m-d',strtotime($d))===$d);return $d;}
function today(){return '2027-02-01';}
function last($rows){return end($rows)?:[];}
function roster(){return ['01'=>['eid'=>'01','uid'=>1],'02'=>['eid'=>'02','uid'=>2]];}
function workPolicy($c,$date){return $c;}
function knownStaff($e){return isset(roster()[$e]);}
function person($e){return roster()[$e];}
function validateRecipients($c){}
function rows($kind){return $GLOBALS['fixtures'][$kind]??[];}
function allow($ok){check($ok);}
function can($cap){return true;}
function get_current_user_id(){return 3;}
function note($p){return 'review';}
function put($kind,$e,$d,$data){return $data;}
function denied($fn){try{$fn();}catch(\RuntimeException $e){return;}throw new \Exception('expected rejection');}

$week=array_fill(0,5,[['07:00','14:00','school']]);
$week[]=[];$week[]=[];
$rule=['name'=>'Normal','group'=>'g','template'=>'t','kind'=>'weekly','priority'=>10,'from'=>'2027-01-01','to'=>'2027-01-31'];
$holiday=['name'=>'Holiday','kind'=>'holiday','priority'=>50,'from'=>'2027-01-03','to'=>'2027-01-03']+$rule;
$season=['name'=>'Season','kind'=>'season','priority'=>20,'from'=>'2027-01-04','to'=>'2027-01-05','template'=>'s']+$rule;
$short=$week;$short[1]=[['08:00','11:00','school'],['12:00','13:00','school']];
$c=['mode'=>'active','scope'=>[],'pilot'=>[],'balances'=>[],'plans'=>[],'window'=>60,'early'=>10,'late'=>5,'validity'=>365,
    'sites'=>['school'=>['lat'=>0,'lng'=>0,'radius'=>100,'accuracy'=>25]],
    'calendarRules'=>['groups'=>[['id'=>'g','name'=>'Teachers','staff'=>['01']]],
        'templates'=>[['id'=>'t','name'=>'Normal','week'=>$week],['id'=>'s','name'=>'Short','week'=>$short]],
        'rules'=>[$rule,$holiday,$season],'service'=>[['eid'=>'01','from'=>'2027-01-02','to'=>'2027-01-30']]]];
validate($c);
$display=$c;
$display['calendarRules']['holidays']=[['from'=>'2027-01-08','to'=>'2027-01-08','name'=>'Friday']];
$display['calendarRules']['duties']=[['from'=>'2027-01-09','to'=>'2027-01-09','eid'=>'01','name'=>'Meeting','start'=>'08:00','finish'=>'09:00']];
check(restDay($display,'01','2027-01-08'));
check(restDay($display,'01','2027-01-09'));
check(!restDay($display,'01','2027-01-03'));
$display['calendarRules']['templates'][0]['week'][3]=[];
check(restDay($display,'01','2027-01-06'));
$frozen=['stage'=>'close','snapshot'=>['2027-01-06'=>['status'=>'holiday']]];
$GLOBALS['fixtures']['period']=[$frozen];
check(!restDay($display,'01','2027-01-06'));
check($GLOBALS['fixtures']['period']===[$frozen]);
unset($GLOBALS['fixtures']['period']);
$empty=$c;$empty['mode']='off';
$empty['calendarRules']['groups'][0]['staff']=[];
validate($empty);
$removed=$empty;
$removed['calendarRules']['groups']=$removed['calendarRules']['rules']=[];
denied(fn()=>guardCalendarGroups($c,$removed));
guardCalendarGroups($c,$empty);
guardCalendarGroups($empty,$removed);
$removed['calendarRules']['rules']=[$rule];
denied(fn()=>guardCalendarGroups($empty,$removed));
if(in_array('--preview',$argv,true)){
    $body=json_decode(stream_get_contents(STDIN),true);
    validate($body['settings']);
    echo json_encode(calendarPreview($body['settings'],$body['day'],$body['employee']));exit;
}
$direct=$c;
$cal=&$direct['calendarRules'];
$cal['rules']=[];
$cal['types']=[['id'=>'school','name'=>'School']];
foreach($cal['templates'] as &$t)$t+=['type'=>'school','from'=>'2027-01-01','to'=>'2027-01-31'];
unset($t);
$cal['groups'][0]['staff'][]='02';
$cal['groups'][0]['template']='t';
$cal['templates'][1]['to']='2027-01-10';
$cal['individuals']=[['eid'=>'01','template'=>'s']];
$cal['holidays']=[['name'=>'Holiday','from'=>'2027-01-06','to'=>'2027-01-06']];
$meeting=['name'=>'Meeting','group'=>'g','from'=>'2027-01-30','to'=>'2027-01-30','start'=>'08:00','finish'=>'12:00'];
$cal['duties']=[$meeting,['eid'=>'02','group'=>'','start'=>'09:00']+$meeting];
validate($direct);
check(count(schedule($direct,'01','2027-01-04'))===2,'individual override');
check(count(schedule($direct,'02','2027-01-04'))===1,'peer inherits group');
check(count(schedule($direct,'01','2027-01-11'))===1,'group resumes');
check(!schedule($direct,'01','2027-01-06')&&!schedule($direct,'02','2027-01-06'),'employee holiday');
check(!schedule($direct,'01','2027-01-23'),'ordinary Saturday off');
check(calendarDate($direct,'01','2027-01-30')['shifts']===[['08:00','12:00','school']],'Saturday group duty');
check(calendarDate($direct,'02','2027-01-30')['shifts'][0][0]==='09:00','individual duty');
$cal['duties'][]=['from'=>'2027-01-06','to'=>'2027-01-07']+$meeting;
check(calendarDate($direct,'01','2027-01-06')['name']==='Meeting','official holiday duty');
check(calendarDate($direct,'01','2027-01-07')['name']==='Short','ordinary work preserved');
$cal['duties'][]=$meeting;
denied(fn()=>validate($direct));
unset($cal);
$month=calendarPreview($c,'2027-01-01','01');
foreach([1=>'inactive',2=>'rest',3=>'holiday',4=>'work',31=>'inactive'] as $n=>$type)
    check($month['detail'][sprintf('2027-01-%02d',$n)]['type']===$type,$type);
check(count($month['rows'][1]['gaps'])===31,'unassigned');
check(count(schedule($c,'01','2027-01-04'))===2,'split');
check(count(schedule($c,'01','2027-01-06'))===1,'resume normal');
$night=$c;
$night['calendarRules']['templates'][0]['week'][3]=[['18:00','06:00','school']];
validate($night);
$shift=schedule($night,'01','2027-01-06')[0];
check($shift['finish']-$shift['start']===43200,'overnight');
$night['calendarRules']['templates'][0]['week'][4]=[['05:30','10:00','school']];
denied(fn()=>validate($night));
$rehired=$c;
$rehired['calendarRules']['service'][]=['eid'=>'01','from'=>'2027-02-02','to'=>''];
validate($rehired);
check(calendarDate($rehired,'01','2027-02-01')['type']==='inactive','between appointments');
check(calendarDate($rehired,'01','2027-02-02')['type']==='gap','rehire needs schedule');
$bad=$c;$bad['calendarRules']['rules'][]=$rule;
denied(fn()=>validate($bad));
$bad=$c;$bad['calendarRules']['service'][]=$bad['calendarRules']['service'][0];
denied(fn()=>validate($bad));
$d='2027-01-06';
check(day($c,'01',$d,at($d,'16:00'))['status']==='incomplete');
$fixtures['event']=[['key'=>'0-in','effective'=>at($d,'07:20')],['key'=>'0-out','effective'=>at($d,'13:00')]];
$r=day($c,'01',$d,at($d,'16:00'));
check($r['status']==='present'&&in_array('late',$r['flags'])&&in_array('early',$r['flags']));
$fixtures=['request'=>[['id'=>10,'kind'=>'request','day'=>$d,'type'=>'leave','classification'=>'duty']],
    'decision'=>[['kind'=>'decision','ref'=>10,'status'=>'approved']]];
check(day($c,'01',$d,at($d,'12:00'))['status']==='duty','official duty');
$fixtures=[];
$p=['stage'=>'prepare'];
$gaps=closePeriod($c,'02',$d,$p+['preview'=>true])['gaps'];
check(count($gaps)===31);
denied(fn()=>closePeriod($c,'02',$d,$p));
check(count(closePeriod($c,'02',$d,$p+['reviewedDates'=>implode(',',$gaps)])['snapshot'])===31);
$old=$c;unset($old['calendarRules']);
$old['plans']=[['from'=>$d,'to'=>$d,'days'=>[3],'staff'=>['01'],'shifts'=>$week[0]]];
validate($old);
check(schedule($old,'01',$d)===schedule($c,'01',$d),'legacy');
echo "PASS calendar, coverage, classification, month preparation and legacy schedules\n";

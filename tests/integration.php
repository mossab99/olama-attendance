<?php
namespace Olama\Attendance;
if(PHP_SAPI!=='cli'||!defined('OA_ISOLATED_TEST')||DB_NAME!=='oatest')exit;
class FixtureDirectory {
    static function available(){return true;}
    static function active_users(){return [2=>(object)['ID'=>2,'employee_id'=>'001','display_name'=>'موظف تجريبي'],3=>(object)['ID'=>3,'employee_id'=>'002','display_name'=>'بديل تجريبي']];}
    static function get($id){return self::active_users()[$id]??null;}
}
class_alias(FixtureDirectory::class,'Olama_Employees_Employee_Directory');
function get_current_user_id(){return $GLOBALS['actor'];}
function user_can($uid,$cap){return in_array($cap,$GLOBALS['oa_test_caps'][$uid]??[],true);}
function current_user_can($cap){return in_array(get_current_user_id(),[1,4],true);}
function olama_users_can($cap){return $cap==='olama_attendance_self';}
function expect($cond,$test){if(!$cond)throw new \Exception($test);echo "PASS $test\n";}
function blocked($fn,$test){
    try{$fn();}catch(Fault $e){expect(true,$test);return;}
    expect(false,$test);
}
global $wpdb,$actor;
$wpdb->query('START TRANSACTION');
try{
    $actor=1;$d=today();$e='001';
    $site=['lat'=>0,'lng'=>0,'accuracy'=>35,'radius'=>100];
    foreach([[24,8,'inside'],[90,10,'inside'],[96,12,'boundary'],[168,11,'outside'],[24,68,'inaccurate']] as [$dist,$acc,$out]){
        $reading=['lat'=>rad2deg($dist/6371000),'lng'=>0,'accuracy'=>$acc,'timestamp'=>time()*1000];
        expect(geo($site,$reading,time())===$out,$out);
    }
    $start=wp_date('H:i',time(),new \DateTimeZone('Asia/Amman'));
    $end=wp_date('H:i',time()+25200,new \DateTimeZone('Asia/Amman'));
    $c=['mode'=>'pilot','pilot'=>[$e],'scope'=>[],'balances'=>[$e=>['annual'=>14]],'late'=>10,'early'=>5,'window'=>90,'validity'=>365,'sites'=>['test'=>$site],
    'plans'=>[['from'=>'2020-01-01','to'=>'2099-12-31','days'=>range(0,6),'staff'=>[$e],'shifts'=>[[$start,$end,'test']]]]];
    $GLOBALS['oa_test_caps']=[2=>['olama_attendance_view'],3=>['manage_options']];
    $digestConfig=array_replace($c,['digest'=>['001','002'],'scope'=>[2=>['002']]]);
    validateRecipients($digestConfig);
    expect(digestAllowed($digestConfig,roster()['001'])&&digestAllowed($digestConfig,roster()['002']),'scoped reviewer and admin eligible');
    blocked(fn()=>validateRecipients(array_replace($digestConfig,['scope'=>[]])),'reviewer without scope denied');
    $GLOBALS['oa_test_caps']=[];
    try{
        validateRecipients($digestConfig);
        expect(false,'revoked recipients denied');
    }catch(Fault $error){
        expect(str_contains($error->getMessage(),'موظف تجريبي')&&str_contains($error->getMessage(),'بديل تجريبي'),'all denied recipients named');
    }
    expect(!digestAllowed($digestConfig,roster()['001']),'revocation checked at delivery');
    $draft=$c;
    $draft['sites']['school']=$site;
    $draft['plans'][0]['from']='';
    $save=dispatch('draft',['settings'=>$draft,'version'=>0]);
    $saved=dispatch('settings',[]);
    expect($saved['draft']['plans'][0]['from']===''&&config()['mode']==='off','incomplete draft isolated from live config');
    expect($saved['draft']['sites']['school']['lng']===CAMPUS['lng'],'campus override');
    blocked(fn()=>dispatch('draft',['settings'=>$draft,'version'=>0]),'stale draft rejected');
    dispatch('publish',['settings'=>$c,'version'=>0,'revision'=>$save['revision'],'reason'=>'fixture']);
    expect(dispatch('settings',[])['draft']===null,'published revision clears draft');
    expect(day($c,$e,'2098-06-01')['deficit']===0,'future shift excludes deficit');

    $school=$c;
    $school['plans'][0]['shifts']=[['08:30','14:00','test']];
    $schoolDay='2026-12-29';
    $atSchool=fn($clock)=>day($school,$e,$schoolDay,at($schoolDay,$clock));
    $before=$atSchool('06:59');
    expect(!$before['actions']&&$before['nextAction']['key']==='0-in'&&$before['nextAction']['opens']===at($schoolDay,'07:00'),'next check-in before the window');
    expect($atSchool('07:00')['actions'][0]['key']==='0-in'&&$atSchool('08:30')['actions'][0]['gps'],'check-in opens on time and requires location');
    $midday=$atSchool('11:00');
    expect($midday['actions'][0]['key']==='0-in'&&$midday['actions'][0]['gps']&&!$midday['missedAction'],'late check-in available during school hours');
    expect(array_column($atSchool('13:55')['actions'],'key')===['0-out','0-in'],'checkout and late arrival both available near finish');
    expect(array_column($atSchool('14:00')['actions'],'key')===['0-out'],'no arrival after school ends');
    $after=$atSchool('16:49');
    expect(!$after['actions']&&!$after['nextAction']&&$after['missedAction']==='0-in','late afternoon offers a correction for missing arrival');
    $wpdb->query('SAVEPOINT school_clock');
    put('event',$e,$schoolDay,['key'=>'0-in','effective'=>at($schoolDay,'11:00')]);
    $early=$atSchool('11:01');
    expect($early['late']===9000&&$early['beyond']===8400,'late check-in retains actual delay and grace');
    expect($early['actions'][0]['key']==='0-out'&&$early['actions'][0]['earlyUntil']===at($schoolDay,'13:55'),'early checkout available after check-in');
    expect($atSchool('15:30')['actions'][0]['key']==='0-out','checkout includes closing boundary');
    expect($atSchool('16:49')['missedAction']==='0-out','missed checkout correction selects departure');
    put('event',$e,$schoolDay,['key'=>'0-out','effective'=>at($schoolDay,'14:00')]);
    $done=$atSchool('16:49');
    expect(!$done['missing']&&!$done['actions']&&!$done['nextAction']&&!$done['missedAction'],'completed shift has no further action');
    $wpdb->query('ROLLBACK TO SAVEPOINT school_clock');
    put('event',$e,$schoolDay,['key'=>'0-in','effective'=>at($schoolDay,'08:30')]);
    $permission=put('request',$e,$schoolDay,['type'=>'permission','slot'=>0,'start'=>at($schoolDay,'11:00'),'finish'=>at($schoolDay,'11:30')]);
    put('decision',$e,$schoolDay,['ref'=>$permission,'status'=>'approved']);
    expect($atSchool('11:00')['actions'][0]['key']==='0-exit','permission takes priority over early checkout');
    put('event',$e,$schoolDay,['key'=>'0-exit','effective'=>at($schoolDay,'11:00')]);
    expect(array_column($atSchool('11:30')['actions'],'key')===['0-return'],'checkout blocked while away');
    $wpdb->query('ROLLBACK TO SAVEPOINT school_clock');

    $actor=2;
    $_COOKIE['__Host-oa']=bin2hex(random_bytes(32));
    $ref=put('browser',$e,$d,['uid'=>2,'status'=>'pending','code'=>'123456','expires'=>time()+3600,'digest'=>hash('sha256',$_COOKIE['__Host-oa'])]);
    $approve=['employee'=>$e,'ref'=>$ref,'code'=>'123456','status'=>'approved','reason'=>'test'];
    blocked(fn()=>dispatch('browser',$approve),'self approval denied');
    expect((int)dispatch('state',[])['browserRef']===(int)$ref,'pending request reference on phone');
    $actor=1;
    blocked(fn()=>dispatch('browser',['code'=>'123457']+$approve),'wrong browser code denied');
    blocked(fn()=>dispatch('browser',['code'=>'123456x']+$approve),'malformed browser code denied');
    dispatch('browser',['code'=>"\u{200F}١٢٣ ٤٥٦"]+$approve);
    $actor=2;
    $state=dispatch('state',[]);
    expect($state['device']==='approved'&&$state['browserRef']===null&&$state['code']===null,'browser approval with Arabic digits');
    file_put_contents(sys_get_temp_dir().'/oakit28/state.json',wp_json_encode($state));
    $phoneNow=fn()=>(int)round(microtime(true)*1000)-90000;
    $p=['day'=>$d,'key'=>'0-in','clockSentMs'=>$phoneNow()];
    $a=dispatch('begin',$p);
    $received=$phoneNow();
    expect($a['clockTolerance']===120,'default clock tolerance');
    expect(dispatch('begin',$p)['token']===$a['token'],'double begin reuses token');
    $lite=dispatch('state',['lite'=>1]);
    expect($lite['day']['actions']===$state['day']['actions']&&!isset($lite['balance'])&&isset($lite['day']['slots'][0]['times']['start']),'basic mode shares punch actions and server times');
    $reading['accuracy']=5;
    $reading['timestamp']=$phoneNow();
    $verify=['token'=>$a['token'],'reading'=>$reading,'clockReceivedMs'=>$received,'clockSentMs'=>$phoneNow()];
    expect(dispatch('verify',$verify)['outcome']==='inside','punch');
    dispatch('verify',$verify);
    expect(count(rows('event',$e,$d,$d))===1,'idempotent retry');
    expect(last(rows('event',$e,$d,$d))['effective']===(int)last(rows('attempt',$e,$d,$d))['stamp'],'server attendance time independent of phone clock');
    $other='2024-04-08';
    $req=dispatch('request',['day'=>$other,'type'=>'leave','category'=>'annual','reason'=>'fixture']);
    expect(balance($c,$e,'2024')['annual']['available']===13,'leave reservation');
    $actor=1;
    $approve['ref']=$req[0];
    dispatch('decide',$approve);
    blocked(fn()=>dispatch('decide',$approve),'duplicate decision');
    expect(balance($c,$e,'2024')['annual']['approved']===1,'leave usage');
    $actor=2;
    $range=$c;
    $range['plans'][0]['days']=[0,1,2,3,4];
    $ids=leaveRange($range,$e,'2024-05-02',['type'=>'leave','until'=>'2024-05-05','reason'=>'fixture','category'=>'annual']);
    expect(count($ids)===2,'weekend skipped');
    $actor=1;
    $row=day($c,$e,$d);
    expect($row['deficit']===0&&$row['running']>=0&&$row['worked']===0,'running and settled time separated');
    $report=dispatch('monitor',['day'=>$d]);
    expect($report['due']===1&&$report['arrived']===1,'monitor');
    $c['plans'][0]['shifts']=[['07:30','14:30','test']];
    $date='2024-04-10';
    foreach(['in'=>'07:46','out'=>'14:30'] as $k=>$v)put('event',$e,$date,['key'=>'0-'.$k,'effective'=>at($date,$v)]);
    $row=day($c,$e,$date);
    expect($row['late']===960&&$row['beyond']===360,'grace');
    $date='2024-04-11';
    foreach(['in'=>'07:25','out'=>'14:30','exit'=>'10:00','return'=>'11:15'] as $k=>$v)put('event',$e,$date,['key'=>'0-'.$k,'effective'=>at($date,$v)]);
    $ref=put('request',$e,$date,['type'=>'permission','slot'=>0,'start'=>at($date,'10:00'),'finish'=>at($date,'11:00')]);
    put('decision',$e,$date,['ref'=>$ref,'status'=>'approved']);
    $row=day($c,$e,$date);
    expect($row['worked']===350*60&&$row['credit']===60*60,'permission interval');
    $c['plans'][0]['shifts']=[['22:00','06:00','test']];
    expect(day($c,$e,'2024-05-31')['required']===28800,'overnight');
    $c['plans'][0]['shifts']=[['06:00','08:00','test'],['13:00','16:00','test']];
    expect(day($c,$e,'2024-06-02')['required']===18000,'split shift');
    expect(digestItems($c,'2024-06-02',[$e])===['missing'=>[$e]],'morning report excludes future split start');
    expect(digestItems($c,'2024-06-02',[])===[],'empty report scope');
    require __DIR__.'/workflows.php';
    $v=config();
    $next=$v;
    $next['late']=30;
    put('config','','2098-01-01',['settings'=>$next]);
    expect(workPolicy(config(),'2097-12-31')['late']===10,'historical grace preserved');
    expect(workPolicy(config(),'2098-01-01')['late']===30,'new grace effective on publication day');
    expect(dispatch('export',['day'=>$d,'visible'=>[]])['staff']===[],'export respects empty filter');
    put('period',$e,'2024-04-01',['stage'=>'close']);
    blocked(fn()=>editable($e,$date),'period lock');
}finally{$wpdb->query('ROLLBACK');}

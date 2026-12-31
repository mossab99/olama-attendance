<?php
namespace Olama\Attendance;
if(PHP_SAPI!=='cli')exit;
define('OA_REVIEW_TEST',true);
require __DIR__.'/leave-policy.php';
$now='2027-04-10';$uid=1;$date='2027-03-08';
$base=['mode'=>'active','reviewStart'=>'2027-03-01']+$c;
$fail=0;
function scenario($name,$fn){
    global $store,$uid,$testStaff,$base,$date,$fail;
    unset($GLOBALS['testStaff']);$store=[];$uid=1;
    try{$fn($base,$date);echo "PASS $name\n";}
    catch(\Throwable $ex){echo "FAIL $name ".$ex->getMessage()."\n";$fail++;}
}
function notice($c,$d,$action,$groups=[],$extra=[]){
    return decideNotice($c,$d,$extra+['outcome'=>$action,'groups'=>$groups,'reason'=>'review']);
}
function staffFixture($c,$n){
    global $testStaff;
    $testStaff=[];
    foreach(range(1,$n) as $i)$testStaff["x$i"]=['eid'=>"x$i",'name'=>"fixture$i",'uid'=>100+$i];
    $ids=array_keys($testStaff);
    $c['calendarRules']['groups']=[
        ['id'=>'gt','name'=>'Teachers','staff'=>array_slice($ids,0,42),'template'=>'t'],
        ['id'=>'ga','name'=>'Office','staff'=>array_slice($ids,42),'template'=>'t']];
    return $c;
}
scenario('selective credit and cancellation',function($c,$d){
    notice($c,$d,'outage');
    put('event','teacher',$d,['key'=>'0-in','effective'=>at($d,'07:35')]);
    $p=['employees'=>['teacher'],'reason'=>'review','credit'=>true];
    decideCredit($c,$d,$p);
    $r=day($c,'teacher',$d);
    same([$r['status'],$r['missing'],$r['deficit'],$r['events']['0-in'],$r['worked']],['credited',0,0,at($d,'07:35'),0],'real event retained');
    expect(day($c,'driver',$d)['missing']>0,'no automatic credit');
    decideCredit($c,$d,['credit'=>false]+$p);
    expect(day($c,'teacher',$d)['missing']>0,'revoked');
    decideCredit($c,$d,$p);
    notice($c,$d,'normal');notice($c,$d,'outage');
    expect(day($c,'teacher',$d)['missing']>0,'new outage never revives a credit');
});
scenario('before official start',function($c,$d){
    $c['reviewStart']='2027-03-15';
    $r=day($c,'teacher',$d);
    same([$r['status'],$r['missing'],$r['deficit'],$r['required']],['excluded',0,0,0],'no blocker before start');
    expect(!recordingOn($c,'teacher',$d),'no absence');
});
foreach([1,0.5] as $units)scenario("closure $units",function($c,$d)use($units){
    $id=put('request','admin',$d,['type'=>'leave','category'=>'سنوية','classification'=>'paid','units'=>$units,'part'=>$units===1?'full':'first']);
    put('decision','admin',$d,['ref'=>$id,'status'=>'approved']);
    notice($c,$d,'closed');
    same(balance($c,'admin',$d)['سنوية']['available'],14,'closed restores leave');
    expect(empty(payEffects($c,'admin',$d,$d)[$d]['paid']),'no paid leave');
    expect(!array_filter(ledger($c,'admin',$d)['entries'],fn($x)=>$x['operation']==='consumed'),'ledger reconciled');
    notice($c,$d,'normal');
    same(balance($c,'admin',$d)['سنوية']['available'],14-$units,'charge restored');
});
scenario('own staff record requires a second reviewer',function($c,$d){
    global $uid;$uid=11;
    $r=notice($c,$d,'outage');
    expect(is_array($r)&&count($r['skipped'])>=2,'named skips');
    $uid=2;
    notice($c,$d,'outage',[],['target'=>'admin']);
    same(dayNotice('admin',$d),'outage','second reviewer');
});
scenario('named atomic lock',function($c,$d){
    put('period','teacher','2027-03-01',['stage'=>'prepare']);
    refused(fn()=>notice($c,$d,'closed'),'teacher','locked employee named');
    expect(!rows('day_notice'),'atomic');
});
scenario('group alert and evidence split',function($c,$d){
    $c=staffFixture($c,68);
    for($i=43;$i<=68;$i++)put('event',"x$i",$d,['key'=>'0-in','effective'=>at($d,'07:30')]);
    for($i=1;$i<=22;$i++){
        $id=put('attempt',"x$i",$d,['key'=>'0-in']);
        put('result',"x$i",$d,['ref'=>$id,'outcome'=>'timeout']);
    }
    $alerts=dayExceptions($c,$d,true)['alerts'];
    $a=array_values(array_filter($alerts,fn($x)=>$x['day']===$d));
    expect(count($a)===1&&$a[0]['group']==='gt','only teacher alert');
    same([count($a[0]['failed']),count($a[0]['none']),$a[0]['suggestOutage']],[22,20,true],'failed majority');
});
scenario('whole school never duplicates alerts',function($c,$d){
    $c=staffFixture($c,70);
    $alerts=dayExceptions($c,$d,true)['alerts'];
    $a=array_values(array_filter($alerts,fn($x)=>$x['day']===$d));
    expect(count($a)===1&&count($a[0]['none']??[])===70&&!$a[0]['suggestOutage'],'whole school only');
});
scenario('70 eligible preparations',function($c,$d){
    global $testStaff;$c=staffFixture($c,70);
    $c['calendarRules']['templates'][0]['from']=$d;
    $c['calendarRules']['templates'][0]['to']=$d;
    notice($c,$d,'outage');
    decideCredit($c,$d,['employees'=>array_keys($testStaff),'credit'=>true,'reason'=>'review']);
    foreach($testStaff as $e=>$u){
        $p=['stage'=>'prepare','reason'=>'test'];
        $gaps=closePeriod($c,$e,$d,['preview'=>true]+$p)['gaps'];
        closePeriod($c,$e,$d,['reviewedDates'=>implode(',',$gaps)]+$p);
        if(day($c,$e,$d)['status']!=='credited')throw new \Exception('missing credit');
    }
});
scenario('before start preserves evidence and never charges leave',function($c,$d){
    $c['reviewStart']='2027-03-15';
    put('event','teacher',$d,['key'=>'0-in','effective'=>at($d,'07:30')]);
    $id=put('request','admin',$d,['type'=>'leave','category'=>'سنوية','classification'=>'unpaid','units'=>1]);
    put('decision','admin',$d,['ref'=>$id,'status'=>'approved']);
    expect(day($c,'admin',$d)['leave']&&day($c,'teacher',$d)['events'],'approved leave and punches retained');
    expect(empty(payEffects($c,'admin',$d,$d)[$d]),'no pre-start charge');
    expect(monthSummary($c,$d)['admin']['excluded']===14,'statement counts 14 excluded days');
});
scenario('excluded days with no shift do not require gap review',function($c,$d){
    $c['reviewStart']='2027-04-01';
    $c['calendarRules']['groups'][1]['template']='';
    same(closePeriod($c,'teacher',$d,['stage'=>'prepare','reason'=>'test','preview'=>true])['gaps'],[],'no excluded gaps');
});
scenario('overlap and minority failures',function($c,$d){
    $c=staffFixture($c,68);
    $c['calendarRules']['groups'][1]['staff'][]='x1';
    for($i=43;$i<=68;$i++)put('event',"x$i",$d,['key'=>'0-in','effective'=>1]);
    put('attempt','x1',$d,['key'=>'0-in']);
    $r=dayExceptions($c,$d,true);
    $a=array_values(array_filter($r['alerts'],fn($x)=>$x['day']===$d));
    expect(count($a)===1&&!$a[0]['suggestOutage'],'minority does not suggest technical outage');
    same(count(array_filter($r['open'],fn($x)=>$x['day']===$d&&$x['eid']==='x1')),1,'overlap appears once');
});
scenario('outage credit never changes locked snapshots',function($c,$d){
    foreach(['prepare','approve','close'] as $stage){
        $frozen=day($c,'teacher',$d);
        put('period','teacher',substr($d,0,7).'-01',['stage'=>$stage,'snapshot'=>[$d=>$frozen]]);
        same(day(['reviewStart'=>'2027-04-01']+$c,'teacher',$d),$frozen,'snapshot '.$stage);
        refused(fn()=>decideCredit($c,$d,['employees'=>['teacher'],'credit'=>true,'reason'=>'test']),'الفترة','locked credit');
    }
});
scenario('approved corrections and punches excluded from closure',function($c,$d){
    put('event','teacher',$d,['key'=>'0-in','effective'=>1]);
    $id=put('request','driver',$d,['type'=>'correction','key'=>'0-in','effective'=>1]);
    put('decision','driver',$d,['ref'=>$id,'status'=>'approved']);
    $r=notice($c,$d,'closed');
    same($r['affected'],1,'one eligible closure');
    same(array_column($r['skipped'],'eid'),['teacher','driver','new'],'explicit skips');
});
scenario('empty and self credit refused',function($c,$d){
    global $uid;
    notice($c,$d,'outage');
    $uid=12;
    refused(fn()=>decideCredit($c,$d,['employees'=>[],'credit'=>true]),'اختر','selection required');
    refused(fn()=>decideCredit($c,$d,['employees'=>['teacher'],'credit'=>true]),'denied','self credit denied');
});
scenario('locked excluded leave remains free after policy changes',function($c,$d){
    $id=put('request','admin',$d,['type'=>'leave','category'=>'سنوية','classification'=>'paid','units'=>1]);
    put('decision','admin',$d,['ref'=>$id,'status'=>'approved']);
    $r=day(['reviewStart'=>'2027-03-15']+$c,'admin',$d);
    put('period','admin','2027-03-01',['stage'=>'approve','snapshot'=>[$d=>$r]]);
    same(balance($c,'admin',$d)['سنوية']['available'],14,'frozen exclusion in ledger');
});
scenario('network attempts and neutral page opens',function($c,$d){
    $c=staffFixture($c,70);
    put('diagnostic','x1',$d,['reason'=>'network','key'=>'0-in']);
    put('diagnostic','x2',$d,['reason'=>'opened']);
    $alerts=dayExceptions($c,$d,true)['alerts'];
    $a=array_values(array_filter($alerts,fn($x)=>$x['day']===$d))[0];
    same(array_column($a['failed'],'eid'),['x1'],'only actual attempts count');
});
scenario('excluded historical conflicts never block a month',function($c,$d){
    $c['reviewStart']='2027-04-01';
    put('event','teacher','2027-03-06',['key'=>'0-in','effective'=>1]);
    closePeriod($c,'teacher',$d,['stage'=>'prepare','reason'=>'fixture']);
});
scenario('prepared totals read frozen effects',function($c,$d){
    put('period','teacher','2027-03-01',['stage'=>'prepare','snapshot'=>[$d=>['pay'=>['paid'=>1]]]]);
    $result=leaveReport($c,$d,[]);
    same(array_column($result['rows'],null,'eid')['teacher']['paid'],1,'prepared totals');
});
exit((int)($fail>0));

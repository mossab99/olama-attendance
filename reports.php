<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;
function monthDays($d){
    $out=[];
    for($i=1;$i<=date('t',strtotime($d));$i++)$out[]=substr($d,0,8).sprintf('%02d',$i);
    return $out;
}
function closePeriod($c,$e,$d,$p){
    $stage=$p['stage'];$reason=note($p);
    $old=period($e,$d);
    $transitions=['prepare'=>['open','reopen'],'approve'=>['prepare'],'close'=>['approve'],'reopen'=>['prepare','approve','close']];
    allow(isset($transitions[$stage])&&can($stage)&&person($e)['uid']!==get_current_user_id());
    check(in_array($old['stage']??'open',$transitions[$stage],true),'خطوة غير متاحة',409);
    $snapshot=$old['snapshot']??[];
    if($stage==='prepare'){
        $snapshot=[];$gaps=[];
        foreach(monthDays($d) as $date){
            $row=day($c,$e,$date);
            $policy=workPolicy($c,$date);
            $cal=$policy['calendarRules']??[];
            if(empty($row['excluded'])&&(!empty($cal['rules'])||!empty($cal['individuals'])||array_filter(array_column($cal['groups']??[],'template')))&&($row['calendar']['type']??'')==='gap')$gaps[]=$date;
            check($date<today()&&(!empty($row['excluded'])||(!$row['conflict']&&!$row['pending']&&!$row['missing']&&empty($row['proposed']))),'الفترة لم تنته أو توجد حالات معلقة أو تحتاج إلى قرار بتاريخ '.$date,409);
            $snapshot[$date]=$row;
        }
        if(!empty($p['preview']))return compact('gaps');
        if($gaps)check(($p['reviewedDates']??'')===implode(',',$gaps),'راجع التواريخ بلا جدول قبل التجهيز',409);
    }
    if($stage==='approve')independent($e,$old);
    return put('period',$e,substr($d,0,7).'-01',compact('stage','reason','snapshot')+['previous'=>$old['id']??0]);
}
// Presentation hints only. decision() still validates the current record and permissions.
function queueActions($person,$r){
    $uid=get_current_user_id();
    if($r['actor']==$uid||$person['uid']==$uid)return [];
    $leave=$r['type']==='leave';
    $decide=!$leave||!empty($r['mayDecide']);
    if($r['status']==='approved')return $decide?['cancelled']:[];
    if($r['status']!=='pending')return [];
    $actions=[];
    if($leave&&!empty($r['recommend'])&&empty($r['recommendation'])){
        if(can('review'))$actions[]='recommended';
    }elseif($decide&&(!$leave||($r['recommendation']['actor']??null)!=$uid))$actions[]='approved';
    if($decide)$actions[]='rejected';
    return $actions;
}
function monitor($c,$d,$p,$export){
    primeReport($d);
    $policy=workPolicy($c,$d);
    $groupCounts=[];
    $view=can('view');$final=can('final_reports');
    allow($view||$final||can('manage_browsers')||can('transport')||can('review')||can('leave')||can('overtime'));
    if($export)allow(can('export')&&($view||$final));
    $digest=['missing'=>[],'leave'=>[],'late'=>[],'boarding'=>[]];
    $staff=[];$queue=[];$devices=[];$due=$arrived=$later=0;$audit=[];$issues=[];$punchStats=[];$now=time();
    $cutoff=isset($p['cutoff'])?min(time(),at($d,$p['cutoff'])):time();
    foreach(reportStaff(substr($d,0,7).'-01',date('Y-m-t',strtotime($d))) as $person){
        $e=(string)$person['eid'];
        if(!scope($c,$e)||(!empty($p['employee'])&&$p['employee']!==$e))continue;
        if($export&&isset($p['visible'])&&!in_array($e,$p['visible'],true))continue;
        $period=period($e,$d);$stage=$period['stage']??'open';
        if(!$export&&can('manage_browsers'))foreach(browsers($e) as $b)
            $devices[]=$person+array_intersect_key($b,array_flip(['ref','stamp','expires','status']));
        if(!$export&&(can('leave')||can('review')||can('overtime')))foreach(requests($e) as $r)
            if(($r['day']===$d||$r['status']==='pending'||(!empty($p['employee'])&&substr($r['day'],0,7)===substr($d,0,7)))&&reviewable($c,$e,$r)){
                if($r['type']==='leave')$r['mayDecide']=can('leave')||delegated($c,$e,$r);
                if($r['type']==='leave'&&!can('leave'))unset($r['evidence'],$r['reason'],$r['history'],$r['decision'],$r['recommendation']['reason']);
                if($r['type']==='correction')$r['proof']=attemptEvidence($e,$r['day'],$r);
                $r['bulk']=$r['status']==='pending'&&bulkEligible($c,$e,$r);
                $queue[]=$person+['actions'=>queueActions($person,$r)]+$r;
            }
        if(!$export&&can('audit')){
            $events=rows(null,$e,$d,$d);
            countPunches($punchStats,$events,$now);
            if($historyLog=reviewHistory($e,$d,$events))
                $issues[]=['name'=>$person['name'],'eid'=>$e]+$historyLog;
            foreach($events as $r)
                $audit[]=$person+['text'=>auditText($r)]+array_intersect_key($r,array_flip(['kind','actor','stamp','id','status','outcome','ref','interface','release']));
        }
        if(!$view){
            if($final&&in_array($stage,['approve','close'])){
                $totals=[];
                foreach(['worked','required','credit','deficit','approved'] as $k)$totals[$k]=array_sum(array_column($period['snapshot'],$k));
                $staff[]=$person+compact('stage','totals')+['version'=>$period['id']];
            }elseif(!$export&&can('transport'))$staff[]=$person;
            continue;
        }
        $row=day($c,$e,$d);
        if($row['leave'])$digest['leave'][]=$person['name'];
        $first=true;
        if(empty($row['credited'])&&!$row['leave']&&empty($person['former']))foreach($row['slots'] as $s){
            if(!empty($row['excluded'])&&empty($s['in']))continue;
            if(isset($row['calendar']['saturday'])&&(empty($s['in'])||$s['in']>$cutoff))continue;
            if(($s['authorizedStart']??$s['start'])>$cutoff)continue;
            $ok=!empty($s['in'])&&$s['in']<=$cutoff;
            if($first&&!$ok)$digest['missing'][]=$person['name'];
            if(!$ok&&isset($s['morning']))$digest['boarding'][]=$person['name'];
            if(empty($row['excluded'])&&$ok&&$s['in']>($s['authorizedStart']??$s['start'])+$policy['late']*60)$digest['late'][]=$person['name'];
            if($first){$due++;$arrived+=(int)$ok;$first=false;}
            elseif(!$ok)$later++;
        }
        $history=[];
        if(!empty($p['employee']))foreach(monthDays($d) as $date)$history[]=day($c,$e,$date);
        $groups=groupNames($policy,$e);
        if(!$export&&!$row['leave']&&!$row['pending']&&empty($row['absence'])&&!$first&&recordingOn($c,$e,$d)){
            alertMember($groupCounts,$policy,$person,empty($row['events']),empty($row['events'])&&(bool)failedAttempts($e,$d));
        }
        $canDecide=can('leave')&&$person['uid']!=get_current_user_id()&&in_array($stage,['open','reopen'],true);
        $attempts=$canDecide&&($row['calendar']['notice']??'')==='outage'?failedAttempts($e,$d):[];
        $failure=can('audit')?attemptEvidence($e,$d):null;
        $staff[]=$person+compact('stage','row','history','groups','failure','canDecide','attempts')+['version'=>$period['id']??$policy['_version']??0];
    }
    if($export)put('export','',$d,['count'=>count($staff),'cutoff'=>$cutoff,'filter'=>sanitize_key($p['filter']??'all')]);
    if($export)return ['staff'=>array_map(function($u){
        $r=$u['row']??$u['totals'];
        return array_intersect_key($u,array_flip(['eid','name','version']))+['totals'=>array_intersect_key($r,array_flip(['worked','deficit','approved']))];
    },$staff),'cutoff'=>$cutoff];
    usort($issues,fn($a,$b)=>$b['open']<=>$a['open']);
    $board=dispatchBoard($c,$d);
    $accounts=[];
    if(can('leave'))foreach(roster() as $person){
        if(scope($c,$person['eid'])&&(!$p||empty($p['employee'])||$p['employee']===$person['eid']))
            $accounts[]=$person+['balance'=>balance($c,$person['eid'],$d)];
    }
    $morning=readDigest($c,$d);
    $alerts=alertRows($groupCounts,$d);
    return compact('alerts','board','accounts','morning','digest','staff','queue','devices','due','arrived','later','cutoff','audit','issues','punchStats');
}
// Use the same daily projection (including locked snapshots) as the employee file.
function monthSummary($c,$d){
    allow(can('view'));
    $all=reportStaff(substr($d,0,7).'-01',date('Y-m-t',strtotime($d)));
    $people=array_filter($all,fn($x)=>scope($c,(string)$x['eid']));
    $out=[];
    try{
        foreach(monthDays($d) as $date){
            primeDay($date);
            foreach($people as $u){
                $e=(string)$u['eid'];
                $r=day($c,$e,$date);
                $out[$e]??=['excluded'=>0,'required'=>0,'worked'=>0,'leave'=>0,'absent'=>0,'late'=>0,'away'=>0,'open'=>0,'days'=>[]];
                $out[$e]['excluded']+=(int)!empty($r['excluded']);
                $out[$e]['required']+=(int)($r['required']>0);
                $out[$e]['worked']+=(int)(bool)array_filter(array_column($r['slots'],'in'));
                $out[$e]['leave']+=!empty($r['closure'])||!empty($r['excluded'])?0:($r['leave']?1:(!empty($r['partial'])?0.5:0));
                $out[$e]['absent']+=(int)(($r['absence']??'')==='unexcused');
                $out[$e]['late']+=$r['beyond']??0;
                $out[$e]['away']+=$r['pay']['away']??0;
                $out[$e]['open']+=(int)(empty($r['excluded'])&&($r['conflict']||$r['pending']||!empty($r['proposed'])||($date<today()&&$r['missing'])));
                if(!empty($r['calendar']['eligible']))
                    saturdayCount($out[$e]['saturday'],$r['calendar']['saturday'],isset($r['events']['0-in']));
                $out[$e]['days'][]=$r['status']??'';
            }
        }
    }finally{$GLOBALS['oaRead']=[];}
    return $out;
}

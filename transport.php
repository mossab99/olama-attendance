<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;

// Persist dated occurrences, so a dispatch change never mutates the series.
function transportCatalog($c,$d){
    allow(can('transport'));
    $choices=[];$people=[];
    foreach(roster() as $person)if(scope($c,$person['eid']))$people[$person['uid']]=$person;
    foreach(calendarInfo() as $year){
        if($year['start']>$d||$year['end']<$d)continue;
        foreach(['morning','afternoon'] as $direction){
            foreach(trips($year['id'],$direction) as $t){
                $uid=$t['companion_user_id'];
                if($uid&&!isset($people[$uid]))continue;
                $choices[]=['year'=>$year['id'],'direction'=>$direction,'trip'=>$t['id'],
                    'bus'=>$t['bus_number']??$t['bus_id'],'round'=>$t['bus_trip_number'],
                    'companion'=>$people[$uid]['name']??'','end'=>$year['end']];
            }
        }
    }
    return $choices;
}
function tripDates($d,$p){
    $to=dateOK($p['until']??$d);
    check($d>=today()&&$to>=$d&&strtotime($to)-strtotime($d)<=365*86400,'اختر فترة مستقبلية لا تتجاوز سنة');
    $dates=[];
    for($date=$d;$date<=$to;$date=date('Y-m-d',strtotime("$date +1 day"))){
        if($d===$to||in_array((int)date('w',strtotime($date)),$p['weekdays']??[],true))$dates[]=$date;
    }
    check($dates,'اختر أيام التكرار');
    return $dates;
}
function assign($c,$e,$d,$p){
    allow(can('transport')&&scope($c,$e)&&roster()[$e]['uid']!==get_current_user_id());
    $reason=note($p);
    $op=$p['operation']??'create';
    check(in_array($op,['create','replace','cancel','cancelSeries'],true));
    $dates=tripDates($d,$p);
    $direction=$p['direction']??'';
    check(in_array($direction,['morning','afternoon'],true));
    $manual=($p['source']??'catalog')==='manual';
    $trip=$manual?sanitize_text_field($p['trip']??''):(int)($p['trip']??0);
    $year=$manual?0:(int)($p['year']??0);
    $cancel=in_array($op,['cancel','cancelSeries'],true);
    $key=$direction.':'.$trip;
    if($manual)check(preg_match('/^local-[A-Za-z0-9_-]{1,50}$/D',$trip),'مرجع الجولة اليدوية غير صالح');
    if($op!=='create'){
        $origin=assignments($d)[$key]??null;
        check($origin&&$origin['id']==($p['version']??0)&&$origin['year']==$year,'تغير التكليف. حدّث الصفحة',409);
        $dates=[$d];
        if($op==='cancelSeries'){
            check(!empty($origin['series']));
            $dates=[];
            foreach(rows('trip',null,$d,$origin['until']) as $a){
                if(($a['series']??'')===$origin['series']&&(assignments($a['day'])[$key]['id']??null)===$a['id'])$dates[]=$a['day'];
            }
        }
    }
    $window=(int)($p['window']??$c['window']);
    if(!$cancel){
        check($window>=1&&$window<=240);
        if($manual){
            $bus=sanitize_text_field($p['bus']??'');$round=(int)($p['round']??0);
            check($bus!==''&&$round>0);
            $meta=['bus'=>$bus,'round'=>$round,'bus_id'=>$bus,'driver'=>0];
        }else{
            $t=trips($year,$direction)[$trip]??null;
            check($t,'الجولة غير منشورة');
            $allowed=false;
            foreach(transportCatalog($c,$d) as $item){
                if($item['year']==$year&&$item['trip']==$trip&&$item['direction']===$direction&&$item['end']>=end($dates))$allowed=true;
            }
            allow($allowed);
            $meta=['bus'=>$t['bus_number']??$t['bus_id'],'round'=>$t['bus_trip_number'],'bus_id'=>$t['bus_id'],'driver'=>$t['driver_user_id']??0];
        }
        $clock=$p['clock']??'';
        at($d,$clock);
    }
    $series=count($dates)>1?wp_generate_uuid4():'';
    $pending=[];$skipped=[];
    foreach($dates as $date){
        $all=assignments($date);
        $old=$all[$key]??null;
        $prior=$old['employee']??'';
        if($op==='replace')check($prior!==$e,'اختر موظفاً آخر للتغطية');
        if($old){
            allow(scope($c,$prior)&&isset(roster()[$prior])&&roster()[$prior]['uid']!==get_current_user_id());
            check($op!=='create','الجولة مغطاة بتاريخ '.$date.'، استخدم الاستبدال',409);
            if($cancel)allow($prior===$e);
            if($manual&&!$cancel)check($old['bus']===$meta['bus']&&$old['round']===$meta['round'],'لا يمكن تغيير مرجع الحافلة أثناء الاستبدال');
        }
        $index=$direction==='morning'?'0-in':'0-out';
        foreach(array_unique(array_filter([$e,$prior],'strlen')) as $person){
            editable($person,$date);
            $day=day($c,$person,$date);
            check(!isset($day['events'][$index]),'تم تسجيل الحركة بتاريخ '.$date,409);
        }
        if(!$cancel){
            $slots=schedule(workPolicy($c,$date),$e,$date);
            if(!$slots&&$series){$skipped[]=$date;continue;}
            check(count($slots)===1,'يلزم جدول بفترة واحدة بتاريخ '.$date);
            foreach(requests($e,$date,$date) as $r)
                check($r['type']!=='leave'||!in_array($r['status'],['approved','pending']),'تعارض إجازة بتاريخ '.$date,409);
            foreach($all as $otherKey=>$a){
                if($otherKey===$key||$a['direction']!==$direction)continue;
                check($a['employee']!==$e&&($a['bus']!=$meta['bus']||$a['round']!=$meta['round']),'تغطية متداخلة بتاريخ '.$date,409);
            }
            check($direction==='morning'?at($date,$clock)<=$slots[0]['start']:at($date,$clock)>=$slots[0]['finish'],'وقت الجولة يتعارض مع الدوام بتاريخ '.$date);
        }
        $pending[$date]=compact('direction','year','trip','reason','prior','series','window')+
            ['source'=>$manual?'manual':'catalog','until'=>end($dates),'previous'=>$old['id']??0,'cancelled'=>$cancel]+
            ($cancel?[]:$meta+compact('clock'));
    }
    check($pending,'لا توجد أيام عمل مطابقة');
    foreach($pending as $date=>$data){
        if($data['prior']!==''&&$data['prior']!==$e)put('notice',$data['prior'],$date,['text'=>'تم نقل تكليف الجولة إلى موظف آخر']);
        put('trip',$e,$date,$data);
    }
    return ['count'=>count($pending),'skipped'=>$skipped];
}
function dispatchBoard($c,$d){
    $out=[];
    if(!can('transport'))return [];
    foreach(assignments($d) as $a){
        $e=$a['employee'];
        if(!scope($c,$e)||!isset(roster()[$e]))continue;
        $r=day($c,$e,$d);
        $morning=$a['direction']==='morning';
        $actual=$r['events'][$morning?'0-in':'0-out']??null;
        $due=at($d,$a['clock']);
        $status=$r['leave']||!empty($r['partial'])?'بديل مطلوب':($r['conflict']?'تعارض التكليف':($actual?'تم التسجيل':(time()>$due+60*($a['window']??$c['window'])?'تسجيل مفقود':'مجدول')));
        $driver='';
        if(!empty($a['driver']))foreach(roster() as $person){
            if($person['uid']===$a['driver']&&scope($c,$person['eid']))$driver=$person['name'];
        }
        $out[]=array_intersect_key($a,array_flip(['id','employee','bus','round','direction','clock','window','series','year','trip','source']))+
            ['driver'=>$driver,'name'=>roster()[$e]['name'],'status'=>$status,'actual'=>$actual,'segments'=>$r['segments']??null,'confirmed'=>$r['stops'][$a['direction']]??null,'variance'=>$actual?round(($actual-$due)/60):null,'replacement'=>!empty($a['prior'])];
    }
    return $out;
}

function milestone($c,$e,$d,$p){
    allow(can('transport')&&roster()[$e]['uid']!==get_current_user_id());
    editable($e,$d);
    $direction=$p['direction']??'';
    check(in_array($direction,['morning','afternoon'],true));
    $row=day($c,$e,$d);$slot=$row['slots'][0]??[];
    $ref=$slot[$direction]['version']??null;
    check($ref&&$ref==($p['version']??0)&&!$row['conflict'],'تغير التكليف',409);
    $stampAt=at($d,$p['clock']);
    check($stampAt<=time()&&!empty($slot['in'])&&$stampAt>=$slot['in']&&$stampAt<=($slot['out']??time()),'الوقت خارج فترة الحضور المسجلة');
    $old=confirmedStops($e,$d,$slot);
    if($direction==='morning')check($stampAt<=($old['afternoon']??PHP_INT_MAX));
    else check($stampAt>=($old['morning']??0));
    return put('milestone',$e,$d,compact('ref','direction','stampAt')+['reason'=>note($p)]);
}
function confirmedStops($e,$d,$slot){
    $out=[];
    foreach(rows('milestone',$e,$d,$d) as $r){
        if(($slot[$r['direction']]['version']??null)===$r['ref'])$out[$r['direction']]=$r['stampAt'];
    }
    return $out;
}
function escortSegments($slot,$stops,$away){
    $first=$slot['in']??null;$last=$slot['out']??null;
    $a=isset($slot['morning'])?($stops['morning']??null):$first;
    $b=isset($slot['afternoon'])?($stops['afternoon']??null):$last;
    if(!$first||!$last||!$a||!$b||$a<$first||$b>$last||$a>$b||$b-$a<$away)return null;
    return ['morning'=>$a-$first,'campus'=>$b-$a-$away,'afternoon'=>$last-$b];
}

function transportMonth($c,$d){
    allow(can('transport'));
    $rounds=[];
    foreach(monthDays($d) as $date){
        foreach(dispatchBoard($c,$date) as $item){
            $rounds[]=['day'=>$date]+$item;
        }
    }
    return $rounds;
}

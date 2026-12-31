<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;

// Definitions and individual overrides share stable template IDs. Existing dated
// rules remain readable even when they predate the template validity fields.
function validateCalendarAssignments($cal,$templates,$groups){
    $types=[];
    foreach($cal['types']??[] as $type){
        $id=$type['id']??'';
        $name=trim($type['name']??'');
        check($id!==''&&$name!==''&&!isset($types[$id])&&!in_array($name,$types,true),'أدخل نوع دوام غير مكرر');
        $types[$id]=$name;
    }
    foreach($templates as $t){
        if(!isset($t['type'])&&!isset($t['from'])&&!isset($t['to']))continue;
        check(isset($types[$t['type']??'']),'اختر نوع الدوام');
        check(dateOK($t['from'])<=dateOK($t['to']),'راجع صلاحية نموذج الدوام');
    }
    foreach($cal['groups']??[] as $group){
        if(!empty($group['template']))check(isset($templates[$group['template']]['from']),'حدد صلاحية نموذج المجموعة');
    }
    $seen=[];
    foreach($cal['individuals']??[] as $row){
        $e=$row['eid'];
        check(is_string($e)&&knownStaff($e)&&!isset($seen[$e]),'راجع نموذج الموظف');
        $seen[$e]=true;
        check(isset($templates[$row['template']]['from']),'حدد صلاحية نموذج الموظف');
    }
    $ranges=[];
    foreach(['holidays','duties'] as $key)foreach($cal[$key]??[] as $row){
        check(trim($row['name']??'')!==''&&dateOK($row['from'])<=dateOK($row['to']),'راجع الاسم وتواريخ العطلة أو التكليف');
        if($key==='holidays'){
            $kind=$row['kind']??'official';$audience=$row['groups']??[];
            check(in_array($kind,['official','season'],true)&&is_array($audience),'راجع نوع العطلة · '.$row['name']);
            foreach($audience as $g)check(is_string($g)&&isset($groups[$g]),'مجموعة غير موجودة · '.$row['name']);
            // An official holiday may fall inside a season. Two of the same kind may not
            // cover the same people.
            foreach($ranges as [$a,$b,$other,$list])
                check($row['to']<$a||$row['from']>$b||$kind!==$other||($audience&&$list&&!array_intersect($audience,$list)),'تداخل عطل الموظفين');
            $ranges[]=[$row['from'],$row['to'],$kind,$audience];
        }else{
            check(!empty($row['eid'])?knownStaff($row['eid'])&&empty($row['group']):isset($groups[$row['group']??'']),'حدد موظفاً أو مجموعة للتكليف');
            check(at($row['from'],$row['start'])!==at($row['from'],$row['finish']),'راجع ساعات التكليف');
        }
    }
}

function assignmentPlans($cal,$groups){
    $templates=array_column($cal['templates']??[],null,'id');
    foreach(['groups'=>10000,'individuals'=>11000] as $key=>$priority){
        foreach($cal[$key]??[] as $link){
            if(empty($link['template']))continue;
            $t=$templates[$link['template']];
            $staff=$key==='groups'?$link['staff']:[$link['eid']];
            foreach($t['week'] as $dow=>$shifts){
                yield compact('priority','staff','shifts')+['days'=>[$dow],'kind'=>'weekly',
                    'name'=>$t['name'],'from'=>$t['from'],'to'=>$t['to']];
            }
        }
    }
    foreach($cal['duties']??[] as $duty){
        $individual=!empty($duty['eid']);
        yield ['kind'=>'duty','days'=>range(0,6),'priority'=>$individual?14000:13000,
            'staff'=>$individual?[$duty['eid']]:$groups[$duty['group']],
            'shifts'=>[[$duty['start'],$duty['finish'],'school']],
            'name'=>$duty['name'],'from'=>$duty['from'],'to'=>$duty['to']];
    }
}

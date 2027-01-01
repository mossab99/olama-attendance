<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;

require_once __DIR__.'/leave-policy.php';

function leavePolicy($c,$e,$k){
    return entitlements($c,$e)[$k]??entitlements(['balances'=>[$e=>[$k=>0]]]+$c,$e)[$k];
}
function validateLeave($c){
    $current=config();
    validateLeaveSetup($c);
    $people=array_unique(array_map('strval',array_merge(array_keys(roster()),array_keys($current['balances']??[]))));
    $sameYear=leaveSetup($current)['year']===leaveSetup($c)['year'];
    foreach($people as $e){
        $next=entitlements($c,$e);
        $previous=entitlements($current,$e);
        if($sameYear&&$next==$previous)continue;
        if(annualCategory($previous)!==null&&annualCategory($next)===null){
            $year=leavePeriod($current,today());
            check(!saturdayMonths($current,$e,$year['from'],today()),'لا يمكن حذف الرصيد السنوي المرتبط بتكليف السبت خلال سنة الإجازات');
        }
        $dates=[today()=>true];
        $who=' · '.(roster()[$e]['name']??$e);
        foreach(requests($e) as $req){
            if($req['type']!=='leave'||!in_array($req['status'],['pending','approved'],true))continue;
            check(isset($next[$req['category']]),'لا يمكن حذف فئة لها حركات معتمدة أو محجوزة'.$who);
            if($req['day']>=today())$dates[$req['day']]=true;
        }
        $done=[];
        foreach(array_keys($dates) as $date){
            $p=leavePeriod($c,$date);
            if(isset($done[$p['from']]))continue;
            $done[$p['from']]=true;
            foreach(balance($c,$e,$date) as $b)
                check($b['classification']==='duty'||$b['open']||$b['over']==='unpaid'||$b['available']+($b['saturdayDeducted']??0)>=0,'التعديل يتجاوز الرصيد المحجوز أو المستخدم'.$who.' · '.$b['name']);
        }
    }
    foreach($c['balances']??[] as $e=>$types){
        foreach($types as $k=>$n){
            $r=leavePolicy($c,(string)$e,(string)$k);
            check(trim((string)$k)!==''&&strlen($k)<150,'تحقق من نوع الإجازة');
            foreach(['carry'=>366,'monthly'=>31,'limit'=>366,'expires'=>12,'retro'=>36600,'sla'=>8760,'retain'=>3650] as $field=>$max){
                $v=$r[$field];
                check((is_int($v)||is_float($v))&&$v>=0&&$v<=$max&&
                    (in_array($field,['monthly','carry'])?floor($v*2)==$v*2:is_int($v)),'تحقق من سياسة الإجازة');
            }
            check(is_int($r['carryYear'])&&$r['carryYear']>=1900&&$r['carryYear']<=2200,'تحقق من سنة الترحيل');
            check($r['expires']&&$r['sla']&&$r['retain']&&in_array($r['classification'],['paid','unpaid','duty'],true));
            check(is_bool($r['open'])&&in_array($r['over'],['block','unpaid'],true)&&in_array($r['grant'],['full','monthly'],true),'تحقق من حدود الرصيد');
            foreach(['eligible','until','delegateEnd'] as $key)if($r[$key]!=='')dateOK($r[$key]);
            check(!$r['eligible']||!$r['until']||$r['eligible']<=$r['until']);
            if($r['delegate'])check($r['delegateEnd']&&in_array((int)$r['delegate'],array_column(roster(),'uid'),true),'اختر مفوّضاً وتاريخ نهاية التفويض');
        }
    }
}
// All units are whole or half days. Reservations and decisions are projected
// from immutable rows; the same decision cannot consume a balance twice.
function balance($cfg,$e,$date){
    return leaveAccount($cfg,$e,$date)['balance'];
}
function adjustLeave($c,$e,$d,$p){
    allow(can('leave')&&person($e)['uid']!==get_current_user_id());
    editable($e,$d);
    $reason=note($p);$amount=$p['amount']??0;$category=sanitize_text_field($p['category']??'');
    $b=balance($c,$e,$d)[$category]??null;
    check(!$b||(!$b['open']&&$b['classification']!=='duty'),'لا تلزم تسوية لرصيد مفتوح أو مهمة رسمية');
    check($b&&is_numeric($amount)&&abs($amount)<=366&&$amount!=0&&floor($amount*2)==$amount*2&&($amount>0||$amount+$b['available']>=0),'تحقق من قيمة التسوية');
    $amount=(float)$amount;
    $overtime=(int)($p['overtime']??0);
    if($overtime){
        allow(can('overtime'));
        $source=requests($e)[$overtime]??null;
        check($source&&$source['type']==='overtime'&&$source['status']==='approved'&&$amount>0,'مرجع الإضافي غير مؤهل');
        editable($e,$source['day']);
        foreach(rows('adjust',$e) as $entry)check(($entry['overtime']??0)!==$overtime,'سبق تحويل هذا الاعتماد لرصيد تعويضي',409);
    }
    return put('adjust',$e,$d,compact('category','amount','reason','overtime'));
}
function leaveRange($c,$e,$d,$p){
    $end=dateOK($p['until']??$d);
    $category=sanitize_text_field($p['category']??'');
    $rule=entitlements($c,$e)[$category]??null;
    check($rule,'نوع إجازة غير متاح');
    $part=$p['part']??'full';
    check($part==='full'||($rule['half']&&$d===$end&&in_array($part,['first','last'],true)),'نصف اليوم يتطلب يوماً واحداً وسياسة تسمح به');
    check($d<=$end&&strtotime($end)-strtotime($d)<366*86400);
    check(!$rule['limit']||strtotime($end)-strtotime($d)<$rule['limit']*86400,'تجاوز الحد المتتالي');
    check(strtotime(today())-strtotime($d)<=$rule['retro']*86400,'تجاوز مهلة الطلب بأثر رجعي');
    check((!$rule['eligible']||$d>=$rule['eligible'])&&(!$rule['until']||$end<=$rule['until']),'خارج فترة الاستحقاق');
    $units=$part==='full'?1:0.5;
    $batch=wp_generate_uuid4();$reason=note($p);
    $dates=[];$periods=[];
    for($date=$d;$date<=$end;$date=date('Y-m-d',strtotime("$date +1 day"))){
        $slots=schedule($c,$e,$date,$calendar);
        check($calendar['type']!=='inactive','تاريخ خارج فترة الخدمة · '.$date);
        if((!$slots||in_array($calendar['saturday']??'',['one','two'],true))&&!$rule['calendar'])continue;
        editable($e,$date);
        check($part==='full'||count($slots)===1,'نصف اليوم متاح لفترة واحدة');
        check(!rows('event',$e,$date,$date),'توجد حركة مسجلة بتاريخ '.$date,409);
        $dates[]=$date;
        $period=leavePeriod($c,$date);
        $periods[$period['from']]??=$period+['dates'=>[]];
        $periods[$period['from']]['dates'][]=$date;
    }
    check($dates,'لا توجد أيام عمل ضمن هذه الفترة');
    $existing=requests($e);
    foreach($existing as $r){
        if($r['type']!=='objection'&&in_array($r['status'],['pending','approved'],true))check(!in_array($r['day'],$dates,true),'تداخل مع طلب بتاريخ '.$r['day'],409);
    }
    // Days beyond the balance are refused, or accepted as deducted days, by policy.
    $over=[];
    foreach($periods as $period){
        if($rule['classification']==='duty'||$rule['open'])break;
        $b=balance($c,$e,$period['from'])[$category];
        $lastCarry=carryEnd($period,$rule['expires']);
        $room=max(0,$b['available']);
        $lateRoom=$b['opening']+$b['earned']+$b['adjusted'];
        foreach($existing as $r){
            if($r['type']==='leave'&&$r['category']===$category&&$r['day']>$lastCarry&&$r['day']<=$period['to']&&in_array($r['status'],['approved','pending'],true))
                $lateRoom-=($r['units']??1)-($r['over']??0);
        }
        foreach($period['dates'] as $date){
            $take=min($units,$room,$date>$lastCarry?max(0,$lateRoom):$units);
            check($take>=$units||$rule['over']==='unpaid','الرصيد المتاح غير كافٍ');
            $room-=$take;
            if($date>$lastCarry)$lateRoom-=$take;
            if($take<$units)$over[$date]=$units-$take;
        }
    }
    if($rule['limit']){
        $occupied=array_fill_keys($dates,true);
        foreach($existing as $r)if(($r['category']??null)===$category&&in_array($r['status'],['pending','approved']))$occupied[$r['day']]=true;
        foreach($dates as $date){
            $length=1;
            foreach([-1,1] as $step){
                for($i=1;$i<=$rule['limit'];$i++){
                    $next=date('Y-m-d',strtotime($date)+86400*$i*$step);
                    if(!isset($occupied[$next]))break;
                    $length++;
                }
            }
            check($length<=$rule['limit'],'تجاوز الحد المتتالي مع الطلبات السابقة');
        }
    }
    if(!empty($p['preview'])){
        $total=count($dates)*$units;
        $unpaid=$rule['classification']==='unpaid'?$total:array_sum($over);
        return ['dates'=>$dates,'total'=>$total,'unpaid'=>$unpaid,'paid'=>$total-$unpaid,
            'classification'=>$rule['classification'],'name'=>$rule['name']];
    }
    $evidence=saveEvidence($p['document']??'',$rule);
    $ids=[];
    foreach($dates as $date){
        $ids[]=put('request',$e,$date,compact('batch','category','part','units','reason','evidence')+[
            'type'=>'leave','from'=>$d,'until'=>$end,'classification'=>$rule['classification'],
            'over'=>$over[$date]??0,'categoryName'=>$rule['name'],'recommend'=>(bool)$rule['recommend'],'deadline'=>time()+$rule['sla']*3600
        ]);
    }
    return $ids;
}
function delegated($c,$e,$r){
    if($r['type']!=='leave'||!can('review'))return false;
    $rule=leavePolicy($c,$e,$r['category']);
    return (int)$rule['delegate']===get_current_user_id()&&$rule['delegateEnd']>=today();
}
function reviewable($c,$e,$r){
    if($r['type']!=='leave')return can(reviewCap($r['type']));
    return can('leave')||delegated($c,$e,$r)||(!empty($r['recommend'])&&empty($r['recommendation'])&&can('review'));
}
function saveEvidence($data,$rule){
    global $wpdb;
    if(!$data){check(!$rule['evidence'],'أرفق صورة الوثيقة المطلوبة');return 0;}
    check(is_string($data)&&strlen($data)<2800000);
    $bytes=base64_decode($data,true);
    check($bytes!==false&&strlen($bytes)<=2097152,'حجم الصورة يتجاوز 2 ميغابايت');
    $info=@getimagesizefromstring($bytes);
    check($info&&in_array($info[2],[IMAGETYPE_JPEG,IMAGETYPE_PNG],true)&&$info[0]*$info[1]<=20000000,'أرفق صورة PNG أو JPEG');
    $table=table().'_evidence';
    check($wpdb->insert($table,['expires'=>time()+86400*$rule['retain'],'mime'=>$info['mime'],'body'=>base64_encode($bytes)])!==false,'تعذر حفظ المرفق',503);
    return (int)$wpdb->insert_id;
}
function evidence($e,$p){
    global $wpdb;
    $r=requests($e)[(int)$p['ref']]??null;
    allow($r&&!empty($r['evidence'])&&($r['actor']==get_current_user_id()||can('leave')));
    $doc=$wpdb->get_row($wpdb->prepare('SELECT mime,body FROM '.table().'_evidence WHERE id=%d AND expires>%d',$r['evidence'],time()),ARRAY_A);
    check($doc,'انتهت مدة الاحتفاظ بالمرفق',410);
    put('access',$e,today(),['ref'=>$r['id']]);
    return $doc;
}
function purgeEvidence(){
    global $wpdb;
    $wpdb->query($wpdb->prepare('DELETE FROM '.table().'_evidence WHERE expires<=%d',time()));
}

function ledger($c,$e,$d){
    $account=leaveAccount($c,$e,$d);
    ['from'=>$from,'to'=>$to]=$account['period'];
    $entries=$account['saturdays'];
    foreach(requests($e,$from,$to) as $r){
        if($r['type']!=='leave')continue;
        $base=['category'=>$r['category'],'name'=>$account['balance'][$r['category']]['name']??$r['categoryName']??$r['category'],
            'units'=>$r['units']??1,'over'=>$r['over']??0,'ref'=>$r['id'],'day'=>$r['day']];
        if(exemptCharge($c,$e,$r['day'])){
            $entries[]=array_replace($base,['units'=>0,'over'=>0,'stamp'=>$r['stamp'],'operation'=>'excluded']);
            continue;
        }
        $entries[]=$base+['stamp'=>$r['stamp'],'operation'=>'reserved'];
        foreach($r['history']??[] as $h){
            $operation=match($h['status']){
                'approved'=>'consumed','cancelled'=>'reversed','recommended'=>'recommended',default=>'released'
            };
            $entries[]=$base+['stamp'=>$h['stamp'],'operation'=>$operation];
        }
    }
    foreach(rows('adjust',$e,$from,$to) as $r)$entries[]=['category'=>$r['category'],'name'=>$account['balance'][$r['category']]['name']??$r['category'],'units'=>$r['amount'],'ref'=>$r['id'],'day'=>$r['day'],'stamp'=>$r['stamp'],'operation'=>'adjusted'];
    foreach($account['converted'] as $day=>$x){
        if($x['approved'])$entries[]=['category'=>$x['category'],'name'=>$x['name'],'units'=>$x['approved'],'over'=>$x['approvedOver'],
            'ref'=>'','day'=>$day,'stamp'=>strtotime($day),'operation'=>'converted'];
    }
    usort($entries,fn($a,$b)=>$b['stamp']<=>$a['stamp']);
    return ['balance'=>$account['balance'],'period'=>$account['period'],'entries'=>$entries];
}

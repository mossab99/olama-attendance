<?php
namespace Olama\Attendance;
defined('ABSPATH') || exit;

function leavePolicy($c,$e,$k){
    return ($c['leaveRules'][$e][$k]??[])+[
        'monthly'=>0,'carryYear'=>(int)substr(today(),0,4),'carry'=>0,'expires'=>12,'limit'=>0,'retro'=>36600,'half'=>false,
        'classification'=>'paid','recommend'=>false,'evidence'=>false,'calendar'=>false,
        'eligible'=>'','until'=>'','sla'=>48,'retain'=>90,'delegate'=>0,'delegateEnd'=>''
    ];
}
function validateLeave($c){
    $current=config();
    foreach($current['balances']??[] as $e=>$types){
        if($types===($c['balances'][$e]??null)&&($current['leaveRules'][$e]??[])===($c['leaveRules'][$e]??[]))continue;
        $years=[substr(today(),0,4)];
        foreach(requests((string)$e) as $req){
            if($req['type']!=='leave'||!in_array($req['status'],['pending','approved'],true))continue;
            check(isset($c['balances'][$e][$req['category']]),'لا يمكن حذف فئة لها حركات معتمدة أو محجوزة');
            $years[]=substr($req['day'],0,4);
        }
        foreach(array_unique($years) as $year){
            if($year<substr(today(),0,4))continue;
            foreach(balance($c,(string)$e,$year) as $b)
                check($b['classification']==='duty'||$b['available']>=0,'التعديل يتجاوز الرصيد المحجوز أو المستخدم');
        }
    }
    foreach($c['balances']??[] as $e=>$types){
        foreach($types as $k=>$n){
            $r=leavePolicy($c,$e,$k);
            check(trim((string)$k)!==''&&strlen($k)<150,'تحقق من نوع الإجازة');
            foreach(['carry'=>366,'monthly'=>31,'limit'=>366,'expires'=>12,'retro'=>36600,'sla'=>8760,'retain'=>3650] as $field=>$max){
                $v=$r[$field];
                check((is_int($v)||is_float($v))&&$v>=0&&$v<=$max&&
                    (in_array($field,['monthly','carry'])?floor($v*2)==$v*2:is_int($v)),'تحقق من سياسة الإجازة');
            }
            check(is_int($r['carryYear'])&&$r['carryYear']>=1900&&$r['carryYear']<=2200,'تحقق من سنة الترحيل');
            check($r['expires']&&$r['sla']&&$r['retain']&&in_array($r['classification'],['paid','unpaid','duty'],true));
            foreach(['eligible','until','delegateEnd'] as $key)if($r[$key]!=='')dateOK($r[$key]);
            check(!$r['eligible']||!$r['until']||$r['eligible']<=$r['until']);
            if($r['delegate'])check($r['delegateEnd']&&in_array((int)$r['delegate'],array_column(roster(),'uid'),true),'اختر مفوّضاً وتاريخ نهاية التفويض');
        }
    }
}
// All units are whole or half days. Reservations and decisions are projected
// from immutable rows; the same decision cannot consume a balance twice.
function balance($cfg,$e,$year){
    $out=[];
    if($year<substr(today(),0,4))$cfg=workPolicy($cfg,$year.'-12-31');
    $month=$year<substr(today(),0,4)?12:($year>substr(today(),0,4)?0:(int)substr(today(),5,2));
    foreach($cfg['balances'][$e]??[] as $type=>$n){
        $r=leavePolicy($cfg,$e,$type);
        if((int)$r['carryYear']!==(int)$year)$r['carry']=0;
        $earned=0;
        for($m=1;$m<=$month;$m++){
            $first=sprintf('%04d-%02d-01',$year,$m);
            if((!$r['eligible']||$first>=$r['eligible'])&&(!$r['until']||$first<=$r['until']))$earned+=$r['monthly'];
        }
        $out[$type]=['opening'=>$n,'earned'=>$earned,'carry'=>$r['carry'],'expired'=>0,'adjusted'=>0,
            'available'=>0,'pending'=>0,'approved'=>0,'half'=>$r['half'],'classification'=>$r['classification'],'evidence'=>$r['evidence']];
    }
    $early=[];
    foreach(rows('adjust',$e,"$year-01-01","$year-12-31") as $a){
        if(isset($out[$a['category']]))$out[$a['category']]['adjusted']+=$a['amount'];
    }
    foreach(requests($e,"$year-01-01","$year-12-31") as $r){
        if($r['type']!=='leave'||!in_array($r['status'],['pending','approved'],true))continue;
        $k=$r['category'];
        if(!isset($out[$k]))continue;
        $qty=$r['units']??1;
        $out[$k][$r['status']]+=$qty;
        if((int)substr($r['day'],5,2)<=leavePolicy($cfg,$e,$k)['expires'])$early[$k]=($early[$k]??0)+$qty;
    }
    foreach($out as $k=>&$b){
        $policy=leavePolicy($cfg,$e,$k);
        if($month>$policy['expires'])$b['expired']=max(0,$b['carry']-($early[$k]??0));
        $b['available']=$b['classification']==='duty'?0:$b['opening']+$b['earned']+$b['carry']+$b['adjusted']-$b['expired']-$b['pending']-$b['approved'];
    }
    return $out;
}
function adjustLeave($c,$e,$d,$p){
    allow(can('leave')&&roster()[$e]['uid']!==get_current_user_id());
    editable($e,$d);
    $reason=note($p);$amount=$p['amount']??0;$category=sanitize_text_field($p['category']??'');
    $b=balance($c,$e,substr($d,0,4))[$category]??null;
    check($b&&is_numeric($amount)&&abs($amount)<=366&&$amount!=0&&floor($amount*2)==$amount*2&&$amount+$b['available']>=0,'تحقق من قيمة التسوية');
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
    check(isset($c['balances'][$e][$category]),'نوع إجازة غير متاح');
    $rule=leavePolicy($c,$e,$category);
    $part=$p['part']??'full';
    check($part==='full'||($rule['half']&&$d===$end&&in_array($part,['first','last'],true)),'نصف اليوم يتطلب يوماً واحداً وسياسة تسمح به');
    check($d<=$end&&strtotime($end)-strtotime($d)<366*86400);
    check(!$rule['limit']||strtotime($end)-strtotime($d)<$rule['limit']*86400,'تجاوز الحد المتتالي');
    check(strtotime(today())-strtotime($d)<=$rule['retro']*86400,'تجاوز مهلة الطلب بأثر رجعي');
    check((!$rule['eligible']||$d>=$rule['eligible'])&&(!$rule['until']||$end<=$rule['until']),'خارج فترة الاستحقاق');
    $units=$part==='full'?1:0.5;
    $batch=wp_generate_uuid4();$reason=note($p);
    $dates=[];$totals=[];$late=[];
    for($date=$d;$date<=$end;$date=date('Y-m-d',strtotime("$date +1 day"))){
        $slots=schedule($c,$e,$date,$calendar);
        check($calendar['type']!=='inactive','تاريخ خارج فترة الخدمة · '.$date);
        if(!$slots&&!$rule['calendar'])continue;
        editable($e,$date);
        check($part==='full'||count($slots)===1,'نصف اليوم متاح لفترة واحدة');
        check(!rows('event',$e,$date,$date),'توجد حركة مسجلة بتاريخ '.$date,409);
        $dates[]=$date;$year=substr($date,0,4);
        $totals[$year]=($totals[$year]??0)+$units;
        if((int)substr($date,5,2)>$rule['expires'])$late[$year]=($late[$year]??0)+$units;
    }
    check($dates,'لا توجد أيام عمل ضمن هذه الفترة');
    $existing=requests($e);
    foreach($existing as $r){
        if(in_array($r['status'],['pending','approved'],true))check(!in_array($r['day'],$dates,true),'تداخل مع طلب بتاريخ '.$r['day'],409);
    }
    foreach($totals as $year=>$sum){
        $b=balance($c,$e,$year)[$category];
        if($rule['classification']==='duty')continue;
        $afterExpiry=0;
        foreach($existing as $r){
            if(($r['category']??null)===$category&&substr($r['day'],0,4)==$year&&(int)substr($r['day'],5,2)>$rule['expires']&&in_array($r['status'],['approved','pending']))$afterExpiry+=$r['units']??1;
        }
        check($b['available']>=$sum&&$afterExpiry+($late[$year]??0)<=$b['opening']+$b['earned']+$b['adjusted'],'الرصيد المتاح غير كافٍ');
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
    $evidence=saveEvidence($p['document']??'',$rule);
    $ids=[];
    foreach($dates as $date){
        $ids[]=put('request',$e,$date,compact('batch','category','part','units','reason','evidence')+[
            'type'=>'leave','from'=>$d,'until'=>$end,'classification'=>$rule['classification'],
            'recommend'=>(bool)$rule['recommend'],'deadline'=>time()+$rule['sla']*3600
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
    $year=substr($d,0,4);
    $from=$year.'-01-01';$to=$year.'-12-31';
    $entries=[];
    foreach(requests($e,$from,$to) as $r){
        if($r['type']!=='leave')continue;
        $base=['category'=>$r['category'],'units'=>$r['units']??1,'ref'=>$r['id'],'day'=>$r['day']];
        $entries[]=$base+['stamp'=>$r['stamp'],'operation'=>'reserved'];
        foreach($r['history']??[] as $h){
            $operation=match($h['status']){
                'approved'=>'consumed','cancelled'=>'reversed','recommended'=>'recommended',default=>'released'
            };
            $entries[]=$base+['stamp'=>$h['stamp'],'operation'=>$operation];
        }
    }
    foreach(rows('adjust',$e,$from,$to) as $r)$entries[]=['category'=>$r['category'],'units'=>$r['amount'],'ref'=>$r['id'],'day'=>$r['day'],'stamp'=>$r['stamp'],'operation'=>'adjusted'];
    usort($entries,fn($a,$b)=>$b['stamp']<=>$a['stamp']);
    return ['balance'=>balance($c,$e,$year),'entries'=>$entries];
}

<?php
namespace Olama\Attendance;
use Olama_Employees_Employee_Directory as Directory;
defined('ABSPATH') || exit;
class Fault extends \RuntimeException {public ?array $diagnostic=null; public bool $recorded=false;}
function check($ok,$msg='بيانات غير صالحة',$code=400){
    if(!$ok) throw new Fault($msg,$code);
}
// Olama School owns the similarly named olama_attendance student table.
const SCHEMA_VERSION='3';
const DEFAULT_REVIEW_START='2027-01-01';
function table(){global $wpdb;return $wpdb->prefix.'olama_staff_attendance_events';}
function install(){
    global $wpdb;
    // init also runs before REST dispatch. Keep database error HTML out of JSON.
    $previous=$wpdb->suppress_errors();
    try{
        installSchema();
    }finally{
        $wpdb->suppress_errors($previous);
    }
}
function installSchema(){
    global $wpdb;
    require_once ABSPATH.'wp-admin/includes/upgrade.php';
    $t=table();
    dbDelta("CREATE TABLE $t (
 id bigint unsigned NOT NULL AUTO_INCREMENT,
 kind varchar(24) NOT NULL,
 employee varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
 day date NOT NULL,
 actor bigint unsigned NOT NULL,
 stamp bigint unsigned NOT NULL,
 payload longtext NOT NULL,
 PRIMARY KEY  (id),
 KEY subject (employee,day,kind),
 KEY stream (kind,day,id)
) ENGINE=InnoDB ".$wpdb->get_charset_collate().";");
    dbDelta("CREATE TABLE {$t}_evidence (
 id bigint unsigned NOT NULL AUTO_INCREMENT,
 expires bigint unsigned NOT NULL,
 mime varchar(32) NOT NULL,
 body longtext NOT NULL,
 PRIMARY KEY  (id),
 KEY expires (expires)
) ENGINE=InnoDB ".$wpdb->get_charset_collate().";");
    if($wpdb->last_error)return;
    $result=$wpdb->query("INSERT IGNORE INTO $t
        (id, kind, employee, day, actor, stamp, payload)
        VALUES (1,'mutex','','2000-01-01',0,0,'{}')");
    if($result!==false && $wpdb->get_var("SELECT kind FROM $t WHERE id=1")==='mutex'){
        update_option('oa_schema',SCHEMA_VERSION);
    }else{
        error_log('Olama Attendance: staff schema initialization failed. Check table structure and database permissions.');
    }
}
function today(){return wp_date('Y-m-d',null,new \DateTimeZone('Asia/Amman'));}
function dateOK($d){check(is_string($d)&&preg_match('/^\d{4}-\d\d-\d\d$/D',$d)&&date('Y-m-d',strtotime($d))===$d);return $d;}
function put($kind,$employee,$day,$data){
    global $wpdb;
    $GLOBALS['oaRead']=[];
    check($wpdb->insert(table(),compact('kind','employee','day')+['actor'=>get_current_user_id(),'stamp'=>time(),'payload'=>wp_json_encode($data)])!==false,'تعذر الحفظ',503);
    return (int)$wpdb->insert_id;
}
// Read-only request cache for the monitor. Do not reuse across writes.
function primeReport($d){
    global $oaRead;
    $oaRead=[];
    foreach(rows(null,null,$d,$d) as $r)$oaRead['day'][$r['employee']][]=$r;
    $oaRead['date']=$d;
    $first=substr($d,0,7).'-01';
    foreach(rows('period',null,$first,$first) as $r)$oaRead['period'][$r['employee']][]=$r;
    if(can('manage_browsers'))foreach(rows('browser') as $r)$oaRead['browser'][$r['employee']][]=$r;
    $oaRead['ready']=true;
}
function primeDay($d){
    global $oaRead;
    $first=substr($d,0,7).'-01';
    $periods=($oaRead['month']??null)===$first?($oaRead['period']??[]):null;
    $oaRead=['month'=>$first,'period'=>$periods??[]];
    foreach(rows(null,null,$d,$d) as $r)$oaRead['day'][$r['employee']][]=$r;
    if($periods===null)foreach(rows('period',null,$first,$first) as $r)$oaRead['period'][$r['employee']][]=$r;
    $oaRead['date']=$d;$oaRead['ready']=true;
}
function rows($kind=null,$employee=null,$from=null,$to=null,$id=null){
    global $wpdb;
    global $oaRead;
    if(!empty($oaRead['ready'])&&$employee!==null&&$id===null){
        if($kind==='browser'&&$from===null&&$to===null&&isset($oaRead['browser']))return $oaRead['browser'][$employee]??[];
        if($kind==='period'&&$from===substr($oaRead['date'],0,7).'-01'&&$from===$to)return $oaRead['period'][$employee]??[];
        if($from===$oaRead['date']&&$from===$to){
            $list=$oaRead['day'][$employee]??[];
            return $kind===null?$list:array_values(array_filter($list,fn($r)=>$r['kind']===$kind));
        }
    }
    $sql='SELECT * FROM '.table().' WHERE id>1';
    foreach(['kind=%s'=>$kind,'employee=%s'=>$employee,'day>=%s'=>$from,'day<=%s'=>$to,'id=%d'=>$id] as $where=>$v)
        if($v!==null)$sql.=$wpdb->prepare(" AND $where",$v);
    $list=$wpdb->get_results($sql.' ORDER BY id',ARRAY_A);
    check(!$wpdb->last_error,'تعذر قراءة السجلات',503);
    foreach($list as &$row){
        $row+=json_decode($row['payload'],true,512,JSON_THROW_ON_ERROR);
        unset($row['payload']);
    }
    return $list;
}
function last($a){return end($a)?:[];}
function ready(){return class_exists(Directory::class)&&Directory::available()&&function_exists('olama_users_can');}
function actor(){
    global $wpdb;
    static $cache=[];
    $uid=get_current_user_id();
    if(array_key_exists($uid,$cache))return $cache[$uid];
    if(!function_exists('olama_users_get_identity'))return Directory::get($uid);
    $identity=olama_users_get_identity($uid);
    if(($identity['identity_type']??'')!=='employee'||($identity['account_status']??'')!=='active')return $cache[$uid]=null;
    $e=(string)$identity['oracle_identifier'];
    $staff=olama_core()->staff()->get($uid);
    $master=olama_core()->employees()->get_by_employee_id($e);
    if($e===''||($master['employee_status']??'')!=='مستمر'||(string)($master['employee_id']??'')!==$e||(string)($staff['employee_id']??'')!==$e)return $cache[$uid]=null;
    $table=esc_sql(\Olama_Users_DB::identities_table());
    $count=$wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $table WHERE wp_user_id=%d OR (identity_type='employee' AND account_status='active' AND oracle_identifier=%s)",$uid,$e));
    if((int)$count!==1)return $cache[$uid]=null;
    return $cache[$uid]=(object)['ID'=>$uid,'employee_id'=>$e,'display_name'=>wp_get_current_user()->display_name];
}
function roster(){
    static $staff;
    if(isset($staff))return $staff;
    $users=Directory::active_users();
    check(!function_exists('olama_core')||olama_core()->employees()->count('مستمر')<=1000,'يجب التحقق من اكتمال الدليل',503);
    $staff=[];
    foreach($users as $u){
        $key=(string)$u->employee_id;
        check($key!==''&&!isset($staff[$key]),'تعارض في ربط الحسابات',403);
        $staff[$key]=['uid'=>(int)$u->ID,'name'=>$u->display_name,'eid'=>$key];
    }
    return $staff;
}
// Published settings may still name people who have left. They stay valid there, and
// their closed and open months stay reportable.
function configStaff(){
    static $cache=[];
    $c=config();$key=$c['_version']??0;
    if(isset($cache[$key]))return $cache[$key];
    $cal=$c['calendarRules']??[];
    $lists=array_merge([$c['pilot']??[]],array_values($c['scope']??[]),array_column($c['plans']??[],'staff'),array_column($cal['groups']??[],'staff'),
        [array_column($cal['service']??[],'eid'),array_column($cal['individuals']??[],'eid'),array_column($cal['duties']??[],'eid')]);
    return $cache[$key]=array_fill_keys(array_filter(array_map('strval',array_merge(...$lists)),'strlen'),true);
}
function knownStaff($e){return isset(roster()[$e])||isset(configStaff()[$e]);}
function formerStaff($ids){
    $names=[];
    if($ids&&function_exists('olama_core')&&method_exists(olama_core(),'employees')&&method_exists(olama_core()->employees(),'get_by_employee_ids'))
        foreach(olama_core()->employees()->get_by_employee_ids($ids) as $r)
            $names[(string)$r['employee_id']]=$r['employee_name']??$r['full_name']??$r['name_ar']??$r['name']??'';
    $out=[];
    foreach($ids as $e)$out[$e]=['uid'=>0,'eid'=>$e,'name'=>($names[$e]??'')?:'موظف سابق','former'=>true];
    return $out;
}
// Without a recorded end of service, a former employee's obligation ends at the last punch.
function lastPunch($e){
    static $seen=[];
    global $wpdb;
    return $seen[$e]??=(string)$wpdb->get_var($wpdb->prepare('SELECT MAX(day) FROM '.table()." WHERE kind='event' AND employee=%s",$e));
}
function person($e){return roster()[$e]??formerStaff([(string)$e])[$e];}
// Active staff plus anyone with activity in the range who is no longer active.
function reportStaff($from,$to){
    global $wpdb;
    $ids=[];
    $sql='SELECT DISTINCT employee FROM '.table()." WHERE kind IN ('event','request','period','verdict') AND day>=%s AND day<=%s";
    foreach($wpdb->get_results($wpdb->prepare($sql,$from,$to),ARRAY_A)?:[] as $r){
        $e=(string)$r['employee'];
        if($e!==''&&!isset(roster()[$e]))$ids[]=$e;
    }
    check(!$wpdb->last_error,'تعذر قراءة السجلات',503);
    return roster()+formerStaff($ids);
}
function can($cap){
    return current_user_can('manage_options')|| (actor()&&olama_users_can('olama_attendance_'.$cap));
}
function allow($ok){check($ok,'غير مصرح بهذه العملية',403);}
function config(){
    global $wpdb;
    $id=$wpdb->get_var('SELECT MAX(id) FROM '.table()." WHERE kind='config'");
    check(!$wpdb->last_error,'تعذر قراءة الإعدادات',503);
    if(!$id)return ['reviewStart'=>DEFAULT_REVIEW_START,'mode'=>'off','scope'=>[],'plans'=>[],'sites'=>[]];
    $record=last(rows('config',null,null,null,$id));
    return ['_published'=>$record['day'],'_version'=>$record['id']]+$record['settings']+['reviewStart'=>DEFAULT_REVIEW_START];
}
// Use the latest publication on or before the workday. The first publication
// also supplies the baseline for any explicitly backdated initial plans.
function workPolicy($c,$d){
    if(!isset($c['_published'])||$d>=$c['_published'])return $c;
    static $history=[];
    $key=$c['_version'];
    $history[$key]??=rows('config');
    $chosen=$history[$key][0];
    foreach($history[$key] as $version){
        if($version['day']>$d)break;
        $chosen=$version;
    }
    return ['_published'=>$chosen['day'],'_version'=>$chosen['id']]+$chosen['settings'];
}
function scope($cfg,$e){
    return current_user_can('manage_options')||in_array($e,$cfg['scope'][get_current_user_id()]??[],true);
}
function independent($e,$row){
    allow($row['actor']!=get_current_user_id()&&person($e)['uid']!==get_current_user_id());
}
function note($p){
    $s=sanitize_text_field($p['reason']??'');
    check($s!==''&&strlen($s)<1500,'يرجى كتابة السبب');
    return $s;
}

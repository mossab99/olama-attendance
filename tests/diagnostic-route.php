<?php
if(PHP_SAPI!=='cli')exit;
// Exercise the real route callback with an in-memory transaction spy.
define('ABSPATH',__DIR__);
define('ARRAY_A','ARRAY_A');
function add_action($hook,$fn){if($hook==='rest_api_init')$fn();}
function register_rest_route($ns,$name,$args){$GLOBALS['routes'][$name]=$args['callback'];}
function register_deactivation_hook(){}
function register_activation_hook(){}
function add_filter(){}
function add_shortcode(){}
function nocache_headers(){}
function get_option(){return '3';}
function current_user_can(){return true;}
function get_current_user_id(){return $GLOBALS['actor'];}
function olama_users_can(){return true;}
function wp_date(){return '2026-12-30';}
function wp_json_encode($data){return json_encode($data);}
function sanitize_text_field($s){return trim($s);}
function rest_ensure_response($r){return $r;}
class WP_Error {function __construct($code,$message,public $data){}}
class Olama_Employees_Employee_Directory{
    static function available(){return true;}
    static function active_users(){return [2=>(object)['ID'=>2,'employee_id'=>'staff','display_name'=>'test']];}
    static function get($id){return self::active_users()[$id]??null;}
}
class TestRequest{
    function __construct(public $params){}
    function get_json_params(){return $this->params;}
}
$wpdb=new class {
    public $prefix='fixture_', $last_error='', $calls=[], $insert_id=4, $writes=[];
    function suppress_errors(){}
    function query($q){$this->calls[]=$q;return true;}
    function get_var($q){return str_contains($q,'FOR UPDATE')?1:null;}
    function prepare($s,$v){return str_replace('%s',$v,$s);}
    function get_results($q){
        if(!str_contains($q,'kind=browser'))return [];
        return [['id'=>'3','actor'=>'2','stamp'=>time(),'payload'=>json_encode(['code'=>'123456','status'=>'pending','expires'=>time()+120,'uid'=>2,'os'=>'iOS'])]];
    }
    function insert($table,$row){$this->calls[]=$row['kind'];$this->writes[]=$row;return 1;}
};
require __DIR__.'/../olama-attendance.php';
$actor=1;
$params=['employee'=>'staff','status'=>'approved','ref'=>3,'code'=>'654321','reason'=>'fixture'];
$error=$routes['/browser'](new TestRequest($params));
if(!($error instanceof WP_Error)||$error->data['status']!==400||$wpdb->calls!==['START TRANSACTION','ROLLBACK','diagnostic'])throw new Exception('unexpected transaction');
$entry=$wpdb->writes[0];
if($entry['employee']!=='staff'||json_decode($entry['payload'],true)!==['release'=>Olama\Attendance\ATTENDANCE_RELEASE,'reason'=>'codeMismatch','ref'=>3,'os'=>'iOS'])throw new Exception('unexpected log content');
echo "PASS approval rejected and sanitized failure recorded after rollback\n";
$actor=2;
$error=$routes['/browser'](new TestRequest($params));
if($error->data['status']!==403||count($wpdb->writes)!==1)throw new Exception('self approval');
$error=$routes['/diagnostic'](new TestRequest(['owner'=>1,'reason'=>'opened']));
if($error->data['status']!==403||count($wpdb->writes)!==1)throw new Exception('cross-account diagnostic');
echo "PASS self approval and cross-account reports denied\n";

$actor=1;
$before=$wpdb->calls;
$preview=['version'=>0,'day'=>'2027-01-01','employee'=>'staff','settings'=>[
    'mode'=>'off','plans'=>[],'balances'=>[],'scope'=>[],'pilot'=>[],'sites'=>[],
    'validity'=>365,'early'=>10,'late'=>10,'window'=>90,
    'calendarRules'=>[
        'groups'=>[['id'=>'g','name'=>'Staff','staff'=>['staff']]],
        'rules'=>[['kind'=>'holiday','group'=>'g','priority'=>100,'name'=>'Holiday','from'=>'2027-01-01','to'=>'2027-01-01']]
    ]
]];
$result=$routes['/calendarPreview'](new TestRequest($preview));
if($result instanceof WP_Error||$result['detail']['2027-01-01']['type']!=='holiday'||count($result['rows'][0]['gaps'])!==30||$before!==$wpdb->calls)throw new Exception('calendar preview must be read-only');
$preview['version']=99;
$error=$routes['/calendarPreview'](new TestRequest($preview));
if(!($error instanceof WP_Error)||$error->data['status']!==409)throw new Exception('stale calendar');
echo "PASS read-only calendar preview and stale version rejection\n";

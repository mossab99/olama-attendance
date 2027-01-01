<?php
/**
 * Plugin Name: Olama Attendance
 * Description: إدارة الدوام والإجازات
 * Version: 0.6.1
 * Requires PHP: 8.2
 * Text Domain: olama-attendance
 * License: GPL-2.0-or-later
 */
namespace Olama\Attendance;
defined('ABSPATH') || exit;
require_once __DIR__.'/store.php';
require_once __DIR__.'/day.php';
require_once __DIR__.'/leave.php';
require_once __DIR__.'/transport.php';
require_once __DIR__.'/actions.php';
add_action('oa_expire_evidence',__NAMESPACE__.'\\purgeEvidence');
register_deactivation_hook(__FILE__,function(){wp_clear_scheduled_hook('oa_expire_evidence');});
require_once __DIR__.'/digest.php';

const CAPS = [
 'self'=>'دوامي','view'=>'متابعة الدوام','review'=>'مراجعة الطلبات','correct'=>'اقتراح تصحيح',
 'manage_schedules'=>'الجداول','manage_sites'=>'المواقع','export'=>'تصدير','audit'=>'التدقيق',
 'configure'=>'الإعدادات','manage_browsers'=>'الأجهزة','transport'=>'الجولات','leave'=>'الإجازات',
 'overtime'=>'الإضافي','prepare'=>'تحضير الشهر','approve'=>'اعتماد الشهر','close'=>'الإقفال',
 'reopen'=>'إعادة الفتح','final_reports'=>'الكشوف المعتمدة'
];
register_activation_hook(__FILE__, __NAMESPACE__.'\install');
register_activation_hook(__FILE__, __NAMESPACE__.'\syncDigest');
add_action('init',function(){
    if(!wp_next_scheduled('oa_expire_evidence'))wp_schedule_event(time()+3600,'daily','oa_expire_evidence');
    if(get_option('oa_schema')!==SCHEMA_VERSION) install();
});
add_filter('olama_core_capability_groups',function($groups){
    foreach(CAPS as $key=>$label) $caps["olama_attendance_$key"]=$label;
    $groups['olama_attendance']=['label'=>'إدارة الدوام والإجازات','caps'=>$caps];
    return $groups;
});
add_action('olama_users_register_modules',function(){
    foreach(CAPS as $key=>$label) $items[]=['type'=>'submenu','id'=>"olama_attendance.$key",'label'=>$label,'capability'=>"olama_attendance_$key"];
    olama_users_register_module(['id'=>'olama_attendance','plugin'=>'olama-attendance','label'=>'إدارة الدوام والإجازات','capability'=>'olama_attendance_self','items'=>$items]);
});
add_filter('olama_dashboard_cards',function($cards){
    // The hub hides cards without an accessible admin menu or explicit action.
    $portal=home_url('/dawami/');
    $cards[]=[
        'id'=>'olama-attendance','label'=>'دوامي','description'=>'إدارة الدوام والإجازات',
        'icon'=>'dashicons-clock','active'=>true,'accent'=>'#064ad9','accent_rgb'=>'6,74,217',
        'capability'=>'olama_attendance_self','primary_url'=>$portal,
        'submenus'=>[[
            'id'=>'olama_attendance.self','label'=>'دوامي','icon'=>'dashicons-clock',
            'capability'=>'olama_attendance_self','url'=>$portal,'color'=>'#064ad9'
        ]]
    ];
    return $cards;
});
add_action('admin_enqueue_scripts',function($hook){
    if($hook!=='toplevel_page_olama-dashboard'||!ready()||!actor()||!can('self'))return;
    wp_enqueue_script('oa-dashboard',plugins_url('dashboard.js',__FILE__),[],'0.6.1',true);
    wp_localize_script('oa-dashboard','oaDashboard',['url'=>home_url('/dawami/')]);
});
add_action('admin_menu',function(){
    add_menu_page('إدارة الدوام والإجازات','إدارة الدوام','manage_options','olama-attendance',__NAMESPACE__.'\render','dashicons-clock');
});
add_filter('olama_portal_tasks', static function($tasks, $user, $actions) {
    if (!isset($actions['olama_attendance.self']) || !ready()) return $tasks;
    try {
        if (!actor() || !can('self') || !(can('review') || can('leave') || can('overtime'))) return $tasks;
        $settings = config();
        if (($settings['mode'] ?? 'off') === 'off') return $tasks;
        primeReport(today());
        $pending = 0;
        foreach (roster() as $person) {
            $id = $person['eid'];
            if (!scope($settings, $id)) continue;
            foreach (requests($id) as $request) {
                if ($request['status'] === 'pending' && reviewable($settings, $id, $request)) $pending++;
            }
        }
        if ($pending) $tasks['olama_attendance.self'] = (function_exists('olama_erp_rtl') && !olama_erp_rtl() ? 'Pending requests' : 'طلبات معلقة').' · '.$pending;
    } catch (Fault $error) {
        // An unavailable attendance directory must not prevent access to the portal.
        return $tasks;
    }
    return $tasks;
}, 10, 3);

function render(){
    if(!ready()){echo '<p>يتطلب الدوام تفعيل Olama Employees و Core و Users و School.</p>';return;}
    $scripts=function_exists('olama_erp_enqueue_language') ? ['olama-erp-language'] : [];
    $styles=[];
    if (function_exists('olama_erp_enqueue_language')) olama_erp_enqueue_language('attendance');
    if(is_admin()||can('configure')){
        $styles[]='oa-calendar';$scripts[]='oa-calendar';
        wp_enqueue_script('oa-calendar',plugins_url('calendar-editor.js',__FILE__),[],(string)filemtime(__DIR__.'/calendar-editor.js'),true);
        $scripts[]='oa-leave';
        wp_enqueue_script('oa-leave',plugins_url('leave-editor.js',__FILE__),[],(string)filemtime(__DIR__.'/leave-editor.js'),true);
        wp_enqueue_style('oa-calendar',plugins_url('calendar-editor.css',__FILE__),[],(string)filemtime(__DIR__.'/calendar-editor.css'));
    }
    wp_enqueue_style('oa',plugins_url('portal.css',__FILE__),$styles,(string)filemtime(__DIR__.'/portal.css'));
    foreach(['settings','monitor','employee'] as $module){
        $scripts[]='oa-'.$module;
        wp_enqueue_script('oa-'.$module,plugins_url($module.'.js',__FILE__),[],(string)filemtime(__DIR__.'/'.$module.'.js'),true);
    }
    wp_enqueue_script('oa',plugins_url('phone.js',__FILE__),$scripts, (string)filemtime(__DIR__.'/phone.js'),true);
    wp_localize_script('oa','oaPortal',[
        'full'=>add_query_arg('ver',filemtime(__DIR__.'/portal.js'),plugins_url('portal.js',__FILE__)),
        'renew'=>admin_url('admin-ajax.php?action=rest-nonce'),
        'language'=>function_exists('olama_erp_language') ? olama_erp_language() : 'ar','url'=>rest_url('olama-attendance/v1/'),'nonce'=>wp_create_nonce('wp_rest'),'logout'=>wp_logout_url(home_url('/dawami/')),'portal'=>home_url('/dawami/'),'admin'=>is_admin()]);
    $ar = !function_exists('olama_erp_rtl') || olama_erp_rtl();
    echo $ar ? '<main id="oa" lang="ar" dir="rtl" aria-live="polite">جارٍ تحميل الدوام…</main>'
             : '<main id="oa" lang="en" dir="ltr" aria-live="polite">Loading attendance…</main>';
}
add_shortcode('olama_staff_attendance',function(){
    if(!is_user_logged_in()) return '<a href="'.esc_url(wp_login_url(home_url('/dawami/'))).'">تسجيل الدخول</a>';
    ob_start();render();return ob_get_clean();
});
add_action('template_redirect',function(){
    $direct=untrailingslashit(wp_parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH))===wp_parse_url(home_url('/dawami'),PHP_URL_PATH);
    if(is_singular() && has_shortcode(get_post()->post_content,'olama_attendance')) return;
    if(!$direct && !(is_singular() && has_shortcode(get_post()->post_content,'olama_staff_attendance'))) return;
    nocache_headers();
    if(!is_user_logged_in()) auth_redirect();
    if(!$direct) return;
    status_header(200);
    ob_start();render();$html=ob_get_clean();
    $ar = !function_exists('olama_erp_rtl') || olama_erp_rtl();
    echo '<!doctype html><html '.($ar ? 'lang="ar" dir="rtl"' : 'lang="en" dir="ltr"').'><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'.($ar ? 'دوامي' : 'My attendance').'</title>';
    wp_print_styles(['oa']);
    echo '<body style="margin:0;background:#E3E8F1">'.$html;
    echo '<script>try{if(location.search.indexOf("oa_mode=lite")<0&&localStorage.getItem("oa-theme")==="night"){document.getElementById("oa").setAttribute("data-theme","night");document.body.style.background="#131B30"}}catch(e){}</script>';
    wp_print_scripts(['oa']);
    echo '</body></html>';exit;
},0);
add_action('rest_api_init',function(){
    foreach(['diagnostic','weather','readiness','state','monitor','settings','ledger','rounds','enroll','browser','begin','verify','request','decide','publish','draft','calendarPreview','trips','trip','period','export','evidence','adjust','milestone','leavePreview','leaveReport','verdict','exceptions','monthSummary','dayNotice','outageCredit'] as $op){
        $read=in_array($op,['weather','readiness','state','monitor','settings','trips','ledger','rounds','exceptions','monthSummary'],true);
        register_rest_route('olama-attendance/v1','/'.$op,[
          'methods'=>$read?'GET':'POST',
          'permission_callback'=>fn($r)=>is_user_logged_in() && wp_verify_nonce($r->get_header('X-WP-Nonce'),'wp_rest'),
          'callback'=>function($r)use($op,$read){
              global $wpdb;
              nocache_headers();
              $previous=$wpdb->suppress_errors();
              try{
                  check(get_option('oa_schema')===SCHEMA_VERSION,'تعذر تهيئة قاعدة بيانات دوام الموظفين. راجع سجل أخطاء الخادم.',503);
                  check(ready(),'تعذر الوصول إلى دليل الموظفين',503);
                  $write=!$read&&!in_array($op,['calendarPreview','leavePreview'],true);
                  if($write){
                      check($wpdb->query('START TRANSACTION')!==false);
                      check($wpdb->get_var('SELECT id FROM '.table().' WHERE id=1 FOR UPDATE')==1,'خطأ في التخزين',503);
                  }
                  $result=dispatch($op,$read?$r->get_query_params():($r->get_json_params()?:[]));
                  if($write) check($wpdb->query('COMMIT')!==false);
                  if($op==='publish')syncDigest();
                  return rest_ensure_response($result);
              }catch(\Throwable $e){
                  if(!empty($write)&&$wpdb->query('ROLLBACK')!==false)recordRejected($e);
                  $known=$e instanceof Fault;
                  return new \WP_Error($known?'oa_'.substr(md5($e->getMessage()),0,8):'oa_error',$known?$e->getMessage():'تعذر تنفيذ العملية',['status'=>$known?$e->getCode():500,'recorded'=>$known&&$e->recorded]);
              }finally{
                  $wpdb->suppress_errors($previous);
              }
          }
        ]);
    }
});

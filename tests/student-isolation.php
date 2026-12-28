<?php
namespace Olama\Attendance;
if(PHP_SAPI!=='cli'||!defined('OA_ISOLATED_TEST')||DB_NAME!=='oatest')exit;
global $wpdb;
$student=$wpdb->prefix.'olama_attendance';
if(table()===$student)throw new \RuntimeException('Employee and student tables overlap');
if(!shortcode_exists('olama_staff_attendance')||shortcode_exists('olama_attendance')){
    throw new \RuntimeException('Unexpected attendance shortcode registration in isolated WordPress');
}
$wpdb->query("CREATE TEMPORARY TABLE $student (
    id bigint PRIMARY KEY, student_id bigint, student_uid varchar(64), academic_year_id int,
    semester_id int, section_id int, attendance_date date, status varchar(20), reason text, recorded_by bigint
)");
$wpdb->query("INSERT INTO $student VALUES (1,1,'test',1,1,1,'2026-01-01','present','',1)");
$snapshot=static function()use($wpdb,$student){
    return [$wpdb->get_row("SHOW CREATE TABLE $student",ARRAY_N),$wpdb->get_results("SELECT * FROM $student",ARRAY_A)];
};
$before=$snapshot();
install();
install();
if(!$before[0]||count($before[1])!==1||$before!==$snapshot()||get_option('oa_schema')!==SCHEMA_VERSION
    ||$wpdb->get_var('SELECT kind FROM '.table().' WHERE id=1')!=='mutex'){
    throw new \RuntimeException('Staff migration isolation failed');
}
echo "PASS student table, shortcode and repeat install\n";

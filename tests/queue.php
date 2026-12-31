<?php
namespace Olama\Attendance;
if(PHP_SAPI!=='cli')exit;
define('ABSPATH',__DIR__.'/');
require dirname(__DIR__).'/reports.php';

function get_current_user_id(){return 7;}
function can($cap){return $cap==='review' && $GLOBALS['review'];}

$review=true;
$pending=['type'=>'correction','status'=>'pending','actor'=>9];
$leave=['type'=>'leave','recommend'=>true,'mayDecide'=>true]+$pending;
$cases=[
    [$pending,['approved','rejected']],
    [['actor'=>'7']+$pending,[]],
    [$pending,[],7],
    [['status'=>'approved']+$pending,['cancelled']],
    [['status'=>'cancelled']+$pending,[]],
    [['status'=>'rejected']+$pending,[]],
    [$leave,['recommended','rejected']],
    [['mayDecide'=>false]+$leave,['recommended']],
    [['status'=>'approved','mayDecide'=>false]+$leave,[]],
    [['recommendation'=>['actor'=>7]]+$leave,['rejected']],
    [['recommendation'=>['actor'=>8]]+$leave,['approved','rejected']],
    [$leave,['rejected'],9,false],
];
foreach($cases as $i=>$case){
    $review=$case[3]??true;
    $actions=queueActions(['uid'=>$case[2]??9],$case[0]);
    if($actions!==$case[1])throw new \RuntimeException("Unexpected queue actions in case $i");
}
echo count($cases)." queue action checks passed\n";

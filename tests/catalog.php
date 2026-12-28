<?php
namespace {
    if(PHP_SAPI!=='cli'||!defined('OA_ISOLATED_TEST')||DB_NAME!=='oatest')exit;
    if(!function_exists('olama_core')){
        function olama_core(){
            return new class {
                function academic_calendar(){return $this;}
                function years(){return [(object)['id'=>7,'start_date'=>'2020-01-01','end_date'=>'2099-12-31']];}
                function semesters($id){return [];}
                function employees(){return $this;}
                function count($status){return 2;}
            };
        }
    }
    if(!class_exists('Olama_Transportation_Shared_Trips')){
        class Olama_Transportation_Shared_Trips {
            static function list_for_context($year,$direction){
                if($year!=7||$direction!=='morning')return [];
                $list=[];
                foreach([1=>2,2=>3,3=>2] as $round=>$uid){
                    $list[]=['id'=>100+$round,'bus_number'=>'05','bus_id'=>5,'bus_trip_number'=>$round,
                        'companion_user_id'=>$uid,'status'=>$round===3?'draft':'published'];
                }
                return $list;
            }
        }
    }
}
namespace Olama\Attendance {
    $testDay=$nextDate(65);
    $options=transportCatalog($policy,$testDay);
    expect(count($options)===2&&$options[0]['companion']!==$options[1]['companion'],'two companions on same bus, drafts excluded');
    foreach($options as $i=>$trip){
        assign($policy,$i?'002':'001',$testDay,$trip+['clock'=>'06:15','reason'=>'fixture']);
    }
    expect(count(assignments($testDay))===2,'two published rounds remain independent');
    blocked(fn()=>assign($policy,$e,$nextDate(66),['trip'=>103,'direction'=>'morning','year'=>7,'clock'=>'06:10','reason'=>'test']),'forged draft trip refused');
}

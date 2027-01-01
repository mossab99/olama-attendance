<?php
namespace Olama\Attendance;
if(PHP_SAPI!=='cli')exit;
define('ABSPATH',__DIR__);
require __DIR__.'/../actions.php';
function expectWeather($ok){if(!$ok)throw new \Exception('Invalid weather response or cache');}
function get_transient($key){return $GLOBALS['cached']??false;}
function set_transient($key,$value,$ttl){$GLOBALS['cached']=$value;$GLOBALS['ttl']=$ttl;}
function wp_remote_get($url,$args){
    expectWeather($args['timeout']===3&&str_contains($url,'latitude='.CAMPUS['lat']));
    return $GLOBALS['reply'];
}
function is_wp_error($response){return $response===false;}
function wp_remote_retrieve_response_code(){return 200;}
function wp_remote_retrieve_body($response){return json_encode(['current'=>$response]);}
expectWeather(campusWeather(false)===[]&&!isset($GLOBALS['ttl']));
foreach([false,[],['time'=>time()-7201,'weather_code'=>0,'temperature_2m'=>16]] as $reply){
    unset($cached);
    expectWeather(campusWeather(true)===[]&&$ttl===600);
}
foreach([0=>'clear',3=>'cloudy',45=>'fog',82=>'rain',86=>'snow',95=>'thunderstorm'] as $code=>$kind){
    unset($cached);
    $reply=['time'=>time(),'weather_code'=>$code,'temperature_2m'=>8];
    $value=campusWeather();
    expectWeather($value===['kind'=>$kind,'temp'=>8,'at'=>$reply['time']]&&$ttl===1800);
    $reply=false;
    expectWeather(campusWeather(true)===$value);
}
echo "PASS weather provider, disabled, malformed, timeout, stale and cache\n";

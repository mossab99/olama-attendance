const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const window={};
vm.runInNewContext(fs.readFileSync(__dirname+'/../employee.js','utf8'),{window});
const dashboard=window.OlamaEmployee({esc:String,tr:(ar,en)=>en,dur:String,time:String,
 dayTypes:{working:'Working',present:'Complete',away:'Away'}});
const slot={start:1000,finish:2000,in:1100};
function face(status,more={}){
 return dashboard.face({now:1600,day:{status,slots:[slot],worked:0,running:500,required:1000,...more}},'server message');
}
test('working duration uses accumulated work, including completed shifts',()=>{
 assert.match(face('working',{worked:100}),/data-work-start="1000"/);
});
test('departure clock and return limit come from current departure',()=>{
 assert.match(face('away',{slots:[{...slot,awaySince:1500,breaks:[{exit:1200,return:1300},{exit:1500,limit:1800}]}]}),/data-work-start="1500".*Return by .*1800/);
});
test('completed day shows a fixed duration',()=>{
 const result=face('present',{worked:890,running:0});
 assert.match(result,/>890</);
 assert.doesNotMatch(result,/data-work-start/);
});
for(const status of ['scheduled','awaiting','gap','leave','holiday','rest','incomplete','absent','excused','conflict','inactive']){
 test(status+' retains the original server-controlled action',()=>assert.equal(face(status),'server message'));
}

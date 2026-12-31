const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const window={};
vm.runInNewContext(fs.readFileSync(__dirname+'/../settings.js','utf8'),{window});
test('empty containers, optional defaults and object key order are equivalent',()=>{
 const eq=window.OlamaSettings.normalized;
 assert.equal(eq({scope:[],late:5}),eq({late:5,scope:{},digest:[],clockTolerance:120}));
 assert.notEqual(eq({late:0}),eq({late:5}));
 assert.notEqual(eq({plans:[1,2]}),eq({plans:[2,1]}));
});

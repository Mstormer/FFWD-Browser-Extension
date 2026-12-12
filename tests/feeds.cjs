const fs=require('fs'),vm=require('vm'),assert=require('assert');
for(const hostname of ['www.instagram.com','www.facebook.com','www.reddit.com']){
let key,tick,change,init;
const v={currentSrc:'blob:a',playbackRate:3.5,checkVisibility:()=>true,getBoundingClientRect:()=>({left:0,top:0,right:400,bottom:500}),classList:{contains:()=>false}};
const root={host:{isConnected:true},querySelectorAll:s=>s==='video'?[v]:[]};
const document={body:{append(x){x.parentNode=this}},querySelectorAll:s=>s==='*'?[{shadowRoot:root,classList:v.classList}]:[]};
const c=vm.createContext({document,location:{hostname,href:'https://'+hostname},innerWidth:800,innerHeight:800,console,window:{addEventListener:(n,f)=>key=f},chrome:{storage:{sync:{get:(d,f)=>init=()=>f({...d,rememberSpeed:true,forceLastSavedSpeed:true,lastSpeed:3.5}),set(){}},onChanged:{addListener:f=>change=f}}},MutationObserver:class{observe(){}},setInterval:f=>tick=f,setTimeout(){},clearTimeout(){}});
for(const file of ['feeds.js','inject.js']) vm.runInContext(fs.readFileSync(file,'utf8'),c);
vm.runInContext('const defineOriginal=defineVideoController; defineVideoController=()=>{defineOriginal();tc.videoController.prototype.initializeControls=function(){this.speedIndicator={};return {style:{},classList:{add(){},remove(){}}}}}',c);
init();
function press(keyCode){key({keyCode,composedPath:()=>[]});for(let i=0;i<20;i++)tick()}
press(83);assert.equal(v.playbackRate,3.4);
change({keyBindings:{newValue:[{action:'slower',key:65,value:0.2}]}},'sync');
press(83);assert.equal(v.playbackRate,3.4);press(65);assert.equal(v.playbackRate,3.2);
v.playbackRate=1.25;for(let i=0;i<50;i++)tick();assert.equal(v.playbackRate,1.25);
press(65);assert.equal(v.playbackRate,1.05);console.log(hostname,'passed')
}

const fs=require('fs'),vm=require('vm'),assert=require('assert');
for(const hostname of ['www.instagram.com','www.facebook.com','www.reddit.com']){
let key,tick,change,init,clock=0;
const v={currentSrc:'blob:a',playbackRate:3.5,checkVisibility:()=>true,getBoundingClientRect:()=>({left:0,top:0,right:400,bottom:500}),classList:{contains:()=>false}};
const root={host:{isConnected:true},querySelectorAll:s=>s==='video'?[v]:[]};
const document={addEventListener(){},body:{append(x){x.parentNode=this}},querySelectorAll:s=>s==='*'?[{shadowRoot:root,classList:v.classList}]:[]};
const c=vm.createContext({document,location:{hostname,href:'https://'+hostname},innerWidth:800,innerHeight:800,console,addEventListener(){},window:{addEventListener:(n,f)=>{if(n==='keydown')key=f}},chrome:{runtime:{onMessage:{addListener(){}},sendMessage(){},getURL:x=>x},storage:{sync:{get:(d,f)=>init=()=>f({...d,rememberSpeed:true,forceLastSavedSpeed:true,lastSpeed:3.5}),set(){}},local:{get(d,f){f&&f(d)},set(){}},onChanged:{addListener:f=>change=f}}},MutationObserver:class{observe(){}},performance:{now:()=>clock},setInterval:f=>tick=f,setTimeout(){},clearTimeout(){}});
for(const file of ['feeds.js','inject.js']) vm.runInContext(fs.readFileSync(file,'utf8'),c);
vm.runInContext('const defineOriginal=defineVideoController; defineVideoController=()=>{defineOriginal();tc.videoController.prototype.initializeControls=function(){this.speedIndicator={};return {style:{},classList:{add(){},remove(){}}}}}',c);
init();
function press(keyCode){key({keyCode,isTrusted:true,composedPath:()=>[]});for(let i=0;i<20;i++)tick()}
press(83);assert.equal(v.playbackRate,3.7); // S is faster, as in the FFWD app
change({keyBindings:{newValue:[{action:'slower',key:65,value:0.2}]}},'sync');
press(83);assert.equal(v.playbackRate,3.7);press(65);assert.equal(v.playbackRate,3.5);
key({keyCode:65,isTrusted:false,composedPath:()=>[]});assert.equal(v.playbackRate,3.5); // a key a page script made up does nothing
v.playbackRate=1.25;for(let i=0;i<50;i++)tick();assert.equal(v.playbackRate,1.25);
press(65);assert.equal(v.playbackRate,1.05);
// The next reel: the player starts its fresh source at 1x, and the chosen speed goes back on.
v.currentSrc='blob:b';v.playbackRate=1;tick();assert.equal(v.playbackRate,1.05);
v.playbackRate=1;clock+=1000;tick();assert.equal(v.playbackRate,1.05); // a second reset just after: put right again
clock+=10000;v.playbackRate=1;tick();assert.equal(v.playbackRate,1); // later on, a change is left alone
console.log(hostname,'passed')
}

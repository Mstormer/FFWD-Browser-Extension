const vm=require("vm"),assert=require("assert/strict"),fs=require("fs");
const code=fs.readFileSync("pause.js","utf8");
function v(src,paused=false){ return {currentSrc:src,paused,ended:false,pauses:0,pause(){this.paused=true;this.pauses++;},getBoundingClientRect:()=>({left:0,right:300,top:0,bottom:200})}; }
function run(g,vids){ const ctx={innerWidth:500,innerHeight:500,document:{querySelectorAll:s=>s==="video"?vids:[]},...g}; ctx.globalThis=ctx; return vm.runInNewContext(code,ctx); }
let a=v("blob:1"); assert.equal(run({__FFWD_BEST:1e10+60000,__FFWD_SRC:"",__ffwdPick:{el:a,score:1e10+60000}},[a]),true); assert.equal(a.pauses,1);
let b=v("blob:1"); assert.equal(run({__FFWD_BEST:1e10+60000,__FFWD_SRC:""},[b]),true,"found again by score"); assert.equal(b.paused,true);
let c=v("https://x.org/v.mp4"); assert.equal(run({__FFWD_BEST:5,__FFWD_SRC:"https://x.org/v.mp4"},[c]),true,"found again by address");
let d=v("blob:2"); assert.equal(run({__FFWD_BEST:7,__FFWD_SRC:""},[d]),false,"another video is left alone"); assert.equal(d.paused,false);
let e=v("blob:3"); assert.equal(run({__FFWD_BEST:1e10+60000,__FFWD_SRC:"",__ffwdPick:{el:v("x"),score:1}},[e]),false,"a frame whose pick wasn't sent touches nothing"); assert.equal(e.paused,false);
let f=v("blob:4"),gone=v("blob:0"); gone.isConnected=false; assert.equal(run({__FFWD_BEST:1e10+60000,__FFWD_SRC:"",__ffwdPick:{el:gone,score:1e10+60000}},[f]),true,"a swapped player is found again"); assert.equal(f.paused,true); assert.equal(gone.pauses,0);
let h=v("blob:5"); h.checkVisibility=()=>false; assert.equal(run({__FFWD_BEST:1e10+60000,__FFWD_SRC:""},[h]),false,"a hidden video is left alone"); assert.equal(h.paused,false);
console.log("Pause after handoff passed");

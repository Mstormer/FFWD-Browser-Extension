// The lit area in theatre and ambient mode: the video, and FFWD's overlay only where it is on or beside the player.
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const src=fs.readFileSync('inject.js','utf8');
const fn=n=>{const i=src.indexOf('function '+n+'(');assert(i>=0,n);return src.slice(i,src.indexOf('\n}\n',i)+2);};
const box=(left,top,right,bottom)=>({left,top,right,bottom,width:right-left,height:bottom-top});
const c=vm.createContext({});vm.runInContext(fn('nearBox')+fn('theatreBox'),c);
function lit(video,badge,player){
  const v={nodeType:1,getBoundingClientRect:()=>video,closest:()=>player?{getBoundingClientRect:()=>player}:null,
    vsc:{panel:{getBoundingClientRect:()=>badge}},ownerDocument:{defaultView:{getComputedStyle:()=>({borderTopLeftRadius:'0px'})}}};
  const r=c.theatreBox(v);return [r.left,r.top,r.left+r.width,r.top+r.height];
}
const video=box(600,221,1332,633);
assert.deepEqual(lit(video,box(615,231,650,261)),[600,221,1332,633]);          // on the video
assert.deepEqual(lit(video,box(11,74,46,104)),[600,221,1332,633]);             // far off: Reddit, 2026-12-22
assert.deepEqual(lit(video,box(615,190,650,216)),[600,190,1332,633]);          // just above it: lit too
assert.deepEqual(lit(video,box(400,150,435,180),box(390,140,1400,700)),[390,140,1400,700]); // on YouTube's wider player
console.log('Theatre area passed');

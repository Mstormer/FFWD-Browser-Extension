const vm=require("vm"),assert=require("assert/strict"),fs=require("fs");
const script=fs.readFileSync("playing.js","utf8");
const link="https://example.org/video.mp4?a=1&b=2";
const page="https://example.org/reel/123";
function video(currentSrc,paused=false,left=0){
  return {currentSrc,paused,matches:()=>false,getRootNode:()=>({}),getBoundingClientRect:()=>({left,right:left+300,top:0,bottom:300})};
}
function select(...videos){
  const shadowRoot={querySelectorAll:s=>s==="video"?videos:[]};
  return vm.runInNewContext(script,{URL,location:{href:page},innerWidth:500,innerHeight:500,document:{querySelectorAll:s=>s==="*"?[{shadowRoot}]:[]}});
}
assert.equal(select(video(page,true),video(link)).url,link);
assert.equal(select(video("blob:abc")).url,page);
assert.equal(select(video("file:///tmp/test")).url,page);
assert.equal(select(video(link,false,800)),null);
assert.equal(select(),null);
const post=video("blob:test");
post.parentElement={localName:"shreddit-post",getAttribute:()=>"/comments/123"};
assert.equal(select(post).url,"https://example.org/comments/123");
console.log("Player selection passed");

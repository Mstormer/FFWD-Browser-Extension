const vm=require("vm"),assert=require("assert/strict"),fs=require("fs");
const script=fs.readFileSync("playing.js","utf8");
const link="https://example.org/video.mp4?a=1&b=2";
const page="https://example.org/reel/123";
function video(currentSrc,paused=false,left=0){
  return {currentSrc,paused,matches:()=>false,getRootNode:()=>({}),getBoundingClientRect:()=>({left,right:left+300,top:0,bottom:300})};
}
let og=null,ogURL=null;
function select(...videos){
  const shadowRoot={querySelectorAll:s=>s==="video"?videos:[]};
  return vm.runInNewContext(script,{URL,location:{href:page},innerWidth:500,innerHeight:500,document:{title:" Page title ",querySelector:s=>s.includes("og:title")?og:s.includes("og:url")?ogURL:null,querySelectorAll:s=>s==="*"?[{shadowRoot}]:[]}});
}
assert.equal(select(video(page,true),video(link)).url,link);
assert.equal(select(video("blob:abc")).url,page);
assert.equal(select(video("file:///tmp/test")).url,page);
assert.equal(select(video(link,false,800)),null);
assert.equal(select(),null);
const post=video("blob:test");
post.parentElement={localName:"shreddit-post",getAttribute:()=>"/comments/123"};
assert.equal(select(post).url,"https://example.org/comments/123");
assert.equal(select(video(link)).title,"Page title");
og={content:"The video's own title"};
assert.equal(select(video(link)).title,"Page title","og:title without its address isn't trusted");
ogURL={content:page}; assert.equal(select(video(link)).title,"The video's own title");
ogURL={content:"https://example.org/reel/999"}; assert.equal(select(video(link)).title,"Page title","og:title left over from another video");
og=null;
console.log("Player selection passed");

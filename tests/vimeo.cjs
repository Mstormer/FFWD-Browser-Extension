// Open in FFWD on Vimeo: which address is sent, and when the page's own is sent instead.
const vm=require('vm'),fs=require('fs'),assert=require('assert/strict');
const playing=fs.readFileSync('playing.js','utf8'),handoff=fs.readFileSync('handoff.js','utf8');
const cdn='https://vod-adaptive-ak.vimeocdn.com/exp=1~hmac=a/',A=cdn+'a/v2/playlist/av/primary/playlist.m3u8?x=1',B=cdn+'b/v2/playlist/av/primary/playlist.m3u8?x=1',D=cdn+'d/v2/playlist/drm/cenc/playlist.mpd',M=cdn+'a/v2/playlist/av/1/media.m3u8';
function scan({host='vimeo.com',loaded=[],scripts=[],src='blob:x',keys=null,duration=10}){
  const v={currentSrc:src,mediaKeys:keys,duration,paused:false,matches:()=>false,getRootNode:()=>({}),getBoundingClientRect:()=>({left:0,right:300,top:0,bottom:200})};
  return vm.runInNewContext(playing,{URL,location:{href:`https://${host}/1`},innerWidth:500,innerHeight:500,performance:{getEntriesByType:()=>loaded.map(name=>({name}))},
    document:{title:'T',scripts:scripts.map(textContent=>({textContent})),querySelector:()=>null,querySelectorAll:s=>s==='video'?[v]:[]}});
}
const streams=o=>[...scan(o).streams];
assert.deepEqual(streams({loaded:[A,M,B]}),[B,A]);                       // newest first, no children
assert.deepEqual(streams({loaded:[A,D]}),[]);                            // now on a protected video
assert.deepEqual(streams({loaded:[A],keys:{}}),[]);
assert.deepEqual(streams({host:'example.org',loaded:[A]}),[]);
assert.deepEqual(streams({loaded:['https://evil.org/playlist/av/playlist.m3u8']}),[]);
assert.deepEqual(streams({host:'player.vimeo.com',scripts:['window.playerConfig = {"url":'+JSON.stringify(A).replace(/&/g,'\\u0026')+'}']}),[A]);
const drm=scan({src:cdn+'d/v2/playlist/drm/fps/playlist.m3u8'});assert.equal(drm.direct,false);assert.equal(drm.url,'https://vimeo.com/1');
(async()=>{
  const master=n=>`#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\n${n}.m3u8\n`,media=(s,x='')=>`#EXTM3U\n${x}#EXTINF:6.0,\na\n#EXTINF:${s-6},\nb\n#EXT-X-ENDLIST\n`;
  async function sent(item,files){
    const out=[],pages=[],api={scripting:{executeScript:async()=>[{result:item}]},tabs:{query:async()=>[{id:1}]},runtime:{sendNativeMessage:async(h,m)=>{out.push(m.url);pages.push(m.page);return{ok:true}}}};
    const fetch=async(u,o)=>{assert.equal(o.credentials,'omit');const t=files[u];return{ok:t!=null,text:async()=>t}};
    const c=vm.createContext({chrome:api,URL,fetch,AbortController,setTimeout,clearTimeout});vm.runInContext(handoff,c);
    await c.openFFWD();assert.equal(out.length,1);
    assert.deepEqual(pages,[out[0]===page?undefined:page]);   // the page address goes along only with a stream
    return out;
  }
  const page='https://vimeo.com/1',item=(streams,length)=>({url:page,score:1,direct:false,time:3,streams,length});
  const u=n=>new URL(n+'.m3u8',A).href,ub=n=>new URL(n+'.m3u8',B).href;
  assert.equal((await sent(item([A],10),{[A]:master('m'),[u('m')]:media(10)}))[0],A);
  assert.equal((await sent(item([B,A],10),{[B]:master('n'),[ub('n')]:media(50),[A]:master('m'),[u('m')]:media(10)}))[0],A);  // B is another video
  assert.equal((await sent(item([A],10),{}))[0],page);                                                                       // expired or refused
  assert.equal((await sent(item([A],10),{[A]:master('m'),[u('m')]:media(10,'#EXT-X-KEY:METHOD=SAMPLE-AES,URI="skd://x"\n')}))[0],page);
  assert.equal((await sent(item([A],10),{[A]:master('m'),[u('m')]:media(10).replace('#EXT-X-ENDLIST','')}))[0],page);         // live
  assert.equal((await sent(item([],10),{}))[0],page);
  console.log('Vimeo handoff passed');
})().catch(e=>{console.error(e);process.exit(1)});

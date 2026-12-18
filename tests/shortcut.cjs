const vm=require("vm"),fs=require("fs"),assert=require("assert/strict");
(async()=>{
  for(const mv of [2,3]){
    const sent=[];
    let press;
    const video={url:"https://example.org/test.mp4",score:123,direct:true};
    const api={tabs:{query:async()=>[{id:1}],executeScript:async()=>[video]},
      commands:{onCommand:{addListener:f=>press=f}},
      runtime:{sendNativeMessage:async(h,m)=>{sent.push(m.url);return {ok:true}}},
      browserAction:{setTitle(){},setBadgeText(){},setIcon(){}},
      storage:{sync:{get:(d,f)=>f(d)},onChanged:{addListener(){}}}};
    let message;
    api.runtime.onMessage={addListener:f=>message=f};
    if(mv===3) api.scripting={executeScript:async()=>[{result:video}]};
    const ctx=vm.createContext({chrome:api,...(mv===2?{browser:api}:{}),URL,setTimeout(){}});
    for(const file of ["handoff.js","background.js"])vm.runInContext(fs.readFileSync(file,"utf8"),ctx);
    await press("other");assert.equal(sent.length,0);
    await press("open-ffwd");await ctx.openFFWD();
    assert.deepEqual(sent,[video.url,video.url]);
    // A double-click on the overlay opens the tab it came from, and only once in two seconds.
    message({ffwdOpen:true},{tab:{id:7}});message({ffwdOpen:true},{tab:{id:7}});await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
    assert.deepEqual(sent,[video.url,video.url,video.url]);
    console.log("MV"+mv+" shortcut and popup passed");
  }
})();

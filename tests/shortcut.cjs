const vm=require("vm"),fs=require("fs"),assert=require("assert/strict");
(async()=>{
  for(const mv of [2,3]){
    const sent=[];
    let press;
    const video={url:"https://example.org/test.mp4",score:123,direct:true};
    const api={tabs:{query:async()=>[{id:1}],executeScript:async()=>[video]},
      commands:{onCommand:{addListener:f=>press=f}},
      runtime:{sendNativeMessage:async(h,m)=>{sent.push(m.url);return {ok:true}}},
      browserAction:{setTitle(){},setBadgeText(){}}};
    if(mv===3) api.scripting={executeScript:async()=>[{result:video}]};
    const ctx=vm.createContext({chrome:api,...(mv===2?{browser:api}:{}),URL,setTimeout(){}});
    for(const file of ["handoff.js","background.js"])vm.runInContext(fs.readFileSync(file,"utf8"),ctx);
    await press("other");assert.equal(sent.length,0);
    await press("open-ffwd");await ctx.openFFWD();
    assert.deepEqual(sent,[video.url,video.url]);
    console.log("MV"+mv+" shortcut and popup passed");
  }
})();

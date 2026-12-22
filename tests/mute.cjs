// M mutes and unmutes: who gets the default key, and what one press does to the videos in a page.
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const src=fs.readFileSync('inject.js','utf8');
const fn=n=>{const i=src.indexOf('function '+n+'(');assert(i>=0,n);return src.slice(i,src.indexOf('\n}\n',i)+2);};
const c=vm.createContext({tc:{},theatreVideo:()=>null,swipeNote(){}});
vm.runInContext(['ensureBindings','muteChange','setMuted'].map(fn).join('\n'),c);
const muteKeys=(list,display)=>{list=structuredClone(list);c.ensureBindings(list,display);return list.filter(x=>x.action==='muted').map(x=>[x.key,x.force]);};
assert.deepEqual(muteKeys([]),[[77,'true']]);                                                     // new user
assert.deepEqual(muteKeys([{action:'slower',key:65},{action:'faster',key:83}]),[[77,'true']]);    // saved before 0.6.3
assert.deepEqual(muteKeys([{action:'mark',key:77}]),[]);                                          // M already used
assert.deepEqual(muteKeys([],77),[]);                                                             // M shows the controller (old setting)
assert.deepEqual(muteKeys([{action:'pip',key:77,alt:true}]),[[77,'true']]);                       // Option-M is another key
assert.deepEqual(muteKeys([{action:'muted',key:75,force:false}]),[[75,false]]);                   // own mute key stays
assert.deepEqual(muteKeys([{action:'muted',key:null,force:'true'}]),[[null,'true']]);             // cleared in Settings stays off
function press(...videos){c.tc.mediaElements=videos;const m=c.muteChange();videos.forEach(v=>c.setMuted(v,m));return videos.map(v=>v.muted);}
const v=(muted,paused=false)=>({localName:'video',muted,paused});
let main=v(false),ad=v(true);c.theatreVideo=()=>main;
assert.deepEqual(press(main,ad),[true,true]);
assert.deepEqual(press(main,ad),[false,true]);      // the advert stays silent
let other=v(false);assert.deepEqual(press(main,other),[true,true]);
c.theatreVideo=()=>null;let a=v(false);assert.deepEqual(press(v(true,true),a),[true,true]); // nothing visible: the one playing decides
console.log('Mute key passed');

async function openFFWD(fromTab) {
    try {
      // The tab that asked (a double-click on its overlay), or else the one in front (the keyboard shortcut).
      const [tab]=fromTab ? [fromTab] : await (globalThis.browser || chrome).tabs.query({active:true,currentWindow:true});
      const rows=chrome.scripting
        ? (await chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},files:["playing.js"]})).map(x=>x.result)
        : await browser.tabs.executeScript(tab.id,{file:"playing.js",allFrames:true});
      const item=rows.filter(x=>x?.url).sort((a,b)=>b.score-a.score)[0];
      if (!item) { return "No visible video found. Start playback and try again."; return; }
      const stream=item.streams?.length ? await playableStream(item.streams,item.length) : null;
      const url=new URL(stream || item.url);
      if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw Error();
      try {
        const host="com.amplifyinteractions.ffwd";
        const message={url:url.href,time:Math.max(0,Math.floor((item.time||0)*1000)/1000),rate:Math.round((item.rate||1)*100)/100,title:Array.from(String(item.title||tab.title||"")).slice(0,300).join(""),
          // A stream's address expires, so FFWD also gets the page it came from (an embedded player's own page), to find it again.
          ...(stream ? {page:item.url} : {})};   // FFWD plays on at the browser's speed
        const reply=typeof browser!=="undefined" && browser.runtime.sendNativeMessage
          ? await browser.runtime.sendNativeMessage(host,message)
          : await chrome.runtime.sendNativeMessage(host,message);
        if (!reply?.ok) return "Could not open FFWD. Check that the Mac app is installed.";
        await pauseIn(tab.id,item.score,item.direct?item.url:"");
        return item.direct || stream?"Continuing in FFWD.":"Sent page to FFWD. Playback may require yt-dlp.";
      } catch (e) {
        // FFWD isn't installed (no native host registered): open the download page instead.
        if (/not found|no such native application|not registered/i.test(String(e?.message||e))) {
          await (globalThis.browser || chrome).tabs.create({url:"https://amplifyinteractions.com/ffwd/"});
          return "FFWD for Mac isn't installed. Opened the download page.";
        }
        return "FFWD bridge unavailable. Check the Mac helper installation.";
      }
    } catch { return "Cannot inspect this tab. Check site access and try again."; }
}

// The first of a player's HLS addresses that FFWD can play and that is the video on screen: it opens without the browser's
// cookies, is not protected, and is as long as the video (length in seconds, 0 when the player hasn't said yet, which only
// the newest address is trusted for). Null sends the page's address instead. Asked here, not in the page, whose rules
// could refuse it; no more than four seconds in all.
async function playableStream(urls,length) {
  const stop=new AbortController(), timer=setTimeout(()=>stop.abort(),4000);
  const read=async u=>{
    const r=await fetch(u,{credentials:"omit",cache:"no-store",signal:stop.signal});
    const t=r.ok ? await r.text() : "";
    if (!t.startsWith("#EXTM3U") || /^#EXT-X-(SESSION-)?KEY:(?!METHOD=NONE)/m.test(t)) throw Error();
    return t;
  };
  try {
    for (const u of length ? urls : urls.slice(0,1)) try {
      const lines=(await read(u)).split(/\r?\n/), i=lines.findIndex(l=>l.startsWith("#EXT-X-STREAM-INF"));
      const child=i<0 ? null : lines.slice(i+1).find(l=>l && !l.startsWith("#"));
      if (!child) continue;
      const media=await read(new URL(child,u).href);
      if (!media.includes("#EXT-X-ENDLIST")) continue;   // live
      const total=[...media.matchAll(/^#EXTINF:([\d.]+)/gm)].reduce((s,m)=>s+Number(m[1]),0);
      if (!length || Math.abs(total-length)<2) return u;
    } catch { if (stop.signal.aborted) return null; }
    return null;
  } finally { clearTimeout(timer); }
}

// Pause the handed-over video in the browser once FFWD has it (every frame checks whether its own pick is the one sent;
// pause.js finds it again if the page dropped the scan's note).
async function pauseIn(tabId,score,src) {
  const code=`globalThis.__FFWD_BEST=${JSON.stringify(score)};globalThis.__FFWD_SRC=${JSON.stringify(src)};`;
  try {
    if (chrome.scripting) {
      await chrome.scripting.executeScript({target:{tabId,allFrames:true},func:(s,u)=>{globalThis.__FFWD_BEST=s;globalThis.__FFWD_SRC=u;},args:[score,src]});
      await chrome.scripting.executeScript({target:{tabId,allFrames:true},files:["pause.js"]});
    } else {
      await browser.tabs.executeScript(tabId,{code,allFrames:true});
      await browser.tabs.executeScript(tabId,{file:"pause.js",allFrames:true});
    }
  } catch {}
}

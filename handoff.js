async function openFFWD(fromTab) {
    try {
      // The tab that asked (a double-click on its overlay), or else the one in front (the keyboard shortcut).
      const [tab]=fromTab ? [fromTab] : await (globalThis.browser || chrome).tabs.query({active:true,currentWindow:true});
      const rows=chrome.scripting
        ? (await chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},files:["playing.js"]})).map(x=>x.result)
        : await browser.tabs.executeScript(tab.id,{file:"playing.js",allFrames:true});
      const item=rows.filter(x=>x?.url).sort((a,b)=>b.score-a.score)[0];
      if (!item) { return "No visible video found. Start playback and try again."; return; }
      const url=new URL(item.url);
      if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw Error();
      try {
        const host="com.amplifyinteractions.ffwd";
        const message={url:url.href,time:Math.max(0,Math.floor((item.time||0)*1000)/1000)};
        const reply=typeof browser!=="undefined" && browser.runtime.sendNativeMessage
          ? await browser.runtime.sendNativeMessage(host,message)
          : await chrome.runtime.sendNativeMessage(host,message);
        if (!reply?.ok) return "Could not open FFWD. Check that the Mac app is installed.";
        await pauseIn(tab.id,item.score);
        return item.direct?"Continuing in FFWD.":"Sent page to FFWD. Playback may require yt-dlp.";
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

// Pause the handed-over video in the browser (every frame checks whether its own pick is the one sent).
async function pauseIn(tabId,score) {
  const code=`globalThis.__FFWD_BEST=${JSON.stringify(score)};`;
  try {
    if (chrome.scripting) {
      await chrome.scripting.executeScript({target:{tabId,allFrames:true},func:s=>{globalThis.__FFWD_BEST=s;},args:[score]});
      await chrome.scripting.executeScript({target:{tabId,allFrames:true},files:["pause.js"]});
    } else {
      await browser.tabs.executeScript(tabId,{code,allFrames:true});
      await browser.tabs.executeScript(tabId,{file:"pause.js",allFrames:true});
    }
  } catch {}
}

async function openFFWD() {
    try {
      const [tab]=await (globalThis.browser || chrome).tabs.query({active:true,currentWindow:true});
      const rows=chrome.scripting
        ? (await chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},files:["playing.js"]})).map(x=>x.result)
        : await browser.tabs.executeScript(tab.id,{file:"playing.js",allFrames:true});
      const item=rows.filter(x=>x?.url).sort((a,b)=>b.score-a.score)[0];
      if (!item) { return "No visible video found. Start playback and try again."; return; }
      const url=new URL(item.url);
      if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw Error();
      try {
        const host="com.amplifyinteractions.ffwd";
        const message={url:url.href};
        const reply=typeof browser!=="undefined" && browser.runtime.sendNativeMessage
          ? await browser.runtime.sendNativeMessage(host,message)
          : await chrome.runtime.sendNativeMessage(host,message);
        return reply?.ok ? (item.direct?"Sent video to FFWD.":"Sent page to FFWD. Playback may require yt-dlp.") : "Could not open FFWD. Check that the Mac app is installed.";
      } catch {
        return "FFWD bridge unavailable. Check the Mac helper installation.";
      }
    } catch { return "Cannot inspect this tab. Check site access and try again."; }
}

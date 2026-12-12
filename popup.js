document.addEventListener("DOMContentLoaded", function () {
  document.querySelector("#config").addEventListener("click", function () {
    window.open(chrome.runtime.getURL("options.html"));
  });

  document.querySelector("#about").addEventListener("click", function () {
    window.open("https://github.com/Mstormer/FFWD");
  });

  document.querySelector("#feedback").addEventListener("click", function () {
    window.open("https://github.com/Mstormer/FFWD-Browser-Extension");
  });

  document.querySelector("#enable").addEventListener("click", function () {
    toggleEnabled(true, settingsSavedReloadMessage);
  });

  document.querySelector("#disable").addEventListener("click", function () {
    toggleEnabled(false, settingsSavedReloadMessage);
  });

  chrome.storage.sync.get({ enabled: true }, function (storage) {
    toggleEnabledUI(storage.enabled);
  });

  function toggleEnabled(enabled, callback) {
    chrome.storage.sync.set(
      {
        enabled: enabled
      },
      function () {
        toggleEnabledUI(enabled);
        if (callback) callback(enabled);
      }
    );
  }

  function toggleEnabledUI(enabled) {
    document.querySelector("#enable").classList.toggle("hide", enabled);
    document.querySelector("#disable").classList.toggle("hide", !enabled);

    const suffix = `${enabled ? "" : "_disabled"}.png`;
    (chrome.action || chrome.browserAction).setIcon({
      path: {
        "19": "icons/icon19" + suffix,
        "38": "icons/icon38" + suffix,
        "48": "icons/icon48" + suffix
      }
    });
  }

  function settingsSavedReloadMessage(enabled) {
    setStatusMessage(
      `${enabled ? "Enabled" : "Disabled"}. Reload page to see changes`
    );
  }

  function setStatusMessage(str) {
    const status_element = document.querySelector("#status");
    status_element.classList.toggle("hide", false);
    status_element.innerText = str;
  }
});

document.addEventListener("DOMContentLoaded", () => {
  const send=document.querySelector("#send");
  const result=document.querySelector("#result");
  send.onclick=async () => {
    send.disabled=true;
    result.textContent="Finding video…";
    try {
      const [tab]=await (globalThis.browser || chrome).tabs.query({active:true,currentWindow:true});
      const rows=chrome.scripting
        ? (await chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},files:["playing.js"]})).map(x=>x.result)
        : await browser.tabs.executeScript(tab.id,{file:"playing.js",allFrames:true});
      const item=rows.filter(x=>x?.url).sort((a,b)=>b.score-a.score)[0];
      if (!item) { result.textContent="No visible video found. Start playback and try again."; return; }
      const url=new URL(item.url);
      if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw Error();
      try {
        const host="com.amplifyinteractions.ffwd";
        const message={url:url.href};
        const reply=typeof browser!=="undefined" && browser.runtime.sendNativeMessage
          ? await browser.runtime.sendNativeMessage(host,message)
          : await chrome.runtime.sendNativeMessage(host,message);
        result.textContent=reply?.ok ? (item.direct?"Sent video to FFWD.":"Sent page to FFWD. Playback may require yt-dlp.") : "Could not open FFWD. Check that the Mac app is installed.";
      } catch {
        result.textContent="FFWD bridge unavailable. Check the Mac helper installation.";
      }
    } catch { result.textContent="Cannot inspect this tab. Check site access and try again."; }
    finally { send.disabled=false; }
  };
});

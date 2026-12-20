document.addEventListener("DOMContentLoaded", function () {
  for (const id of ["#config", "#gear"])
    document.querySelector(id).addEventListener("click", function () {
      window.open(chrome.runtime.getURL("options.html"));
    });

  document.querySelector("#version").textContent = "v" + chrome.runtime.getManifest().version;

  document.querySelector("#about").addEventListener("click", function () {
    window.open("https://amplifyinteractions.com/ffwd/");
  });

  document.querySelector("#feedback").addEventListener("click", function () {
    window.open("https://github.com/Mstormer/FFWD");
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
      `${enabled ? "Enabled" : "Disabled"}. Reload the page to apply.`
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
    try { result.textContent=await openFFWD(); }
    finally { send.disabled=false; }
  };
});

// the shortcut beside the button, as keycaps (same as the settings page)
(globalThis.browser?.commands?.getAll ? browser.commands.getAll() : new Promise((r) => chrome.commands?.getAll ? chrome.commands.getAll(r) : r([])))
  .then((cmds) => {
    const c = (cmds || []).find((x) => x.shortcut), box = document.getElementById("sendKey");
    if (c && box) box.replaceChildren(...c.shortcut.split("+").map((k) => Object.assign(document.createElement("kbd"), { textContent: k })));
  }).catch(() => {});

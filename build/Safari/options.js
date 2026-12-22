var regStrip = /^[\r\t\f\v ]+|[\r\t\f\v ]+$/gm;

var tcDefaults = {
  displayKeyCode: 86, // default: V
  rememberSpeed: false, // default: false
  audioBoolean: true, // default: true (audio players are controlled too)
  startHidden: false, // default: false
  forceLastSavedSpeed: false, //default: false
  enabled: true, // default enabled
  controllerOpacity: 0.4, // default: 0.4
  dragStep: 0.2,
  theatreOverride: false,
  resumePlayback: true,
  overlayX: 0,
  overlayY: 0,
  pipControls: false,
  swipeSeek: true,
  swipeVolume: true,
  swipeKeepScroll: false,
  swipeReverse: false,
  ambientFps: 10,
  showTimeLeft: true, // so Restore defaults brings back a time left line folded away with a click on the mark
  swapTimeLeft: false, // and puts the speed back in its place after an Option-click swapped it with the time left
  keyBindings: [
    { action: "display", key: 86, value: 0, force: false, predefined: true }, // V
    { action: "slower", key: 65, value: 0.1, force: false, predefined: true }, // A
    { action: "faster", key: 83, value: 0.2, force: false, predefined: true }, // S
    { action: "rewind", key: 90, value: 10, force: false, predefined: true }, // Z
    { action: "advance", key: 88, value: 10, force: false, predefined: true }, // X
    { action: "reset", key: 68, value: 1, force: false, predefined: true }, // D, as in the FFWD app
    { action: "fast", key: 82, value: 2, force: false, predefined: true }, // R, as in the FFWD app
    { action: "muted", key: 77, value: 0, force: "true", predefined: true }, // M
    { action: "theatre", key: 84, value: 0, force: false, predefined: true }, // T
    { action: "ambient", key: 192, value: 0, force: false, predefined: true }, // `
    { action: "pip", key: 80, value: 0, force: false, predefined: true, alt: true }, // Option-P
    { action: "frameBack", key: 188, value: 0, force: "true", predefined: true }, // ,
    { action: "frameForward", key: 190, value: 0, force: "true", predefined: true } // .
  ],
  blacklist: "teams.microsoft.com".replace(regStrip, "")
};

var keyBindings = [];

var keyCodeAliases = {
  0: "null",
  null: "null",
  undefined: "null",
  32: "Space",
  37: "Left",
  38: "Up",
  39: "Right",
  40: "Down",
  96: "Num 0",
  97: "Num 1",
  98: "Num 2",
  99: "Num 3",
  100: "Num 4",
  101: "Num 5",
  102: "Num 6",
  103: "Num 7",
  104: "Num 8",
  105: "Num 9",
  106: "Num *",
  107: "Num +",
  109: "Num -",
  110: "Num .",
  111: "Num /",
  112: "F1",
  113: "F2",
  114: "F3",
  115: "F4",
  116: "F5",
  117: "F6",
  118: "F7",
  119: "F8",
  120: "F9",
  121: "F10",
  122: "F11",
  123: "F12",
  186: ";",
  188: ",",
  189: "-",
  187: "+",
  190: ".",
  191: "/",
  192: "`",
  219: "[",
  220: "\\",
  221: "]",
  222: "'",
  59:  ";",
  61:  "+",
  173: "-",
};

// A shortcut as shown in its field: Option (Alt) first when it is part of it.
function keyLabel(keyCode, alt) {
  if (keyCode == null) return ""; // no key set for this action
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  return (alt ? (mac ? "\u2325" : "Alt+") : "") + (keyCodeAliases[keyCode] || String.fromCharCode(keyCode));
}
function recordKeyPress(e) {
  if (e.keyCode === 9) return; // Tab moves on to the next field
  if (e.keyCode === 18) return; // Option on its own: wait for the key
  if (e.metaKey || e.ctrlKey) return; // leave the browser's own shortcuts alone
  if (e.keyCode === 8 || e.keyCode === 27) {
    // Backspace or Escape: no key for this action, so the old one is not saved again
    e.target.keyCode = null;
    e.target.withOption = false;
    e.target.value = "";
  } else {
    // With Option held a Mac types another character, so letters and digits are read from their place on the keyboard.
    const place = e.altKey && /^(?:Key([A-Z])|Digit(\d))$/.exec(e.code || "");
    const keyCode = place ? (place[1] || place[2]).charCodeAt(0)
      : (e.keyCode >= 48 && e.keyCode <= 57) || // Numbers 0-9
        (e.keyCode >= 65 && e.keyCode <= 90) || // Letters A-Z
        keyCodeAliases[e.keyCode] // Other character keys
      ? e.keyCode : null;
    if (keyCode != null) {
      // Option with any key is kept, since the page matches Option shortcuts for every key.
      e.target.keyCode = keyCode;
      e.target.withOption = e.altKey;
      e.target.value = keyLabel(keyCode, e.altKey);
    }
  }
  // Nothing typed reaches the field, so it always shows the key that will be saved.
  e.preventDefault();
  e.stopPropagation();
}

function inputFilterNumbersOnly(e) {
  var char = String.fromCharCode(e.keyCode);
  if (!/[\d\.]$/.test(char) || !/^\d+(\.\d*)?$/.test(e.target.value + char)) {
    e.preventDefault();
    e.stopPropagation();
  }
}

function inputFocus(e) {
  e.target.value = "";
}

function inputBlur(e) {
  e.target.value = keyLabel(e.target.keyCode, e.target.withOption);
}

function updateCustomShortcutInputText(inputItem, keyCode, alt) {
  inputItem.value = keyLabel(keyCode, alt);
  inputItem.keyCode = keyCode;
  inputItem.withOption = !!alt;
}

// List of custom actions for which customValue should be disabled
var customActionsNoValues = ["pause", "muted", "mark", "jump", "display", "theatre", "ambient", "pip", "frameBack", "frameForward"];

// Names a row's fields after its action, so a screen reader says which shortcut each one is for.
function labelRow(row) {
  const select = row.querySelector(".customDo"), name = select.selectedOptions[0]?.text || "Shortcut";
  select.setAttribute("aria-label", "Action");
  row.querySelector(".customKey").setAttribute("aria-label", name + " key");
  row.querySelector(".customValue").setAttribute("aria-label", name + " value");
}

function add_shortcut() {
  var div = document.createElement("div");
  div.setAttribute("class", "row customs");
  div.append(document.getElementById("shortcutTemplate").content.cloneNode(true));
  var customs_element = document.getElementById("customs");
  customs_element.insertBefore(
    div,
    customs_element.children[customs_element.childElementCount - 1]
  );
  labelRow(div);
  return div;
}

// Puts a saved shortcut into its row.
function fillRow(row, item) {
  if (!item.predefined) row.querySelector(".customDo").value = item.action;
  const value = row.querySelector(".customValue");
  if (customActionsNoValues.includes(item.action)) value.disabled = true;
  updateCustomShortcutInputText(row.querySelector(".customKey"), item.key, item.alt);
  value.value = item.value;
  row.querySelector(".customForce").checked = String(item.force) === "true";
  labelRow(row);
}

function createKeyBindings(item) {
  const action = item.querySelector(".customDo").value;
  const key = item.querySelector(".customKey").keyCode;
  const value = Number(item.querySelector(".customValue").value);
  const force = String(!!item.querySelector(".customForce")?.checked);
  const predefined = !!item.id;

  keyBindings.push({
    action: action,
    key: key,
    value: value,
    force: force,
    predefined: predefined,
    ...(item.querySelector(".customKey").withOption ? { alt: true } : {})
  });
}

// Validates settings before saving
function validate() {
  var valid = true;
  var status = document.getElementById("status");
  document
    .getElementById("blacklist")
    .value.split("\n")
    .forEach((match) => {
      match = match.replace(regStrip, "");
      if (match.startsWith("/")) {
        try {
          // The same reading as the page's: /pattern/flags, or a bare pattern that only starts with a slash.
          const m = /^\/(.*)\/([gimsuy]*)$/.exec(match);
          var regexp = m ? new RegExp(m[1], m[2].replace(/g/g, "")) : new RegExp(match);
        } catch (err) {
          status.textContent =
            "Invalid site pattern: " + match + ". Not saved.";
          valid = false;
          return;
        }
      }
    });
  // A speed step, seconds or a speed of 0 would make the key do nothing (or stop the video).
  // Reset always goes to 1x, so its value is not used.
  document.querySelectorAll(".customs:not(.head)").forEach((row) => {
    const action = row.querySelector(".customDo").value, field = row.querySelector(".customValue");
    if (!valid || field.disabled || action === "reset" || customActionsNoValues.includes(action)) return;
    const n = Number(field.value);
    if (!(Number.isFinite(n) && n > 0)) {
      status.textContent = "Enter a value above 0 for " + row.querySelector(".customDo").selectedOptions[0].text + ". Not saved.";
      valid = false;
    }
  });
  return valid;
}

// Where the speed overlay sits on a video: a chip dragged around a small picture of a player.
var overlayPos = { x: 0, y: 0 };
function setOverlayPos(x, y) {
  overlayPos = { x: Math.min(1, Math.max(0, Number(x) || 0)), y: Math.min(1, Math.max(0, Number(y) || 0)) };
  const stage = document.getElementById("overlayStage"), chip = document.getElementById("overlayChip");
  if (!stage || !chip) return;
  // Kept a little off the edges, as the overlay is on a video.
  chip.style.left = 8 + overlayPos.x * (stage.clientWidth - chip.offsetWidth - 16) + "px";
  chip.style.top = 8 + overlayPos.y * (stage.clientHeight - chip.offsetHeight - 16) + "px";
  // Screen readers announce where it is as it moves.
  chip.setAttribute("aria-valuenow", Math.round(overlayPos.x * 100));
  chip.setAttribute("aria-valuetext", `${Math.round(overlayPos.x * 100)}% from left, ${Math.round(overlayPos.y * 100)}% from top`);
}
function initOverlayStage() {
  const stage = document.getElementById("overlayStage"), chip = document.getElementById("overlayChip");
  const to = (e, dx, dy) => {
    const s = stage.getBoundingClientRect(), w = s.width - chip.offsetWidth - 16, h = s.height - chip.offsetHeight - 16;
    const x = (e.clientX - s.left - dx - 8) / w, y = (e.clientY - s.top - dy - 8) / h;
    setOverlayPos(x, y);
  };
  stage.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const c = chip.getBoundingClientRect(), onChip = e.target === chip;
    // Pressing the chip keeps the grip where it was taken; pressing elsewhere brings the chip under the pointer.
    const dx = onChip ? e.clientX - c.left : c.width / 2, dy = onChip ? e.clientY - c.top : c.height / 2;
    to(e, dx, dy);
    stage.setPointerCapture(e.pointerId);
    stage.classList.add("dragging");
    const move = (ev) => to(ev, dx, dy);
    const up = () => { stage.classList.remove("dragging"); stage.removeEventListener("pointermove", move); stage.removeEventListener("pointerup", up); stage.removeEventListener("pointercancel", up); };
    stage.addEventListener("pointermove", move); stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
  });
  // Arrow keys nudge it, for those not using a pointer.
  chip.addEventListener("keydown", (e) => {
    const d = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05] }[e.key];
    if (!d) return;
    e.preventDefault();
    setOverlayPos(Math.round((overlayPos.x + d[0]) * 100) / 100, Math.round((overlayPos.y + d[1]) * 100) / 100);
  });
  window.addEventListener("resize", () => setOverlayPos(overlayPos.x, overlayPos.y));
}

// Saves options to chrome.storage
function save_options() {
  if (validate() === false) {
    return;
  }
  keyBindings = [];
  Array.from(document.querySelectorAll(".customs:not(.head)")).forEach((item) =>
    createKeyBindings(item)
  );

  var rememberSpeed = document.getElementById("rememberSpeed").checked;
  var forceLastSavedSpeed = document.getElementById("forceLastSavedSpeed").checked;
  var audioBoolean = document.getElementById("audioBoolean").checked;
  var enabled = document.getElementById("enabled").checked;
  var startHidden = document.getElementById("startHidden").checked;
  // A number from 0.05 to 1: text, 0 or 40 would leave the overlay fully opaque or invisible.
  var opacity = Number(document.getElementById("controllerOpacity").value);
  var controllerOpacity = Number.isFinite(opacity) && opacity > 0 ? Math.min(1, Math.max(0.05, opacity)) : 0.4;
  var dragStep = Number(document.getElementById("dragStep").value) || 0.2;
  var theatreOverride = document.getElementById("theatreOverride").checked;
  var ambientFps = Math.min(60, Math.max(1, Math.round(Number(document.getElementById("ambientFps").value)) || 10));
  var resumePlayback = document.getElementById("resumePlayback").checked;
  var blacklist = document.getElementById("blacklist").value;

  chrome.storage.sync.remove([
    "resetSpeed",
    "speedStep",
    "fastSpeed",
    "rewindTime",
    "advanceTime",
    "resetKeyCode",
    "slowerKeyCode",
    "fasterKeyCode",
    "rewindKeyCode",
    "advanceKeyCode",
    "fastKeyCode"
  ]);
  chrome.storage.sync.set(
    {
      rememberSpeed: rememberSpeed,
      forceLastSavedSpeed: forceLastSavedSpeed,
      audioBoolean: audioBoolean,
      enabled: enabled,
      startHidden: startHidden,
      controllerOpacity: controllerOpacity,
      dragStep: dragStep,
      theatreOverride: theatreOverride,
      ambientFps: ambientFps,
      resumePlayback: resumePlayback,
      overlayX: overlayPos.x,
      overlayY: overlayPos.y,
      pipControls: document.getElementById("pipControls").checked,
      swipeSeek: document.getElementById("swipeSeek").checked,
      swipeVolume: document.getElementById("swipeVolume").checked,
      swipeKeepScroll: document.getElementById("swipeKeepScroll").checked,
      swipeReverse: document.getElementById("swipeReverse").checked,
      keyBindings: keyBindings,
      blacklist: blacklist.replace(regStrip, "")
    },
    function () {
      // Update status to let user know options were saved.
      var status = document.getElementById("status");
      status.textContent = "Settings saved";
      setTimeout(function () {
        status.textContent = "";
      }, 1000);
    }
  );
}

// Restores options from chrome.storage
function restore_options() {
  chrome.storage.sync.get(tcDefaults, function (storage) {
    document.getElementById("rememberSpeed").checked = storage.rememberSpeed;
    document.getElementById("forceLastSavedSpeed").checked = storage.forceLastSavedSpeed;
    document.getElementById("audioBoolean").checked = storage.audioBoolean;
    document.getElementById("enabled").checked = storage.enabled;
    document.getElementById("startHidden").checked = storage.startHidden;
    document.getElementById("controllerOpacity").value =
      storage.controllerOpacity;
    document.getElementById("blacklist").value = storage.blacklist;
    document.getElementById("dragStep").value = storage.dragStep;
    document.getElementById("theatreOverride").checked = storage.theatreOverride;
    document.getElementById("ambientFps").value = storage.ambientFps;
    document.getElementById("resumePlayback").checked = storage.resumePlayback;
    setOverlayPos(storage.overlayX, storage.overlayY);
    for (const k of ["swipeSeek", "swipeVolume", "swipeKeepScroll", "swipeReverse", "pipControls"]) document.getElementById(k).checked = storage[k];
    // Shortcuts added after a user's list was first saved: put in with their default keys where missing.
    for (const action of ["frameBack", "frameForward", "pip", "theatre", "ambient"])
      if (!storage.keyBindings.some((x) => x.action == action))
        storage.keyBindings.push({ ...tcDefaults.keyBindings.find((d) => d.action === action) });

    // ensure that there is a "display" binding for upgrades from versions that had it as a separate binding
    if (storage.keyBindings.filter((x) => x.action == "display").length == 0) {
      storage.keyBindings.push({
        action: "display",
        value: 0,
        force: false,
        predefined: true
      });
    }

    // Mute has its own row since 0.6.3. A shortcut the user had added for it moves there; without one it is M, or no key
    // when M already does something else (as on pages, see ensureBindings in inject.js).
    if (!storage.keyBindings.some((x) => x.action == "muted" && x.predefined)) {
      const own = storage.keyBindings.find((x) => x.action == "muted");
      const taken = storage.keyBindings.some((x) => (x.key ?? (x.action == "display" ? storage.displayKeyCode : null)) === 77 && !x.alt);
      if (own) own.predefined = true;
      else storage.keyBindings.push({ ...tcDefaults.keyBindings.find((d) => d.action === "muted"), ...(taken ? { key: null } : {}) });
    }

    for (const item of storage.keyBindings) {
      if (item.action == "display" && typeof item.key === "undefined") {
        item.key = storage.displayKeyCode || tcDefaults.displayKeyCode; // V
      }
      // Predefined ones have their own row, as their value is needed for the overlay; others get a new row.
      fillRow(item.predefined ? document.getElementById(item.action) : add_shortcut(), item);
    }
  });
}

function restore_defaults() {
  chrome.storage.sync.set(tcDefaults, function () {
    restore_options();
    document
      .querySelectorAll(".removeParent")
      .forEach((button) => button.click()); // Remove added shortcuts
    // Update status to let user know options were saved.
    var status = document.getElementById("status");
    status.textContent = "Defaults restored";
    setTimeout(function () {
      status.textContent = "";
    }, 1000);
  });
}


document.addEventListener("DOMContentLoaded", function () {
  restore_options();

  document.getElementById("save").addEventListener("click", save_options);
  initOverlayStage();
  document.getElementById("add").addEventListener("click", add_shortcut);
  document
    .getElementById("restore")
    .addEventListener("click", restore_defaults);

  function eventCaller(event, className, funcName) {
    if (!event.target.classList || !event.target.classList.contains(className)) {
      return;
    }
    funcName(event);
  }

  document.addEventListener("keypress", (event) => {
    eventCaller(event, "customValue", inputFilterNumbersOnly);
  });
  // focusin and focusout, as focus and blur do not bubble up to the document.
  document.addEventListener("focusin", (event) => {
    eventCaller(event, "customKey", inputFocus);
  });
  document.addEventListener("focusout", (event) => {
    eventCaller(event, "customKey", inputBlur);
  });
  document.addEventListener("keydown", (event) => {
    eventCaller(event, "customKey", recordKeyPress);
  });
  document.addEventListener("click", (event) => {
    eventCaller(event, "removeParent", function () {
      event.target.parentNode.remove();
    });
  });
  document.addEventListener("change", (event) => {
    eventCaller(event, "customDo", function () {
      const row = event.target.closest(".row"), field = row.querySelector(".customValue");
      if (customActionsNoValues.includes(event.target.value)) {
        field.disabled = true;
        field.value = 0;
      } else {
        field.disabled = false;
        // Coming from an action without a value, start from the default one rather than 0, which would do nothing.
        if (!(Number(field.value) > 0)) field.value = tcDefaults.keyBindings.find((d) => d.action === event.target.value)?.value ?? "";
      }
      labelRow(row);
    });
  });
});

document.addEventListener("DOMContentLoaded", async () => {
  const api = globalThis.browser || chrome;
  if (!api.commands?.getAll) return;
  const cmd = (await api.commands.getAll()).find(c => c.name === "open-ffwd");
  const box = document.getElementById("ffwdKey"), keys = (cmd?.shortcut || "").split("+").filter(Boolean);
  box.replaceChildren(...(keys.length ? keys.map((k) => Object.assign(document.createElement("kbd"), { textContent: k })) : [Object.assign(document.createElement("span"), { className: "unset", textContent: "Not set" })]));
});

// Open the browser's own shortcut editor (extensions can't set their own keys).
document.addEventListener("DOMContentLoaded", () => {
  const api = globalThis.browser || chrome;
  document.getElementById("changeFfwdKey").addEventListener("click", () => {
    if (api.commands?.openShortcutSettings) return api.commands.openShortcutSettings(); // Firefox 137+
    if (navigator.userAgent.includes("Firefox")) return alert("Open Add-ons, click the gear and choose Manage Extension Shortcuts");
    // Safari has no page for extension shortcuts, and cannot open a chrome:// address.
    if (/Safari\//.test(navigator.userAgent) && !/Chrome|Chromium|Edg\//.test(navigator.userAgent)) return alert("Safari sets extension shortcuts itself; this one can't be changed in Safari.");
    Promise.resolve(api.tabs.create({ url: "chrome://extensions/shortcuts" })).catch(() => {});
  });
});


// Stats: time watched and time saved, from the per-day totals the extension keeps in this browser only.
function showStats() {
  chrome.storage.local.get({ stats: { days: {}, older: [0, 0] } }, (local) => {
    const st = local.stats || {}, days = st.days || {}, older = st.older || [0, 0];
    // Days are kept under local dates, so the cutoff is a local date too (today and the n - 1 days before it).
    const pad = (n) => String(n).padStart(2, "0");
    const dayKey = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    const since = (n) => dayKey(new Date(Date.now() - n * 864e5));
    const sum = (from) => Object.keys(days).filter((k) => !from || k > from).reduce((a, k) => [a[0] + days[k][0], a[1] + days[k][1]], [0, 0]);
    const text = (sec) => {
      sec = Math.max(0, sec);
      if (sec < 60) return Math.round(sec) + " s";
      const m = Math.round(sec / 60), h = Math.floor(m / 60);
      return h ? h + " h " + (m % 60) + " min" : m + " min";
    };
    const all = sum(null);
    const rows = { week: sum(since(7)), month: sum(since(30)), year: sum(since(365)), all: [all[0] + older[0], all[1] + older[1]] };
    for (const k in rows) {
      document.getElementById("watched-" + k).textContent = text(rows[k][0]);
      document.getElementById("saved-" + k).textContent = text(rows[k][1]);
    }
  });
}
document.addEventListener("DOMContentLoaded", () => {
  showStats();
  chrome.storage.onChanged.addListener((changes, area) => { if (area === "local" && changes.stats) showStats(); });
  // The overlay dragged on a video moves the preview here too (unless it is being dragged here right now).
  chrome.storage.onChanged.addListener((changes, area) => {
    const stage = document.getElementById("overlayStage");
    if (area !== "sync" || !(changes.overlayX || changes.overlayY) || (stage && stage.classList.contains("dragging"))) return;
    setOverlayPos(changes.overlayX ? changes.overlayX.newValue : overlayPos.x, changes.overlayY ? changes.overlayY.newValue : overlayPos.y);
  });
  document.getElementById("clearStats").addEventListener("click", () => {
    if (confirm("Clear the watch statistics? This can't be undone.")) chrome.storage.local.remove("stats", showStats);
  });
  document.getElementById("clearRemembered").addEventListener("click", () => {
    if (confirm("Forget the speeds remembered for each site and the places to resume videos from? This can't be undone."))
      chrome.storage.local.remove(["siteSpeeds", "resume"]);
  });
});

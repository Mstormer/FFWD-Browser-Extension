chrome.commands.onCommand.addListener(async command => {
  if (command !== "open-ffwd") return;
  const status = await openFFWD();
  const action = chrome.action || chrome.browserAction;
  action.setTitle({title: status});
  action.setBadgeText({text: /^(Sent |Continuing)/.test(status) ? "OK" : "!"});
  setTimeout(() => {
    action.setBadgeText({text: ""});
    action.setTitle({title: "FFWD"});
  }, 4000);
});

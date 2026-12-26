const launches = new Map();
async function start(tab) {
  try {
    if (!tab.id || !tab.url || !/^https?:/.test(tab.url)) throw Error();
    const origin = new URL(tab.url).origin;
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id, frameIds: [0] },
      world: "ISOLATED",
      files: ["content.js"],
    });
    if (!res.documentId || res.frameId !== 0 || res.result !== origin)
      throw Error();
    const review = await chrome.tabs.create({
      url: chrome.runtime.getURL("index.html?review"),
    });
    launches.set(review.id, {
      tabId: tab.id,
      documentId: res.documentId,
      origin,
    });
  } catch {
    await chrome.action.setBadgeText({ tabId: tab.id, text: "N/A" });
    await chrome.action.setTitle({
      tabId: tab.id,
      title: "Open an accessible HTTP or HTTPS page to review.",
    });
  }
}
chrome.action.onClicked.addListener(start);
chrome.tabs.onRemoved.addListener((id) => launches.delete(id));
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const tab = sender.tab?.id;
  if (
    message !== "claim" ||
    sender.id !== chrome.runtime.id ||
    sender.url !== chrome.runtime.getURL("index.html?review") ||
    sender.frameId !== 0 ||
    !launches.has(tab)
  )
    return;
  respond(launches.get(tab));
  launches.delete(tab);
});

let creating;

async function ensureOffscreen() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (contexts.length > 0) return;
  creating ??= chrome.offscreen
    .createDocument({
      url: 'offscreen.html',
      reasons: ['DOM_PARSER'],
      justification: 'Run the on-device Translator API, unavailable in service workers.',
    })
    .finally(() => (creating = undefined));
  await creating;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.to !== 'sw') return false;
  ensureOffscreen()
    .then(() => chrome.runtime.sendMessage({ ...message, to: 'offscreen' }))
    .then(sendResponse, (error) => sendResponse({ ok: false, error: String(error) }));
  return true;
});

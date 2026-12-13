const within = (promise, stage) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${stage} timed out`)), 20_000)),
  ]);

async function run({ sourceLanguage, targetLanguage, text }) {
  const report = {
    hasApi: 'Translator' in self,
    userActive: navigator.userActivation.isActive,
    hadActivation: navigator.userActivation.hasBeenActive,
  };
  try {
    const pair = { sourceLanguage, targetLanguage };
    report.availability = await within(Translator.availability(pair), 'availability');
    let start = performance.now();
    const translator = await within(Translator.create(pair), 'create');
    report.createMs = Math.round(performance.now() - start);
    start = performance.now();
    report.result = await within(translator.translate(text), 'translate');
    report.translateMs = Math.round(performance.now() - start);
    start = performance.now();
    await translator.translate('window');
    report.warmTranslateMs = Math.round(performance.now() - start);
    translator.destroy();
    return { ok: true, ...report };
  } catch (error) {
    return { ok: false, error: `${error.name}: ${error.message}`, ...report };
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.to !== 'offscreen') return false;
  void run(message).then(sendResponse);
  return true;
});

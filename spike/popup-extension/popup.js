// Every progress event is written to localStorage, which outlives the popup.
const log = (line) => {
  const lines = JSON.parse(localStorage.getItem('log') ?? '[]');
  lines.push(`${new Date().toISOString().slice(14, 23)} ${line}`);
  localStorage.setItem('log', JSON.stringify(lines));
};

window.start = async (targetLanguage) => {
  const pair = { sourceLanguage: 'en', targetLanguage };
  window.state = { progress: null, done: false, error: null };
  try {
    const translator = await Translator.create({
      ...pair,
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          window.state.progress = e.loaded;
        });
      },
    });
    translator.destroy();
    window.state.done = true;
    log(`${targetLanguage} done`);
  } catch (error) {
    window.state.error = `${error.name}: ${error.message}`;
  }
};

// Does preventDefault() on Escape keep the popup open?
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && window.holdEscape) event.preventDefault();
});

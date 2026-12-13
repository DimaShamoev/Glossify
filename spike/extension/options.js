const status = document.getElementById('status');

document.getElementById('download').addEventListener('click', async () => {
  const progress = [];
  try {
    const pair = { sourceLanguage: 'en', targetLanguage: 'es' };
    const before = await Translator.availability(pair);
    status.textContent = `starting (${before})`;
    const translator = await Translator.create({
      ...pair,
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          progress.push(e.loaded);
          status.textContent = `downloading ${Math.round(e.loaded * 100)}%`;
        });
      },
    });
    const result = await translator.translate('house');
    const after = await Translator.availability(pair);
    translator.destroy();
    status.textContent = `done ${JSON.stringify({ before, after, result, progressEvents: progress.length })}`;
  } catch (error) {
    status.textContent = `failed ${error.name}: ${error.message}`;
  }
});

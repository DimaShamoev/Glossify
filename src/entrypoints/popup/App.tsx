import { useEffect, useLayoutEffect } from 'react';
import { closestPair } from '../../lib/downloads/choices';
import type { Route } from '../../lib/router/stack';
import { rememberTheme } from './theme';
import { getTranslatorApi } from '../../lib/translator/api';
import { Router } from '../../ui/Router';
import { useLanguagePacks } from '../../ui/useLanguagePacks';
import { useSettings } from '../../ui/useSettings';
import { HighlightScreen } from './screens/Highlight';
import { Home } from './screens/Home';
import { Languages } from './screens/Languages';
import { Shortcuts } from './screens/Shortcuts';

const api = getTranslatorApi();

export function App() {
  const [settings, update] = useSettings();
  const packs = useLanguagePacks(api, settings);
  const supported = api !== undefined;

  const theme = settings?.theme;
  useLayoutEffect(() => {
    if (theme) rememberTheme(theme);
  }, [theme]);

  // Only downloaded pairs can be selected, so move off one that is not.
  useEffect(() => {
    if (!settings || !packs.checked) return;
    const next = closestPair(packs.ready, settings);
    if (next && (next.source !== settings.source || next.target !== settings.target)) {
      update({ source: next.source, target: next.target });
    }
  }, [settings, packs.checked, packs.ready, update]);

  if (!settings) return null;

  const screen = (route: Route) => {
    switch (route.name) {
      case 'home':
        return <Home settings={settings} update={update} packs={packs} supported={supported} />;
      case 'languages':
        return (
          <Languages
            initialSource={route.from ?? settings.source}
            packs={packs}
            supported={supported}
          />
        );
      case 'shortcuts':
        return <Shortcuts settings={settings} update={update} />;
      case 'highlight':
        return <HighlightScreen settings={settings} update={update} />;
    }
  };

  return <Router render={screen} />;
}

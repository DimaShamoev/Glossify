import { useCallback, useEffect, useState } from 'react';
import { parseSettings, type Settings } from '../lib/settings/schema';
import { loadSettings, updateSettings, watchSettings } from '../lib/settings/store';

export type UpdateSettings = (patch: Partial<Settings>) => void;

export function useSettings(): [Settings | null, UpdateSettings] {
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    void loadSettings().then(setSettings);
    return watchSettings(setSettings);
  }, []);

  const update = useCallback<UpdateSettings>((patch) => {
    // Apply at once, so sliders do not jump while storage catches up.
    setSettings((current) => current && parseSettings({ ...current, ...patch }));
    void updateSettings(patch);
  }, []);

  return [settings, update];
}

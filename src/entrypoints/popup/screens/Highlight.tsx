import { useState } from 'react';
import { BLACK, hexToHsl, highlightColors, hslToHex, isHexColor, WHITE } from '../../../lib/color';
import { MIN_OPACITY, type Settings } from '../../../lib/settings/schema';
import { SwitchRow } from '../../../ui/components';
import { Screen } from '../../../ui/Router';
import type { UpdateSettings } from '../../../ui/useSettings';

const PRESETS = [
  { name: 'Yellow', color: '#ffd54a' },
  { name: 'Green', color: '#7ee2a8' },
  { name: 'Blue', color: '#8ecbff' },
  { name: 'Pink', color: '#ff9ecb' },
  { name: 'Orange', color: '#ffb366' },
  { name: 'Violet', color: '#c3a6ff' },
] as const;

const PAGES = [
  { name: 'Light page', rgb: WHITE, background: '#ffffff', text: '#16181d' },
  { name: 'Dark page', rgb: BLACK, background: '#000000', text: '#e8eaf0' },
] as const;

function Slider(props: {
  readonly label: string;
  readonly value: number;
  readonly min?: number;
  readonly max: number;
  readonly unit: string;
  readonly onChange: (value: number) => void;
}) {
  return (
    <label className="field">
      <span className="muted">
        {props.label}: {props.value}
        {props.unit}
      </span>
      <input
        className="range"
        type="range"
        aria-label={props.label}
        min={props.min ?? 0}
        max={props.max}
        value={props.value}
        onChange={(event) => {
          props.onChange(Number(event.target.value));
        }}
      />
    </label>
  );
}

/**
 * The colour picker is built from sliders: the native one opens a separate
 * window, which can close the popup.
 */
export function HighlightScreen(props: {
  readonly settings: Settings;
  readonly update: UpdateSettings;
}) {
  const { settings, update } = props;
  const { color, opacity } = settings.highlight;
  // Kept separately: greys would otherwise lose their hue between slider moves.
  const [hsl, setHsl] = useState(() => hexToHsl(color));
  const [typed, setTyped] = useState<string | null>(null);

  const setColor = (next: string): void => {
    update({ highlight: { color: next, opacity } });
  };
  const pick = (next: string): void => {
    setHsl(hexToHsl(next));
    setColor(next);
  };
  const slide = (part: Partial<typeof hsl>): void => {
    const next = { ...hsl, ...part };
    setHsl(next);
    setColor(hslToHex(next));
  };

  return (
    <Screen title="Highlight">
      <div className="card flush">
        <SwitchRow
          label="Translate selected text"
          hint="Select words or sentences to translate them"
          checked={settings.selectionEnabled}
          onChange={(selectionEnabled) => {
            update({ selectionEnabled });
          }}
        />
      </div>

      <h2>Preview</h2>
      {PAGES.map((page) => {
        const colors = highlightColors(color, opacity, page.rgb);
        return (
          <p
            className="card sample"
            key={page.name}
            style={{ background: page.background, color: page.text }}
          >
            <span>
              {page.name}: the{' '}
              <mark style={{ background: colors.background, color: colors.text }}>
                quick brown fox
              </mark>{' '}
              jumps.
            </span>
          </p>
        );
      })}

      <h2>Colour</h2>
      <div className="card">
        <fieldset className="swatches" aria-label="Preset colours">
          {PRESETS.map((preset) => (
            <input
              key={preset.color}
              type="radio"
              name="preset"
              aria-label={preset.name}
              title={preset.name}
              style={{ background: preset.color }}
              checked={color === preset.color}
              onChange={() => {
                pick(preset.color);
              }}
            />
          ))}
        </fieldset>
        <label className="field">
          <span className="muted">Hex colour</span>
          <input
            className="input"
            spellCheck={false}
            maxLength={7}
            value={typed ?? color}
            onChange={(event) => {
              const value = event.target.value;
              setTyped(value);
              if (isHexColor(value)) pick(value.toLowerCase());
            }}
            onBlur={() => {
              setTyped(null);
            }}
          />
        </label>
        <Slider
          label="Hue"
          value={hsl.h}
          max={359}
          unit="°"
          onChange={(h) => {
            slide({ h });
          }}
        />
        <Slider
          label="Saturation"
          value={hsl.s}
          max={100}
          unit="%"
          onChange={(s) => {
            slide({ s });
          }}
        />
        <Slider
          label="Lightness"
          value={hsl.l}
          max={100}
          unit="%"
          onChange={(l) => {
            slide({ l });
          }}
        />
        <Slider
          label="Opacity"
          value={Math.round(opacity * 100)}
          min={MIN_OPACITY * 100}
          max={100}
          unit="%"
          onChange={(value) => {
            update({ highlight: { color, opacity: value / 100 } });
          }}
        />
      </div>
    </Screen>
  );
}

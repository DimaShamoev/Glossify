export interface Box {
  readonly left: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Position {
  readonly left: number;
  readonly top: number;
  readonly placement: 'above' | 'below';
}

const GAP = 6;
const MARGIN = 4;

const clamp = (value: number, max: number): number =>
  Math.max(MARGIN, Math.min(value, max - MARGIN));

/** Centred above the word; below when there is no room; always on screen. */
export function computePosition(anchor: Box, tooltip: Size, viewport: Size): Position {
  const above = anchor.top - GAP - tooltip.height;
  const placement = above >= MARGIN ? 'above' : 'below';
  return {
    left: clamp(anchor.left + anchor.width / 2 - tooltip.width / 2, viewport.width - tooltip.width),
    top: clamp(
      placement === 'above' ? above : anchor.bottom + GAP,
      viewport.height - tooltip.height,
    ),
    placement,
  };
}

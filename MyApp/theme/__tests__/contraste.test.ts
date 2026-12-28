import { describe, it, expect } from '@jest/globals';
import { colors, photoShade, textShade } from '..';

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a: string, b: string): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

describe('contraste del tema', () => {
  it.each([
    ['text', 'background'],
    ['text', 'surfaceRaised'],
    ['text', 'wine'],
    ['textMuted', 'background'],
    ['textMuted', 'surfaceRaised'],
    ['primary', 'surface'],
    ['pink', 'surface'],
    ['onLight', 'primary'],
    ['onLight', 'paper'],
    ['paperMuted', 'paper'],
  ] as const)('%s sobre %s llega a 4.5 a 1', (foreground, background) => {
    expect(contrast(colors[foreground], colors[background])).toBeGreaterThanOrEqual(4.5);
  });

  it('el texto blanco se lee sobre el vidrio y sobre el degradado de la portada, aunque la foto sea blanca', () => {
    const glass = Number(/([\d.]+)\)$/.exec(colors.glass)![1]);
    for (const alpha of [glass, textShade.from, textShade.to]) {
      const channel = Math.round(255 * (1 - alpha) + 18 * alpha).toString(16).padStart(2, '0');
      expect(contrast(colors.text, `#${channel}${channel}${channel}`)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('el texto blanco se lee sobre una foto blanca en toda la zona de texto', () => {
    const { stops, textFrom } = photoShade;
    for (let at = textFrom; at <= 100; at += 1) {
      const next = Math.max(1, stops.findIndex(([stop]) => stop >= at));
      const [[fromAt, fromAlpha], [toAt, toAlpha]] = [stops[next - 1], stops[next]];
      const alpha = fromAlpha + ((at - fromAt) / (toAt - fromAt)) * (toAlpha - fromAlpha);
      const channel = Math.round(255 * (1 - alpha) + 18 * alpha).toString(16).padStart(2, '0');
      expect(contrast(colors.text, `#${channel}${channel}${channel}`)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

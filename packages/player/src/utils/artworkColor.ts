export type ArtworkHue = {
  hue: number;
  saturation: number;
};

const rgbToHsv = (red: number, green: number, blue: number) => {
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = 0;
  if (delta > 0) {
    if (max === r) {
      hue = 60 * (((g - b) / delta) % 6);
    } else if (max === g) {
      hue = 60 * ((b - r) / delta + 2);
    } else {
      hue = 60 * ((r - g) / delta + 4);
    }
  }
  return {
    hue: (hue + 360) % 360,
    saturation: max === 0 ? 0 : delta / max,
    value: max,
  };
};

export const pickArtworkHue = (
  pixels: Uint8ClampedArray,
): ArtworkHue | undefined => {
  let best: (ArtworkHue & { score: number }) | undefined;
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    if (pixels[index + 3] < 128) {
      continue;
    }
    const { hue, saturation, value } = rgbToHsv(
      pixels[index],
      pixels[index + 1],
      pixels[index + 2],
    );
    if (value < 0.15 || value > 0.92 || saturation < 0.18) {
      continue;
    }
    const score = saturation * 2 + (1 - Math.abs(value - 0.55));
    if (!best || score > best.score) {
      best = { hue, saturation, score };
    }
  }
  return best && { hue: best.hue, saturation: best.saturation };
};

export const artworkTint = (
  { hue, saturation }: ArtworkHue,
  lightness: number,
  alpha: number,
): string => {
  const saturationPercent = Math.round(Math.max(saturation, 0.35) * 100);
  return `hsl(${Math.round(hue)} ${saturationPercent}% ${lightness}% / ${alpha})`;
};

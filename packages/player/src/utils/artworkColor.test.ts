import { artworkTint, pickArtworkHue } from './artworkColor';

const pixelsOf = (...colors: [number, number, number, number][]) =>
  new Uint8ClampedArray(colors.flat());

describe('pickArtworkHue', () => {
  it('picks the most vivid colour and ignores black, white and grey', () => {
    const hue = pickArtworkHue(
      pixelsOf(
        [0, 0, 0, 255],
        [255, 255, 255, 255],
        [128, 128, 128, 255],
        [200, 40, 40, 255],
      ),
    );
    expect(hue?.hue).toBeCloseTo(0);
    expect(hue?.saturation).toBeCloseTo(0.8);
  });

  it('ignores transparent pixels', () => {
    expect(pickArtworkHue(pixelsOf([40, 40, 200, 0]))).toBeUndefined();
  });

  it('returns nothing for a greyscale cover', () => {
    expect(
      pickArtworkHue(pixelsOf([20, 20, 20, 255], [180, 180, 180, 255])),
    ).toBeUndefined();
  });
});

describe('artworkTint', () => {
  it('builds a css colour with a minimum saturation', () => {
    expect(artworkTint({ hue: 210.4, saturation: 0.2 }, 40, 0.5)).toBe(
      'hsl(210 35% 40% / 0.5)',
    );
  });
});

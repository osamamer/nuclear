import { useEffect, useState } from 'react';

import { ArtworkHue, pickArtworkHue } from '../utils/artworkColor';

const SAMPLE_SIZE = 32;

export const useArtworkColor = (url: string | undefined) => {
  const [hue, setHue] = useState<ArtworkHue>();

  useEffect(() => {
    setHue(undefined);
    if (!url) {
      return;
    }
    let cancelled = false;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      if (cancelled) {
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = SAMPLE_SIZE;
      canvas.height = SAMPLE_SIZE;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) {
        return;
      }
      try {
        context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        const { data } = context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        setHue(pickArtworkHue(data));
      } catch {
        setHue(undefined);
      }
    };
    image.src = url;
    return () => {
      cancelled = true;
    };
  }, [url]);

  return hue;
};

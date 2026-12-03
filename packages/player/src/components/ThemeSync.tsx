import { FC, useEffect } from 'react';

import { useCoreSetting } from '../hooks/useCoreSetting';
import { applyAccentColor } from '../services/accentColor';

export const ThemeSync: FC = () => {
  const [isDark] = useCoreSetting<boolean>('theme.dark');
  const [accentColor] = useCoreSetting<string>('appearance.accentColor');
  const [customAccentColor] = useCoreSetting<string>(
    'appearance.customAccentColor',
  );

  useEffect(() => {
    if (isDark === undefined) {
      return;
    }
    if (isDark) {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  }, [isDark]);

  useEffect(() => {
    applyAccentColor(accentColor, customAccentColor);
  }, [accentColor, customAccentColor]);

  return null;
};

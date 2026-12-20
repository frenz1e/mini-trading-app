import { MoonIcon, SunIcon } from 'lucide-react';

import { useTheme } from '@/shared/theme';
import { Button } from '@/shared/ui/button';

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const otherTheme = theme === 'dark' ? 'light' : 'dark';

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={`Switch to ${otherTheme} theme`}
      onClick={() => {
        setTheme(otherTheme);
      }}
    >
      {/* The icon shows the theme the button switches to, like its name. */}
      {otherTheme === 'dark' ? <MoonIcon /> : <SunIcon />}
    </Button>
  );
}

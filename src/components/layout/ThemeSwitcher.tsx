'use client';

import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { useIsClient } from '@/hooks/useIsClient';

export default function ThemeSwitcher() {
  const mounted = useIsClient();
  const { resolvedTheme, setTheme } = useTheme();

  // ハイドレーションの問題を避けるため、マウント前はレンダリングしない
  if (!mounted) {
    return <div className="h-10 w-10"></div>;
  }

  const toggleTheme = () => {
    if (resolvedTheme === 'dark') {
      setTheme('light');
    } else {
      setTheme('dark');
    }
  };

  return (
    <button
      onClick={toggleTheme}
      className="btn btn-icon btn-ghost btn-circle"
      aria-label="テーマ切り替え"
    >
      {resolvedTheme === 'dark' ? (
        <Sun className="size-5" strokeWidth={2} aria-hidden="true" />
      ) : (
        <Moon className="size-5" strokeWidth={2} aria-hidden="true" />
      )}
    </button>
  );
}

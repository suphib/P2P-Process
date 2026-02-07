'use client';

import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';

const themes = [
  {
    value: 'light',
    label: 'Schlicht',
    description: 'Helles, klares Design',
    preview: {
      bg: 'bg-white',
      sidebar: 'bg-gray-50',
      accent: 'bg-gray-900',
      card: 'bg-white border border-gray-200',
      text: 'bg-gray-300',
    },
  },
  {
    value: 'dark',
    label: 'Dunkel',
    description: 'Augenschonender Dark Mode',
    preview: {
      bg: 'bg-gray-950',
      sidebar: 'bg-gray-900',
      accent: 'bg-gray-100',
      card: 'bg-gray-900 border border-gray-800',
      text: 'bg-gray-700',
    },
  },
  {
    value: 'modern',
    label: 'Modern',
    description: 'Hell & freundlich mit Violet-Akzenten',
    preview: {
      bg: 'bg-[#f6f4fb]',
      sidebar: 'bg-white',
      accent: 'bg-gradient-to-r from-violet-500 to-purple-500',
      card: 'bg-white border border-violet-200',
      text: 'bg-violet-200',
    },
  },
] as const;

export function ThemeSelector() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="grid gap-4 sm:grid-cols-3">
        {themes.map((t) => (
          <div key={t.value} className="h-[140px] rounded-lg border bg-muted animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {themes.map((t) => {
        const isActive = theme === t.value;

        return (
          <button
            key={t.value}
            data-theme-button
            onClick={() => setTheme(t.value)}
            className={cn(
              'relative flex flex-col rounded-lg border-2 p-3 text-left transition-all hover:border-primary/50',
              isActive ? 'border-primary ring-2 ring-primary/20' : 'border-border'
            )}
          >
            {/* Check mark */}
            {isActive && (
              <div className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Check className="h-3 w-3" />
              </div>
            )}

            {/* Mini preview */}
            <div className={cn('mb-3 flex h-[60px] overflow-hidden rounded-md', t.preview.bg)}>
              {/* Sidebar */}
              <div className={cn('w-[30%] p-1', t.preview.sidebar)}>
                <div className={cn('mb-1 h-1.5 w-full rounded-sm', t.preview.accent)} />
                <div className={cn('mb-1 h-1 w-3/4 rounded-sm', t.preview.text)} />
                <div className={cn('h-1 w-1/2 rounded-sm', t.preview.text)} />
              </div>
              {/* Content area */}
              <div className="flex-1 p-1.5">
                <div className={cn('mb-1 h-2 w-1/2 rounded-sm', t.preview.accent)} />
                <div className="flex gap-1">
                  <div className={cn('h-6 flex-1 rounded-sm', t.preview.card)} />
                  <div className={cn('h-6 flex-1 rounded-sm', t.preview.card)} />
                </div>
              </div>
            </div>

            {/* Label & description */}
            <span className="text-sm font-medium">{t.label}</span>
            <span className="text-xs text-muted-foreground">{t.description}</span>
          </button>
        );
      })}
    </div>
  );
}

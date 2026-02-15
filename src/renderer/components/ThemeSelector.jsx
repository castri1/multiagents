import React, { useState, useEffect, useRef } from 'react';

const THEMES = [
  { id: 'github-dark', label: 'GitHub Dark', colors: ['#0d1117', '#161b22', '#58a6ff'] },
  { id: 'dracula', label: 'Dracula', colors: ['#1e1f29', '#282a36', '#bd93f9'] },
  { id: 'monokai', label: 'Monokai', colors: ['#1c1c1a', '#272822', '#66d9ef'] },
  { id: 'nord', label: 'Nord', colors: ['#242933', '#2e3440', '#88c0d0'] },
  { id: 'solarized-dark', label: 'Solarized Dark', colors: ['#001e26', '#002b36', '#268bd2'] },
];

export default function ThemeSelector() {
  const [isOpen, setIsOpen] = useState(false);
  const [current, setCurrent] = useState('github-dark');
  const dropdownRef = useRef(null);

  useEffect(() => {
    window.api.getTheme?.().then((theme) => {
      setCurrent(theme || 'github-dark');
      document.documentElement.setAttribute('data-theme', theme || 'github-dark');
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isOpen]);

  const handleSelect = async (themeId) => {
    setCurrent(themeId);
    document.documentElement.setAttribute('data-theme', themeId);
    setIsOpen(false);
    await window.api.setTheme?.(themeId);
  };

  const currentTheme = THEMES.find((t) => t.id === current) || THEMES[0];

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 px-2 py-1 rounded hover:bg-surface-3 transition text-xs text-gray-400"
        title="Change theme"
      >
        <div className="flex gap-0.5">
          {currentTheme.colors.map((c, i) => (
            <span
              key={i}
              className="w-2.5 h-2.5 rounded-full border border-white/10"
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </button>

      {isOpen && (
        <div
          className="absolute bottom-full left-0 mb-1 w-48 rounded-lg shadow-xl overflow-hidden z-50"
          style={{ backgroundColor: 'var(--surface-1)', border: '1px solid var(--surface-3)' }}
        >
          <div className="px-3 py-1.5 text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--surface-3)' }}>
            Theme
          </div>
          {THEMES.map((theme) => (
            <button
              key={theme.id}
              onClick={() => handleSelect(theme.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-xs transition ${
                current === theme.id
                  ? 'text-white'
                  : 'text-gray-400 hover:text-gray-200'
              }`}
              style={current === theme.id ? { backgroundColor: 'var(--surface-2)' } : {}}
            >
              <div className="flex gap-0.5 shrink-0">
                {theme.colors.map((c, i) => (
                  <span
                    key={i}
                    className="w-3 h-3 rounded-full border border-white/10"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <span>{theme.label}</span>
              {current === theme.id && (
                <span className="ml-auto text-[10px]" style={{ color: 'var(--accent)' }}>&#10003;</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

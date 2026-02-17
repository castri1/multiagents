import React, { useEffect, useRef } from 'react';

const SOURCE_BADGES = {
  history: { label: 'history', color: 'text-blue-400 bg-blue-400/10' },
  script: { label: 'script', color: 'text-green-400 bg-green-400/10' },
  common: { label: 'common', color: 'text-gray-400 bg-gray-400/10' },
};

export default function TerminalAutocomplete({
  suggestions,
  selectedIndex,
  visible,
  position,
  onSelect,
  inputText,
}) {
  const listRef = useRef(null);

  // Scroll selected item into view
  useEffect(() => {
    if (!listRef.current || selectedIndex < 0) return;
    const items = listRef.current.children;
    if (items[selectedIndex]) {
      items[selectedIndex].scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  if (!visible || suggestions.length === 0) return null;

  const highlightMatch = (text, partial) => {
    if (!partial) return text;
    const lower = text.toLowerCase();
    const partialLower = partial.toLowerCase();
    const idx = lower.indexOf(partialLower);
    if (idx === -1) return text;
    return (
      <>
        {text.slice(0, idx)}
        <span className="text-accent font-semibold">{text.slice(idx, idx + partial.length)}</span>
        {text.slice(idx + partial.length)}
      </>
    );
  };

  return (
    <div
      className="absolute z-30 rounded-md shadow-xl border overflow-hidden"
      style={{
        bottom: position?.bottom ?? 'auto',
        left: position?.left ?? 0,
        top: position?.top ?? 'auto',
        minWidth: '280px',
        maxWidth: '480px',
        maxHeight: '200px',
        backgroundColor: '#1c2128',
        borderColor: '#30363d',
      }}
    >
      <div ref={listRef} className="overflow-y-auto max-h-[200px] py-1">
        {suggestions.map((suggestion, idx) => {
          const isSelected = idx === selectedIndex;
          const badge = SOURCE_BADGES[suggestion.source] || SOURCE_BADGES.common;
          return (
            <div
              key={`${suggestion.text}-${idx}`}
              className={`flex items-center justify-between gap-2 px-3 py-1.5 cursor-pointer transition-colors ${
                isSelected
                  ? 'bg-accent/15 text-white'
                  : 'text-gray-300 hover:bg-surface-2 hover:text-white'
              }`}
              onMouseDown={(e) => {
                e.preventDefault(); // Prevent blur from firing before click
                onSelect(suggestion.text);
              }}
              onMouseEnter={() => {
                // Optional: could set selectedIndex on hover
              }}
            >
              <span className="font-mono text-xs truncate flex-1">
                {highlightMatch(suggestion.text, inputText)}
              </span>
              <span
                className={`text-[9px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${badge.color}`}
              >
                {badge.label}
              </span>
            </div>
          );
        })}
      </div>
      <div
        className="px-3 py-1 text-[10px] text-gray-500 border-t flex gap-3"
        style={{ borderColor: '#30363d' }}
      >
        <span>Tab to accept</span>
        <span>Up/Down to navigate</span>
        <span>Esc to dismiss</span>
      </div>
    </div>
  );
}

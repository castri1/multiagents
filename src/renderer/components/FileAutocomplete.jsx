import React, { useState, useEffect, useMemo, useRef, forwardRef, useImperativeHandle } from 'react';
import fuzzyMatch from '../utils/fuzzyMatch';

const FileAutocomplete = forwardRef(function FileAutocomplete(
  { files, query, position, onSelect, onClose },
  ref
) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const listRef = useRef(null);

  const filtered = useMemo(() => {
    if (!query) return files.slice(0, 10);
    return files
      .map((f) => ({ path: f, score: fuzzyMatch(query, f) }))
      .filter((f) => f.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 10)
      .map((f) => f.path);
  }, [files, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [filtered]);

  useEffect(() => {
    const el = listRef.current?.children[selectedIndex];
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  useImperativeHandle(ref, () => ({
    handleKeyDown(e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(prev + 1, filtered.length - 1));
        return true;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(prev - 1, 0));
        return true;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        if (filtered[selectedIndex]) onSelect(filtered[selectedIndex]);
        return true;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return true;
      }
      return false;
    },
  }));

  if (filtered.length === 0) return null;

  return (
    <div
      className="absolute z-[60] rounded-md shadow-xl overflow-hidden"
      style={{
        top: position.top,
        left: position.left,
        width: 360,
        backgroundColor: '#1c2128',
        border: '1px solid #30363d',
      }}
    >
      <div ref={listRef} className="max-h-[200px] overflow-y-auto py-1">
        {filtered.map((filePath, idx) => {
          const parts = filePath.split('/');
          const fileName = parts.pop();
          const dir = parts.join('/');
          const isSelected = idx === selectedIndex;
          return (
            <div
              key={filePath}
              className={`flex items-center px-3 py-1.5 cursor-pointer transition-colors text-sm ${
                isSelected ? 'bg-accent/20 text-white' : 'text-gray-300 hover:bg-surface-3'
              }`}
              onClick={() => onSelect(filePath)}
              onMouseEnter={() => setSelectedIndex(idx)}
            >
              <span className="truncate text-white">{fileName}</span>
              {dir && (
                <span className="ml-2 text-xs text-gray-500 truncate">{dir}/</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
});

export default FileAutocomplete;

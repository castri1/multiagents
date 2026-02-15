import React, { useState, useEffect, useCallback } from 'react';

export default function EnvVarsEditor({ project }) {
  const [vars, setVars] = useState({});
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const [masked, setMasked] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!project?.id) return;
    window.api.getEnvVars?.(project.id).then((v) => {
      setVars(v || {});
    });
  }, [project?.id]);

  const save = useCallback(async (newVars) => {
    setSaving(true);
    await window.api.setEnvVars?.(project.id, newVars);
    setSaving(false);
    setToast('Saved');
    setTimeout(() => setToast(null), 2000);
  }, [project?.id]);

  const handleAdd = () => {
    const key = newKey.trim();
    if (!key) return;
    const updated = { ...vars, [key]: newValue };
    setVars(updated);
    setNewKey('');
    setNewValue('');
    save(updated);
  };

  const handleRemove = (key) => {
    const updated = { ...vars };
    delete updated[key];
    setVars(updated);
    setMasked((prev) => { const next = new Set(prev); next.delete(key); return next; });
    save(updated);
  };

  const handleValueChange = (key, value) => {
    const updated = { ...vars, [key]: value };
    setVars(updated);
  };

  const handleBlur = () => {
    save(vars);
  };

  const toggleMask = (key) => {
    setMasked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const loadDotEnv = async () => {
    const result = await window.api.loadDotEnv?.(project.path);
    if (result?.success) {
      const merged = { ...vars, ...result.vars };
      setVars(merged);
      save(merged);
      setToast(`Loaded ${Object.keys(result.vars).length} vars from .env`);
      setTimeout(() => setToast(null), 3000);
    } else {
      setToast(result?.error || 'Failed to load .env');
      setTimeout(() => setToast(null), 3000);
    }
  };

  const entries = Object.entries(vars);

  return (
    <div className="p-4 max-w-2xl">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-gray-300">Environment Variables</h3>
        <div className="flex gap-2">
          <button
            onClick={loadDotEnv}
            className="px-2.5 py-1 text-xs bg-surface-2 text-gray-300 rounded hover:bg-surface-3 transition"
          >
            Load .env
          </button>
          {toast && (
            <span className="text-xs text-success px-2 py-1">{toast}</span>
          )}
        </div>
      </div>

      <p className="text-xs text-gray-500 mb-3">
        Variables are injected into all new terminals for this project.
      </p>

      {/* Existing vars */}
      <div className="space-y-1.5 mb-4">
        {entries.map(([key, value]) => (
          <div key={key} className="flex items-center gap-2">
            <input
              type="text"
              value={key}
              readOnly
              className="w-40 bg-surface-1 border border-surface-3 rounded px-2 py-1 text-xs text-gray-300 font-mono"
            />
            <span className="text-gray-500 text-xs">=</span>
            <div className="flex-1 relative">
              <input
                type={masked.has(key) ? 'password' : 'text'}
                value={value}
                onChange={(e) => handleValueChange(key, e.target.value)}
                onBlur={handleBlur}
                className="w-full bg-surface-1 border border-surface-3 rounded px-2 py-1 text-xs text-gray-300 font-mono pr-7"
              />
              <button
                onClick={() => toggleMask(key)}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 text-[10px]"
                title={masked.has(key) ? 'Show value' : 'Hide value'}
              >
                {masked.has(key) ? '&#9678;' : '&#9673;'}
              </button>
            </div>
            <button
              onClick={() => handleRemove(key)}
              className="text-gray-500 hover:text-danger transition text-xs px-1"
              title="Remove"
            >
              &#10005;
            </button>
          </div>
        ))}
        {entries.length === 0 && (
          <p className="text-xs text-gray-600 py-2">No environment variables set.</p>
        )}
      </div>

      {/* Add new */}
      <div className="flex items-center gap-2 pt-2 border-t border-surface-3">
        <input
          type="text"
          value={newKey}
          onChange={(e) => setNewKey(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))}
          onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
          placeholder="KEY"
          className="w-40 bg-surface-1 border border-surface-3 rounded px-2 py-1 text-xs text-gray-300 font-mono placeholder-gray-600"
        />
        <span className="text-gray-500 text-xs">=</span>
        <input
          type="text"
          value={newValue}
          onChange={(e) => setNewValue(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
          placeholder="value"
          className="flex-1 bg-surface-1 border border-surface-3 rounded px-2 py-1 text-xs text-gray-300 font-mono placeholder-gray-600"
        />
        <button
          onClick={handleAdd}
          disabled={!newKey.trim()}
          className="px-2.5 py-1 text-xs bg-accent text-white rounded hover:bg-accent-hover transition disabled:opacity-40"
        >
          Add
        </button>
      </div>
    </div>
  );
}

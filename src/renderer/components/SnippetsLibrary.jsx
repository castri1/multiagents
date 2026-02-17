import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';

const CATEGORY_ICONS = {
  Git: '\u2442',       // branch symbol
  Docker: '\u2693',    // anchor
  npm: '\u25B6',       // play triangle
  System: '\u2699',    // gear
  Network: '\u21C4',   // left-right arrows
  Files: '\u2750',     // document
  Python: '\u03BB',    // lambda
  Custom: '\u2605',    // star
};

const ALL_CATEGORY = 'All';

export default function SnippetsLibrary({ project, onClose, onInsertCommand, onRunCommand }) {
  const [builtinSnippets, setBuiltinSnippets] = useState([]);
  const [builtinCategories, setBuiltinCategories] = useState([]);
  const [customSnippets, setCustomSnippets] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(ALL_CATEGORY);
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingSnippet, setEditingSnippet] = useState(null);
  const [variableModal, setVariableModal] = useState(null);
  const [variableValues, setVariableValues] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const searchRef = useRef(null);

  // Form state
  const [formCommand, setFormCommand] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formCategory, setFormCategory] = useState('Custom');

  // Load snippets on mount
  useEffect(() => {
    loadSnippets();
  }, []);

  // Auto-focus search on open
  useEffect(() => {
    if (searchRef.current) {
      searchRef.current.focus();
    }
  }, []);

  const loadSnippets = async () => {
    try {
      const builtinResult = await window.api.getBuiltinSnippets();
      setBuiltinSnippets(builtinResult.snippets || []);
      setBuiltinCategories(builtinResult.categories || []);
      const custom = await window.api.getCustomSnippets();
      setCustomSnippets(custom || []);
    } catch (e) {
      console.error('Failed to load snippets:', e);
    }
  };

  const allCategories = useMemo(() => {
    const cats = [...builtinCategories];
    // Add Custom if there are custom snippets
    if (customSnippets.length > 0 || selectedCategory === 'Custom') {
      if (!cats.includes('Custom')) cats.push('Custom');
    }
    return cats;
  }, [builtinCategories, customSnippets, selectedCategory]);

  const allSnippets = useMemo(() => {
    return [...builtinSnippets, ...customSnippets];
  }, [builtinSnippets, customSnippets]);

  const filteredSnippets = useMemo(() => {
    let result = allSnippets;

    // Filter by category
    if (selectedCategory !== ALL_CATEGORY) {
      result = result.filter((s) => s.category === selectedCategory);
    }

    // Filter by search
    if (search.trim()) {
      const lower = search.toLowerCase();
      result = result.filter(
        (s) =>
          s.command.toLowerCase().includes(lower) ||
          s.description.toLowerCase().includes(lower) ||
          s.category.toLowerCase().includes(lower)
      );
    }

    return result;
  }, [allSnippets, selectedCategory, search]);

  const isCustom = (snippet) => snippet.id && snippet.id.startsWith('custom-');

  const handleCopy = useCallback(async (snippet) => {
    try {
      await navigator.clipboard.writeText(snippet.command);
      setCopiedId(snippet.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Fallback
      await window.api.writeClipboard(snippet.command);
      setCopiedId(snippet.id);
      setTimeout(() => setCopiedId(null), 1500);
    }
  }, []);

  const handleInsert = useCallback((snippet) => {
    if (snippet.variables && snippet.variables.length > 0) {
      // Open variable substitution modal
      const initialValues = {};
      snippet.variables.forEach((v) => {
        initialValues[v.name] = '';
      });
      setVariableValues(initialValues);
      setVariableModal({ snippet, action: 'insert' });
    } else if (onInsertCommand) {
      onInsertCommand(snippet.command);
    }
  }, [onInsertCommand]);

  const handleRun = useCallback((snippet) => {
    if (snippet.variables && snippet.variables.length > 0) {
      const initialValues = {};
      snippet.variables.forEach((v) => {
        initialValues[v.name] = '';
      });
      setVariableValues(initialValues);
      setVariableModal({ snippet, action: 'run' });
    } else if (onRunCommand) {
      onRunCommand(snippet.command, snippet.description);
    }
  }, [onRunCommand]);

  const resolveCommand = (command, variables, values) => {
    let result = command;
    variables.forEach((v) => {
      const val = values[v.name] || v.placeholder || v.name;
      result = result.replace(`<${v.name}>`, val);
    });
    return result;
  };

  const handleVariableSubmit = () => {
    if (!variableModal) return;
    const { snippet, action } = variableModal;
    const resolved = resolveCommand(snippet.command, snippet.variables, variableValues);

    if (action === 'insert' && onInsertCommand) {
      onInsertCommand(resolved);
    } else if (action === 'run' && onRunCommand) {
      onRunCommand(resolved, snippet.description);
    }

    setVariableModal(null);
    setVariableValues({});
  };

  const handleAddSnippet = async () => {
    if (!formCommand.trim()) return;
    try {
      // Parse variables from command (anything in <angle brackets>)
      const vars = [];
      const matches = formCommand.match(/<([^>]+)>/g);
      if (matches) {
        const seen = new Set();
        matches.forEach((m) => {
          const name = m.slice(1, -1);
          if (!seen.has(name)) {
            seen.add(name);
            vars.push({ name, placeholder: name });
          }
        });
      }

      const result = await window.api.addCustomSnippet({
        command: formCommand.trim(),
        description: formDescription.trim(),
        category: formCategory.trim() || 'Custom',
        variables: vars,
      });

      if (result.success) {
        await loadSnippets();
        setFormCommand('');
        setFormDescription('');
        setFormCategory('Custom');
        setShowAddForm(false);
      }
    } catch (e) {
      console.error('Failed to add snippet:', e);
    }
  };

  const handleUpdateSnippet = async () => {
    if (!editingSnippet || !formCommand.trim()) return;
    try {
      const vars = [];
      const matches = formCommand.match(/<([^>]+)>/g);
      if (matches) {
        const seen = new Set();
        matches.forEach((m) => {
          const name = m.slice(1, -1);
          if (!seen.has(name)) {
            seen.add(name);
            vars.push({ name, placeholder: name });
          }
        });
      }

      const result = await window.api.updateCustomSnippet(editingSnippet.id, {
        command: formCommand.trim(),
        description: formDescription.trim(),
        category: formCategory.trim() || 'Custom',
        variables: vars,
      });

      if (result.success) {
        await loadSnippets();
        setEditingSnippet(null);
        setFormCommand('');
        setFormDescription('');
        setFormCategory('Custom');
        setShowAddForm(false);
      }
    } catch (e) {
      console.error('Failed to update snippet:', e);
    }
  };

  const handleDeleteSnippet = async (id) => {
    try {
      const result = await window.api.deleteCustomSnippet(id);
      if (result.success) {
        await loadSnippets();
      }
    } catch (e) {
      console.error('Failed to delete snippet:', e);
    }
  };

  const startEdit = (snippet) => {
    setEditingSnippet(snippet);
    setFormCommand(snippet.command);
    setFormDescription(snippet.description);
    setFormCategory(snippet.category);
    setShowAddForm(true);
  };

  const cancelForm = () => {
    setShowAddForm(false);
    setEditingSnippet(null);
    setFormCommand('');
    setFormDescription('');
    setFormCategory('Custom');
  };

  // Keyboard handler
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape') {
        if (variableModal) {
          setVariableModal(null);
        } else if (showAddForm) {
          cancelForm();
        } else if (onClose) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose, variableModal, showAddForm]);

  return (
    <div className="flex flex-col h-full bg-surface-0">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-surface-1 border-b border-surface-3">
        <div className="flex items-center gap-2">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="16 18 22 12 16 6"></polyline>
            <polyline points="8 6 2 12 8 18"></polyline>
          </svg>
          <h2 className="text-sm font-semibold text-white">Command Snippets</h2>
          <span className="text-[10px] text-gray-500 ml-1">
            {filteredSnippets.length} snippet{filteredSnippets.length !== 1 ? 's' : ''}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              cancelForm();
              setShowAddForm(true);
            }}
            className="px-2 py-1 text-[10px] bg-accent text-white rounded hover:bg-accent-hover transition"
          >
            + Add Custom
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="text-gray-500 hover:text-white transition text-sm px-1"
              title="Close"
            >
              x
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* Category sidebar */}
        <div className="w-36 shrink-0 bg-surface-1 border-r border-surface-3 overflow-y-auto">
          <button
            onClick={() => setSelectedCategory(ALL_CATEGORY)}
            className={`w-full text-left px-3 py-2 text-xs transition flex items-center gap-2 ${
              selectedCategory === ALL_CATEGORY
                ? 'bg-accent/20 text-white border-l-2 border-accent'
                : 'text-gray-400 hover:bg-surface-2 hover:text-gray-200 border-l-2 border-transparent'
            }`}
          >
            <span className="text-[11px]">*</span>
            All
          </button>
          {allCategories.map((cat) => {
            const count = allSnippets.filter((s) => s.category === cat).length;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`w-full text-left px-3 py-2 text-xs transition flex items-center gap-2 ${
                  selectedCategory === cat
                    ? 'bg-accent/20 text-white border-l-2 border-accent'
                    : 'text-gray-400 hover:bg-surface-2 hover:text-gray-200 border-l-2 border-transparent'
                }`}
              >
                <span className="text-[11px]">{CATEGORY_ICONS[cat] || '#'}</span>
                {cat}
                <span className="ml-auto text-[9px] text-gray-600">{count}</span>
              </button>
            );
          })}
        </div>

        {/* Main content */}
        <div className="flex-1 flex flex-col min-h-0">
          {/* Search bar */}
          <div className="px-3 py-2 border-b border-surface-3">
            <input
              ref={searchRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search snippets..."
              className="w-full px-3 py-1.5 bg-surface-2 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
            />
          </div>

          {/* Add/edit form */}
          {showAddForm && (
            <div className="px-3 py-3 border-b border-surface-3 bg-surface-1">
              <h3 className="text-xs font-medium text-gray-300 mb-2">
                {editingSnippet ? 'Edit Snippet' : 'Add Custom Snippet'}
              </h3>
              <div className="space-y-2">
                <div>
                  <label className="text-[10px] text-gray-500 block mb-0.5">Command</label>
                  <input
                    type="text"
                    value={formCommand}
                    onChange={(e) => setFormCommand(e.target.value)}
                    placeholder="e.g., docker logs -f <container>"
                    className="w-full px-2 py-1.5 bg-surface-0 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent font-mono"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') editingSnippet ? handleUpdateSnippet() : handleAddSnippet();
                      if (e.key === 'Escape') cancelForm();
                    }}
                    autoFocus
                  />
                  <p className="text-[9px] text-gray-600 mt-0.5">
                    Use &lt;name&gt; for variables (e.g., &lt;port&gt;, &lt;file&gt;)
                  </p>
                </div>
                <div>
                  <label className="text-[10px] text-gray-500 block mb-0.5">Description</label>
                  <input
                    type="text"
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Brief description of what this command does"
                    className="w-full px-2 py-1.5 bg-surface-0 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-gray-500 block mb-0.5">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-2 py-1.5 bg-surface-0 border border-surface-3 rounded text-xs text-white focus:outline-none focus:border-accent"
                  >
                    {allCategories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                    <option value="Custom">Custom</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 mt-3">
                <button
                  onClick={cancelForm}
                  className="px-3 py-1 text-[10px] rounded bg-surface-3 text-gray-300 hover:bg-surface-2 transition"
                >
                  Cancel
                </button>
                <button
                  onClick={editingSnippet ? handleUpdateSnippet : handleAddSnippet}
                  disabled={!formCommand.trim()}
                  className="px-3 py-1 text-[10px] rounded bg-accent text-white hover:bg-accent-hover transition disabled:opacity-40"
                >
                  {editingSnippet ? 'Update' : 'Add'}
                </button>
              </div>
            </div>
          )}

          {/* Snippet list */}
          <div className="flex-1 overflow-y-auto">
            {filteredSnippets.length === 0 ? (
              <div className="flex items-center justify-center h-32 text-gray-600 text-xs">
                {search ? 'No snippets match your search' : 'No snippets in this category'}
              </div>
            ) : (
              <div className="divide-y divide-surface-3">
                {filteredSnippets.map((snippet) => {
                  const custom = isCustom(snippet);
                  return (
                    <div
                      key={snippet.id}
                      className="group px-3 py-2.5 hover:bg-surface-1 transition"
                    >
                      <div className="flex items-start gap-2">
                        {/* Lock icon for built-in, star for custom */}
                        <span
                          className="mt-0.5 text-[10px] shrink-0"
                          style={{ color: custom ? 'var(--warning)' : 'var(--text-dim)' }}
                          title={custom ? 'Custom snippet' : 'Built-in snippet'}
                        >
                          {custom ? '\u2605' : '\u{1F512}'}
                        </span>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <code className="text-xs font-mono text-accent truncate">
                              {snippet.command}
                            </code>
                            <span className="shrink-0 text-[9px] px-1.5 py-0.5 rounded bg-surface-2 text-gray-500">
                              {snippet.category}
                            </span>
                          </div>
                          {snippet.description && (
                            <p className="text-[10px] text-gray-500 mt-0.5 truncate">
                              {snippet.description}
                            </p>
                          )}
                          {snippet.variables && snippet.variables.length > 0 && (
                            <div className="flex gap-1 mt-1">
                              {snippet.variables.map((v) => (
                                <span
                                  key={v.name}
                                  className="text-[9px] px-1 py-0.5 rounded bg-surface-2 text-yellow-400/70 border border-surface-3"
                                >
                                  &lt;{v.name}&gt;
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Action buttons */}
                        <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition">
                          <button
                            onClick={() => handleCopy(snippet)}
                            className="px-1.5 py-0.5 text-[9px] rounded bg-surface-2 text-gray-400 hover:text-white hover:bg-surface-3 transition"
                            title="Copy to clipboard"
                          >
                            {copiedId === snippet.id ? 'Copied!' : 'Copy'}
                          </button>
                          {onInsertCommand && (
                            <button
                              onClick={() => handleInsert(snippet)}
                              className="px-1.5 py-0.5 text-[9px] rounded bg-surface-2 text-gray-400 hover:text-white hover:bg-surface-3 transition"
                              title="Insert into terminal"
                            >
                              Insert
                            </button>
                          )}
                          {onRunCommand && (
                            <button
                              onClick={() => handleRun(snippet)}
                              className="px-1.5 py-0.5 text-[9px] rounded bg-green-900/40 text-green-400 hover:bg-green-800/50 hover:text-green-300 transition"
                              title="Run in terminal"
                            >
                              Run
                            </button>
                          )}
                          {custom && (
                            <>
                              <button
                                onClick={() => startEdit(snippet)}
                                className="px-1.5 py-0.5 text-[9px] rounded bg-surface-2 text-gray-400 hover:text-white hover:bg-surface-3 transition"
                                title="Edit snippet"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => handleDeleteSnippet(snippet.id)}
                                className="px-1.5 py-0.5 text-[9px] rounded bg-surface-2 text-gray-400 hover:text-red-400 hover:bg-surface-3 transition"
                                title="Delete snippet"
                              >
                                Del
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Variable substitution modal */}
      {variableModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-surface-2 rounded-lg p-4 w-96 shadow-xl border border-surface-3">
            <h3 className="text-sm font-medium text-gray-200 mb-1">Fill in variables</h3>
            <p className="text-[10px] text-gray-500 mb-3 font-mono truncate">
              {variableModal.snippet.command}
            </p>
            <div className="space-y-2">
              {variableModal.snippet.variables.map((v) => (
                <div key={v.name}>
                  <label className="text-[10px] text-gray-500 block mb-0.5">
                    &lt;{v.name}&gt;
                  </label>
                  <input
                    type="text"
                    value={variableValues[v.name] || ''}
                    onChange={(e) =>
                      setVariableValues((prev) => ({ ...prev, [v.name]: e.target.value }))
                    }
                    placeholder={v.placeholder}
                    className="w-full px-2 py-1.5 bg-surface-0 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent font-mono"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleVariableSubmit();
                      if (e.key === 'Escape') setVariableModal(null);
                    }}
                    autoFocus={variableModal.snippet.variables[0].name === v.name}
                  />
                </div>
              ))}
            </div>
            <div className="mt-3 p-2 bg-surface-0 rounded border border-surface-3">
              <p className="text-[9px] text-gray-500 mb-1">Preview:</p>
              <code className="text-xs font-mono text-accent break-all">
                {resolveCommand(
                  variableModal.snippet.command,
                  variableModal.snippet.variables,
                  variableValues
                )}
              </code>
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <button
                onClick={() => setVariableModal(null)}
                className="px-3 py-1.5 text-[10px] rounded bg-surface-3 text-gray-300 hover:bg-surface-1 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleVariableSubmit}
                className={`px-3 py-1.5 text-[10px] rounded text-white transition ${
                  variableModal.action === 'run'
                    ? 'bg-green-600 hover:bg-green-500'
                    : 'bg-accent hover:bg-accent-hover'
                }`}
              >
                {variableModal.action === 'run' ? 'Run' : 'Insert'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

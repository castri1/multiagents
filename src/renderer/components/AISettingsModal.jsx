import React, { useState, useEffect } from 'react';

const PROVIDERS = [
  { id: 'claude', name: 'Claude (Anthropic)', defaultModel: 'claude-sonnet-4-5-20250929' },
  { id: 'openai', name: 'OpenAI', defaultModel: 'gpt-4o' },
  { id: 'gemini', name: 'Gemini (Google)', defaultModel: 'gemini-2.0-flash' },
  { id: 'openrouter', name: 'OpenRouter', defaultModel: 'anthropic/claude-sonnet-4-5-20250929' },
];

const DEFAULT_CONFIG = {
  activeProvider: 'claude',
  providers: Object.fromEntries(PROVIDERS.map((p) => [p.id, { apiKey: '', model: p.defaultModel }])),
  maxTokens: 4096,
};

export default function AISettingsModal({ onClose }) {
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [testResults, setTestResults] = useState({});
  const [testing, setTesting] = useState({});
  const [showKeys, setShowKeys] = useState({});

  useEffect(() => {
    window.api.getAiConfig().then((saved) => {
      if (saved) {
        // Merge with defaults so new providers get defaults
        const merged = { ...DEFAULT_CONFIG, ...saved, providers: { ...DEFAULT_CONFIG.providers } };
        for (const p of PROVIDERS) {
          merged.providers[p.id] = { ...DEFAULT_CONFIG.providers[p.id], ...saved.providers?.[p.id] };
        }
        setConfig(merged);
      }
    });
  }, []);

  const updateProvider = (providerId, field, value) => {
    setConfig((prev) => ({
      ...prev,
      providers: { ...prev.providers, [providerId]: { ...prev.providers[providerId], [field]: value } },
    }));
  };

  const handleTest = async (providerId) => {
    const apiKey = config.providers[providerId]?.apiKey;
    if (!apiKey) return;
    setTesting((prev) => ({ ...prev, [providerId]: true }));
    setTestResults((prev) => ({ ...prev, [providerId]: null }));
    const result = await window.api.aiValidateKey(providerId, apiKey);
    setTestResults((prev) => ({ ...prev, [providerId]: result.success }));
    setTesting((prev) => ({ ...prev, [providerId]: false }));
  };

  const handleSave = async () => {
    await window.api.setAiConfig(config);
    onClose();
  };

  const handleClearAll = async () => {
    await window.api.clearAiConfig();
    setConfig(DEFAULT_CONFIG);
    setTestResults({});
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onClose}>
      <div
        className="bg-surface-1 border border-surface-3 rounded-lg shadow-xl w-[560px] max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-surface-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">AI Settings</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white text-lg">&times;</button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Active provider selector */}
          <div>
            <label className="text-xs text-gray-400 uppercase tracking-wide mb-1 block">Active Provider</label>
            <div className="flex gap-2 flex-wrap">
              {PROVIDERS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setConfig((prev) => ({ ...prev, activeProvider: p.id }))}
                  className={`px-3 py-1.5 text-xs rounded border transition ${
                    config.activeProvider === p.id
                      ? 'border-accent text-accent bg-accent/10'
                      : 'border-surface-3 text-gray-400 hover:text-gray-200 hover:border-gray-500'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {/* Provider cards */}
          {PROVIDERS.map((p) => {
            const pConfig = config.providers[p.id];
            const isActive = config.activeProvider === p.id;
            return (
              <div
                key={p.id}
                className={`border rounded-lg p-4 space-y-3 transition ${
                  isActive ? 'border-accent/50 bg-accent/5' : 'border-surface-3'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-sm font-medium ${isActive ? 'text-white' : 'text-gray-400'}`}>
                    {p.name}
                  </span>
                  {isActive && <span className="text-[10px] text-accent uppercase tracking-wider">Active</span>}
                </div>

                <div>
                  <label className="text-xs text-gray-500 block mb-1">API Key</label>
                  <div className="flex gap-2">
                    <input
                      type={showKeys[p.id] ? 'text' : 'password'}
                      value={pConfig.apiKey}
                      onChange={(e) => updateProvider(p.id, 'apiKey', e.target.value)}
                      placeholder={`Enter ${p.name} API key`}
                      className="flex-1 bg-surface-0 border border-surface-3 rounded px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
                    />
                    <button
                      onClick={() => setShowKeys((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
                      className="text-xs text-gray-500 hover:text-gray-300 px-2"
                      title={showKeys[p.id] ? 'Hide' : 'Show'}
                    >
                      {showKeys[p.id] ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-gray-500 block mb-1">Model</label>
                  <input
                    type="text"
                    value={pConfig.model}
                    onChange={(e) => updateProvider(p.id, 'model', e.target.value)}
                    className="w-full bg-surface-0 border border-surface-3 rounded px-3 py-1.5 text-xs text-white focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleTest(p.id)}
                    disabled={!pConfig.apiKey || testing[p.id]}
                    className="px-3 py-1 text-xs rounded bg-surface-2 text-gray-300 hover:bg-surface-3 disabled:opacity-40 transition"
                  >
                    {testing[p.id] ? 'Testing...' : 'Test'}
                  </button>
                  {testResults[p.id] === true && <span className="text-green-400 text-xs">Key valid</span>}
                  {testResults[p.id] === false && <span className="text-red-400 text-xs">Invalid key</span>}
                </div>
              </div>
            );
          })}

          {/* Max tokens */}
          <div>
            <label className="text-xs text-gray-400 uppercase tracking-wide mb-1 block">Max Tokens</label>
            <input
              type="number"
              value={config.maxTokens}
              onChange={(e) => setConfig((prev) => ({ ...prev, maxTokens: parseInt(e.target.value) || 4096 }))}
              className="w-32 bg-surface-0 border border-surface-3 rounded px-3 py-1.5 text-xs text-white focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className="px-5 py-3 border-t border-surface-3 flex items-center justify-between">
          <button onClick={handleClearAll} className="text-xs text-danger hover:underline">
            Clear All
          </button>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-1.5 text-xs rounded border border-surface-3 text-gray-400 hover:text-white transition">
              Cancel
            </button>
            <button onClick={handleSave} className="px-4 py-1.5 text-xs rounded bg-accent text-white hover:opacity-90 transition">
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

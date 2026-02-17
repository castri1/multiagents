import React, { useState, useEffect, useCallback } from 'react';
import { useTerminalState } from '../contexts/TerminalStateContext';

export default function WorkspaceTemplates({ project }) {
  const [templates, setTemplates] = useState([]);
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateDescription, setTemplateDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [applying, setApplying] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const { getProjectState, createTerminal } = useTerminalState();

  const loadTemplates = useCallback(async () => {
    try {
      const list = await window.api.getWorkspaceTemplates();
      setTemplates(list || []);
    } catch (e) {
      console.error('Failed to load templates:', e);
    }
  }, []);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  // Clear status messages after a delay
  useEffect(() => {
    if (success) {
      const timer = setTimeout(() => setSuccess(''), 3000);
      return () => clearTimeout(timer);
    }
  }, [success]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(''), 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  const handleSaveTemplate = async () => {
    if (!templateName.trim()) {
      setError('Template name is required');
      return;
    }

    setSaving(true);
    setError('');

    try {
      // Capture the current project state
      const state = getProjectState(project.id);
      const terminals = (state?.terminals || []).map((t) => ({
        label: t.name || 'Terminal',
        command: t.command || null,
        cwd: t.cwd || project.path,
      }));

      // Get current env vars for this project
      const envVars = await window.api.getEnvVars(project.id);

      const template = {
        name: templateName.trim(),
        description: templateDescription.trim(),
        terminals,
        envVars: envVars || {},
        tabs: [],
      };

      const result = await window.api.saveWorkspaceTemplate(template);
      if (result.success) {
        setSuccess(`Template "${templateName.trim()}" saved successfully`);
        setTemplateName('');
        setTemplateDescription('');
        setShowSaveForm(false);
        await loadTemplates();
      } else {
        setError(result.error || 'Failed to save template');
      }
    } catch (e) {
      setError(e.message || 'Failed to save template');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyTemplate = async (template) => {
    setApplying(template.name);
    setError('');

    try {
      // Apply env vars and get template data back from main process
      const result = await window.api.applyWorkspaceTemplate(project.id, template.name);
      if (!result.success) {
        setError(result.error || 'Failed to apply template');
        setApplying(null);
        return;
      }

      const tmpl = result.template;

      // Create terminals from the template
      if (tmpl.terminals && tmpl.terminals.length > 0) {
        for (const term of tmpl.terminals) {
          await createTerminal(
            project.id,
            term.cwd || project.path,
            term.label || 'Terminal',
            term.command || null
          );
        }
      }

      setSuccess(`Template "${template.name}" applied successfully`);
    } catch (e) {
      setError(e.message || 'Failed to apply template');
    } finally {
      setApplying(null);
    }
  };

  const handleDeleteTemplate = async (name) => {
    try {
      const result = await window.api.deleteWorkspaceTemplate(name);
      if (result.success) {
        setSuccess(`Template "${name}" deleted`);
        await loadTemplates();
      } else {
        setError(result.error || 'Failed to delete template');
      }
    } catch (e) {
      setError(e.message || 'Failed to delete template');
    }
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return '';
    const d = new Date(timestamp);
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-white">Workspace Templates</h3>
        <button
          type="button"
          onClick={() => setShowSaveForm(!showSaveForm)}
          className="px-3 py-1.5 text-xs rounded bg-accent text-white hover:bg-accent-hover transition"
        >
          {showSaveForm ? 'Cancel' : 'Save Current as Template'}
        </button>
      </div>

      {/* Status messages */}
      {error && (
        <div className="mb-3 px-3 py-2 bg-danger/10 border border-danger/30 rounded text-xs text-danger">
          {error}
        </div>
      )}
      {success && (
        <div className="mb-3 px-3 py-2 bg-success/10 border border-success/30 rounded text-xs text-success">
          {success}
        </div>
      )}

      {/* Save form */}
      {showSaveForm && (
        <div className="mb-4 p-3 bg-surface-0 border border-surface-3 rounded">
          <div className="text-xs text-gray-400 mb-3">
            Save the current terminal layout and environment variables as a reusable template.
          </div>
          <div className="space-y-3">
            <div>
              <label className="text-xs text-gray-500 block mb-1">Template Name *</label>
              <input
                type="text"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="e.g., Full-Stack Dev Setup"
                className="w-full px-2 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveTemplate();
                  if (e.key === 'Escape') setShowSaveForm(false);
                }}
                autoFocus
              />
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">Description (optional)</label>
              <input
                type="text"
                value={templateDescription}
                onChange={(e) => setTemplateDescription(e.target.value)}
                placeholder="e.g., Frontend dev server, API server, and database watcher"
                className="w-full px-2 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveTemplate();
                  if (e.key === 'Escape') setShowSaveForm(false);
                }}
              />
            </div>

            {/* Preview of what will be saved */}
            <div className="text-[10px] text-gray-500 mt-2">
              <div className="font-medium text-gray-400 mb-1">Will capture:</div>
              <CapturePreview project={project} getProjectState={getProjectState} />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowSaveForm(false)}
                className="px-3 py-1.5 text-xs rounded bg-surface-3 text-gray-300 hover:bg-surface-2 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveTemplate}
                disabled={!templateName.trim() || saving}
                className="px-3 py-1.5 text-xs rounded bg-accent text-white hover:bg-accent-hover transition disabled:opacity-40"
              >
                {saving ? 'Saving...' : 'Save Template'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Template list */}
      {templates.length === 0 ? (
        <div className="text-center py-8">
          <div className="text-gray-500 text-xs">No templates saved yet</div>
          <div className="text-gray-600 text-[10px] mt-1">
            Save your current workspace setup as a template to quickly replicate it later.
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {templates.map((template) => (
            <TemplateCard
              key={template.name}
              template={template}
              onApply={() => handleApplyTemplate(template)}
              onDelete={() => handleDeleteTemplate(template.name)}
              applying={applying === template.name}
              formatDate={formatDate}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function CapturePreview({ project, getProjectState }) {
  const [envCount, setEnvCount] = useState(0);
  const state = getProjectState(project?.id);
  const termCount = state?.terminals?.length || 0;

  useEffect(() => {
    if (project?.id) {
      window.api.getEnvVars(project.id).then((vars) => {
        setEnvCount(vars ? Object.keys(vars).length : 0);
      });
    }
  }, [project?.id]);

  return (
    <div className="flex gap-3">
      <span>{termCount} terminal{termCount !== 1 ? 's' : ''}</span>
      <span>{envCount} env variable{envCount !== 1 ? 's' : ''}</span>
    </div>
  );
}

function TemplateCard({ template, onApply, onDelete, applying, formatDate }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const termCount = template.terminals?.length || 0;
  const envCount = template.envVars ? Object.keys(template.envVars).length : 0;

  return (
    <div className="p-3 bg-surface-0 border border-surface-3 rounded hover:border-surface-2 transition group">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-white truncate">{template.name}</div>
          {template.description && (
            <div className="text-[11px] text-gray-400 mt-0.5 line-clamp-2">
              {template.description}
            </div>
          )}
          <div className="flex items-center gap-3 mt-2 text-[10px] text-gray-500">
            <span className="flex items-center gap-1">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="4 17 10 11 4 5"></polyline>
                <line x1="12" y1="19" x2="20" y2="19"></line>
              </svg>
              {termCount} terminal{termCount !== 1 ? 's' : ''}
            </span>
            {envCount > 0 && (
              <span className="flex items-center gap-1">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"></path>
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
                </svg>
                {envCount} env var{envCount !== 1 ? 's' : ''}
              </span>
            )}
            {template.createdAt && (
              <span>{formatDate(template.createdAt)}</span>
            )}
          </div>

          {/* Terminal details */}
          {termCount > 0 && (
            <div className="mt-2 space-y-0.5">
              {template.terminals.map((term, i) => (
                <div key={i} className="text-[10px] text-gray-600 flex items-center gap-1.5">
                  <span className="text-green-500/60">&#9679;</span>
                  <span className="text-gray-400">{term.label}</span>
                  {term.command && (
                    <span className="text-gray-600 font-mono truncate max-w-[200px]">
                      {term.command}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onApply}
            disabled={applying}
            className="px-3 py-1.5 text-xs rounded bg-accent/20 text-accent hover:bg-accent/30 transition disabled:opacity-40"
          >
            {applying ? 'Applying...' : 'Apply'}
          </button>
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="px-3 py-1.5 text-xs rounded text-gray-500 hover:text-danger hover:bg-danger/10 transition opacity-0 group-hover:opacity-100"
            >
              Delete
            </button>
          ) : (
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => {
                  onDelete();
                  setConfirmDelete(false);
                }}
                className="px-2 py-1 text-[10px] rounded bg-danger/20 text-danger hover:bg-danger/30 transition"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2 py-1 text-[10px] rounded text-gray-500 hover:text-gray-300 transition"
              >
                No
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

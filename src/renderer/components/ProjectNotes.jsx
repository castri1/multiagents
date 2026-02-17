import React, { useState, useEffect, useCallback } from 'react';

export default function ProjectNotes({ project }) {
  const [notes, setNotes] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const loadNotes = useCallback(async () => {
    if (!project?.id) return;
    try {
      const savedNotes = localStorage.getItem(`project-notes-${project.id}`);
      if (savedNotes) {
        setNotes(savedNotes);
      }
    } catch (e) {
      console.error('Failed to load notes:', e);
    }
  }, [project?.id]);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  const saveNotes = async () => {
    if (!project?.id) return;
    setIsSaving(true);
    try {
      localStorage.setItem(`project-notes-${project.id}`, notes);
      setIsEditing(false);
    } catch (e) {
      console.error('Failed to save notes:', e);
    } finally {
      setIsSaving(false);
    }
  };

  if (!project) {
    return (
      <div className="flex items-center justify-center h-full text-gray-500">
        Select a project to view notes
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-surface-0">
      <div className="flex items-center justify-between px-4 py-2 border-b border-surface-3 bg-surface-1">
        <h3 className="text-sm font-semibold text-gray-200">Project Notes</h3>
        <div className="flex gap-2">
          {isEditing ? (
            <>
              <button
                onClick={() => setIsEditing(false)}
                className="px-2 py-1 text-xs text-gray-400 hover:text-white transition"
              >
                Cancel
              </button>
              <button
                onClick={saveNotes}
                disabled={isSaving}
                className="px-3 py-1 text-xs bg-accent text-white rounded hover:bg-accent-hover transition disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : 'Save'}
              </button>
            </>
          ) : (
            <button
              onClick={() => setIsEditing(true)}
              className="px-3 py-1 text-xs bg-surface-3 text-gray-200 rounded hover:bg-surface-2 transition"
            >
              Edit
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4">
        {isEditing ? (
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add your project notes here... (Markdown supported)"
            className="w-full h-full bg-surface-0 border border-surface-3 rounded p-4 text-sm text-gray-200 placeholder-gray-600 resize-none focus:outline-none focus:border-accent font-mono"
            spellCheck={false}
          />
        ) : (
          <div className="prose prose-invert max-w-none">
            {notes ? (
              <div className="text-sm text-gray-200 whitespace-pre-wrap">{notes}</div>
            ) : (
              <div className="text-gray-500 text-center py-8">
                <p>No notes yet.</p>
                <p className="text-xs mt-2">Click Edit to add project documentation, TODOs, or reminders.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {isEditing && (
        <div className="px-4 py-2 border-t border-surface-3 bg-surface-1 text-xs text-gray-500">
          Tip: You can use Markdown formatting
        </div>
      )}
    </div>
  );
}

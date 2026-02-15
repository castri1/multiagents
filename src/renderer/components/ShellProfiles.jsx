import React, { useState, useEffect, useCallback } from 'react';

const BUILT_IN_PRESETS = [
  { name: 'zsh', shell: '/bin/zsh', startupCommand: '', label: 'Zsh' },
  { name: 'bash', shell: '/bin/bash', startupCommand: '', label: 'Bash' },
  { name: 'fish', shell: '/usr/local/bin/fish', startupCommand: '', label: 'Fish' },
  { name: 'sh', shell: '/bin/sh', startupCommand: '', label: 'POSIX sh' },
];

export default function ShellProfiles({ project }) {
  const [profiles, setProfiles] = useState([]);
  const [defaultProfile, setDefaultProfile] = useState(null);
  const [editing, setEditing] = useState(null);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!project?.id) return;
    Promise.all([
      window.api.getShellProfiles?.(project.id),
      window.api.getDefaultProfile?.(project.id),
    ]).then(([profs, def]) => {
      setProfiles(profs || BUILT_IN_PRESETS.map((p) => ({ ...p })));
      setDefaultProfile(def || 'zsh');
    });
  }, [project?.id]);

  const save = useCallback(async (newProfiles) => {
    await window.api.setShellProfiles?.(project.id, newProfiles);
    setToast('Saved');
    setTimeout(() => setToast(null), 2000);
  }, [project?.id]);

  const handleSetDefault = async (name) => {
    setDefaultProfile(name);
    await window.api.setDefaultProfile?.(project.id, name);
  };

  const handleAdd = () => {
    const newProfile = {
      name: `profile-${Date.now()}`,
      shell: '/bin/zsh',
      startupCommand: '',
      label: 'New Profile',
    };
    const updated = [...profiles, newProfile];
    setProfiles(updated);
    setEditing(newProfile.name);
    save(updated);
  };

  const handleRemove = (name) => {
    const updated = profiles.filter((p) => p.name !== name);
    setProfiles(updated);
    if (defaultProfile === name && updated.length > 0) {
      handleSetDefault(updated[0].name);
    }
    save(updated);
  };

  const handleUpdate = (name, field, value) => {
    const updated = profiles.map((p) =>
      p.name === name ? { ...p, [field]: value } : p
    );
    setProfiles(updated);
  };

  const handleSaveEdit = () => {
    setEditing(null);
    save(profiles);
  };

  return (
    <div className="p-4 max-w-2xl">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-gray-300">Shell Profiles</h3>
        <div className="flex gap-2">
          {toast && <span className="text-xs text-success px-2 py-1">{toast}</span>}
          <button
            onClick={handleAdd}
            className="px-2.5 py-1 text-xs bg-accent text-white rounded hover:bg-accent-hover transition"
          >
            + Add Profile
          </button>
        </div>
      </div>

      <p className="text-xs text-gray-500 mb-3">
        Default profile is used when creating new terminals. Star marks the default.
      </p>

      <div className="space-y-2">
        {profiles.map((profile) => {
          const isDefault = defaultProfile === profile.name;
          const isEditing = editing === profile.name;

          return (
            <div
              key={profile.name}
              className={`border rounded-lg overflow-hidden transition ${
                isDefault ? 'border-accent/40' : 'border-surface-3'
              }`}
            >
              <div className="flex items-center justify-between px-3 py-2 bg-surface-2">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleSetDefault(profile.name)}
                    className={`text-sm transition ${isDefault ? 'text-accent' : 'text-gray-600 hover:text-gray-300'}`}
                    title={isDefault ? 'Default profile' : 'Set as default'}
                  >
                    {isDefault ? '&#9733;' : '&#9734;'}
                  </button>
                  {isEditing ? (
                    <input
                      type="text"
                      value={profile.label}
                      onChange={(e) => handleUpdate(profile.name, 'label', e.target.value)}
                      className="bg-surface-0 border border-surface-3 rounded px-1.5 py-0.5 text-xs text-gray-200"
                      autoFocus
                    />
                  ) : (
                    <span className="text-xs font-medium text-gray-200">{profile.label}</span>
                  )}
                  <span className="text-[10px] text-gray-500 font-mono">{profile.shell}</span>
                </div>
                <div className="flex items-center gap-1">
                  {isEditing ? (
                    <button
                      onClick={handleSaveEdit}
                      className="px-2 py-0.5 text-[10px] bg-accent text-white rounded hover:bg-accent-hover transition"
                    >
                      Done
                    </button>
                  ) : (
                    <button
                      onClick={() => setEditing(profile.name)}
                      className="px-2 py-0.5 text-[10px] text-gray-400 hover:text-white transition"
                    >
                      Edit
                    </button>
                  )}
                  {!isDefault && (
                    <button
                      onClick={() => handleRemove(profile.name)}
                      className="text-gray-500 hover:text-danger transition text-xs px-1"
                    >
                      &#10005;
                    </button>
                  )}
                </div>
              </div>

              {isEditing && (
                <div className="px-3 py-2 space-y-2">
                  <div className="flex items-center gap-2">
                    <label className="text-[10px] text-gray-500 w-20">Shell path</label>
                    <input
                      type="text"
                      value={profile.shell}
                      onChange={(e) => handleUpdate(profile.name, 'shell', e.target.value)}
                      className="flex-1 bg-surface-0 border border-surface-3 rounded px-2 py-1 text-xs text-gray-300 font-mono"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-[10px] text-gray-500 w-20">Startup cmd</label>
                    <input
                      type="text"
                      value={profile.startupCommand}
                      onChange={(e) => handleUpdate(profile.name, 'startupCommand', e.target.value)}
                      placeholder="e.g., source venv/bin/activate"
                      className="flex-1 bg-surface-0 border border-surface-3 rounded px-2 py-1 text-xs text-gray-300 font-mono placeholder-gray-600"
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

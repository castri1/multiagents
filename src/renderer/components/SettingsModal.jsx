import React, { useState } from 'react';
import EnvVarsEditor from './EnvVarsEditor';
import ShellProfiles from './ShellProfiles';
import KeyboardShortcuts from './KeyboardShortcuts';

const SETTINGS_SECTIONS = [
  { id: 'env', label: 'Environment', icon: '⚙', component: EnvVarsEditor },
  { id: 'profiles', label: 'Shell Profiles', icon: '$', component: ShellProfiles },
  { id: 'shortcuts', label: 'Keyboard Shortcuts', icon: '⌨', component: KeyboardShortcuts },
];

export default function SettingsModal({ project, onClose }) {
  const [activeSection, setActiveSection] = useState('env');

  const ActiveComponent = SETTINGS_SECTIONS.find(s => s.id === activeSection)?.component;

  const handleBackdropKeyDown = (e) => {
    if (e.key === 'Escape' || e.key === 'Enter') {
      onClose();
    }
  };

  const handleModalKeyDown = (e) => {
    e.stopPropagation();
  };

  return (
    <button
      type="button"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 w-full h-full"
      onClick={onClose}
      onKeyDown={handleBackdropKeyDown}
      aria-label="Close settings"
    >
      <div
        className="bg-surface-1 border border-surface-3 rounded-lg shadow-xl w-[720px] max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleModalKeyDown}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <div className="px-5 py-4 border-b border-surface-3 flex items-center justify-between">
          <h2 id="settings-title" className="text-sm font-semibold text-white">Settings</h2>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-white text-lg">×</button>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Sidebar */}
          <div className="w-48 border-r border-surface-3 bg-surface-0/50 py-2">
            {SETTINGS_SECTIONS.map((section) => (
              <button
                type="button"
                key={section.id}
                onClick={() => setActiveSection(section.id)}
                className={`w-full px-4 py-2.5 text-xs text-left flex items-center gap-2 transition ${
                  activeSection === section.id
                    ? 'bg-accent/10 text-white border-r-2 border-accent'
                    : 'text-gray-400 hover:bg-surface-2 hover:text-gray-200'
                }`}
              >
                <span className="w-4 text-center">{section.icon}</span>
                {section.label}
              </button>
            ))}
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto bg-surface-1">
            {ActiveComponent && <ActiveComponent project={project} />}
          </div>
        </div>
      </div>
    </button>
  );
}

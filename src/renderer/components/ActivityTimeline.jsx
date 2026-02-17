import React, { useState, useEffect, useCallback, useRef } from 'react';

// Event type configuration
const EVENT_TYPES = {
  'git-commit': { label: 'Commit', color: '#d29922', category: 'git' },
  'git-push': { label: 'Push', color: '#d29922', category: 'git' },
  'git-pull': { label: 'Pull', color: '#d29922', category: 'git' },
  'git-checkout': { label: 'Checkout', color: '#d29922', category: 'git' },
  'git-stash': { label: 'Stash', color: '#d29922', category: 'git' },
  'file-change': { label: 'File', color: '#58a6ff', category: 'files' },
  'terminal-command': { label: 'Terminal', color: '#3fb950', category: 'terminal' },
};

const FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'git', label: 'Git' },
  { id: 'files', label: 'Files' },
  { id: 'terminal', label: 'Terminal' },
];

// Icons for event types
function EventIcon({ type }) {
  const config = EVENT_TYPES[type] || { color: '#8b949e' };

  if (type.startsWith('git-')) {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={config.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="6" cy="6" r="3"></circle>
        <circle cx="6" cy="18" r="3"></circle>
        <line x1="6" y1="9" x2="6" y2="15"></line>
        {type === 'git-commit' && <polyline points="9 6 17 6"></polyline>}
        {type === 'git-push' && <polyline points="12 4 17 4 17 9"></polyline>}
        {type === 'git-pull' && <polyline points="17 9 17 4 12 4"></polyline>}
        {type === 'git-checkout' && <polyline points="9 18 17 18"></polyline>}
        {type === 'git-stash' && <rect x="12" y="10" width="8" height="8" rx="1"></rect>}
      </svg>
    );
  }

  if (type === 'file-change') {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={config.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
        <polyline points="14 2 14 8 20 8"></polyline>
      </svg>
    );
  }

  if (type === 'terminal-command') {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={config.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="4 17 10 11 4 5"></polyline>
        <line x1="12" y1="19" x2="20" y2="19"></line>
      </svg>
    );
  }

  // Default icon
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#8b949e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
    </svg>
  );
}

// Format a relative timestamp
function formatRelativeTime(timestamp) {
  const now = Date.now();
  const diff = now - timestamp;

  if (diff < 60000) return 'just now';
  if (diff < 3600000) {
    const mins = Math.floor(diff / 60000);
    return `${mins}m ago`;
  }
  if (diff < 86400000) {
    const hours = Math.floor(diff / 3600000);
    return `${hours}h ago`;
  }
  const days = Math.floor(diff / 86400000);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days}d ago`;

  const date = new Date(timestamp);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// Get the day group label for an event
function getDayGroup(timestamp) {
  const now = new Date();
  const eventDate = new Date(timestamp);

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 86400000;

  if (timestamp >= todayStart) return 'Today';
  if (timestamp >= yesterdayStart) return 'Yesterday';

  return eventDate.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

export default function ActivityTimeline({ project, projects }) {
  const [events, setEvents] = useState([]);
  const [filter, setFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('');
  const [searchText, setSearchText] = useState('');
  const [expandedEvent, setExpandedEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const refreshTimerRef = useRef(null);

  const loadEvents = useCallback(async () => {
    try {
      const timeline = await window.api.getActivityTimeline(500, projectFilter || undefined);
      setEvents(timeline || []);
    } catch (e) {
      console.error('Failed to load activity timeline:', e);
    } finally {
      setLoading(false);
    }
  }, [projectFilter]);

  // Initial load and auto-refresh every 30 seconds
  useEffect(() => {
    loadEvents();
    refreshTimerRef.current = setInterval(loadEvents, 30000);
    return () => {
      if (refreshTimerRef.current) {
        clearInterval(refreshTimerRef.current);
      }
    };
  }, [loadEvents]);

  const handleClearHistory = async () => {
    if (!window.confirm('Clear all activity history? This cannot be undone.')) return;
    try {
      await window.api.clearActivityTimeline();
      setEvents([]);
    } catch (e) {
      console.error('Failed to clear activity timeline:', e);
    }
  };

  // Filter events
  const filteredEvents = events.filter((event) => {
    // Category filter
    if (filter !== 'all') {
      const config = EVENT_TYPES[event.type];
      if (!config || config.category !== filter) return false;
    }
    // Text search
    if (searchText.trim()) {
      const lower = searchText.toLowerCase();
      const matchesDescription = event.description?.toLowerCase().includes(lower);
      const matchesProject = event.project?.toLowerCase().includes(lower);
      const matchesType = event.type?.toLowerCase().includes(lower);
      if (!matchesDescription && !matchesProject && !matchesType) return false;
    }
    return true;
  });

  // Group events by day
  const groupedEvents = [];
  let currentGroup = null;

  for (const event of filteredEvents) {
    const dayLabel = getDayGroup(event.timestamp);
    if (!currentGroup || currentGroup.label !== dayLabel) {
      currentGroup = { label: dayLabel, events: [] };
      groupedEvents.push(currentGroup);
    }
    currentGroup.events.push(event);
  }

  // Unique project names for filter dropdown
  const projectNames = [...new Set(events.map((e) => e.project).filter(Boolean))].sort();

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 py-3 border-b border-surface-3 bg-surface-1">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
              <polyline points="12 6 12 12 16 14"></polyline>
            </svg>
            Activity Timeline
          </h3>
          <div className="flex items-center gap-2">
            <button
              onClick={loadEvents}
              className="px-2 py-1 text-xs text-gray-400 hover:text-white border border-surface-3 rounded hover:border-gray-500 transition"
              title="Refresh"
            >
              Refresh
            </button>
            <button
              onClick={handleClearHistory}
              className="px-2 py-1 text-xs text-gray-500 hover:text-red-400 border border-surface-3 rounded hover:border-red-500/50 transition"
              title="Clear all history"
            >
              Clear History
            </button>
          </div>
        </div>

        {/* Search */}
        <input
          type="text"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="Search activity..."
          className="w-full px-3 py-1.5 bg-surface-0 border border-surface-3 rounded text-sm text-white placeholder-gray-600 focus:outline-none focus:border-accent mb-2"
        />

        {/* Filters row */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Category filter buttons */}
          <div className="flex rounded overflow-hidden border border-surface-3">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setFilter(opt.id)}
                className={`px-2.5 py-1 text-xs transition ${
                  filter === opt.id
                    ? 'bg-accent/20 text-accent font-medium'
                    : 'text-gray-500 hover:text-gray-300 hover:bg-surface-2'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Project filter dropdown */}
          {projectNames.length > 0 && (
            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="px-2 py-1 bg-surface-0 border border-surface-3 rounded text-xs text-gray-400 focus:outline-none focus:border-accent"
            >
              <option value="">All Projects</option>
              {projectNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}

          {/* Count */}
          <span className="text-xs text-gray-600 ml-auto">
            {filteredEvents.length} event{filteredEvents.length !== 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {/* Timeline content */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-gray-500 text-sm">
            Loading activity...
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-gray-500">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" className="mb-3 opacity-30">
              <circle cx="12" cy="12" r="10"></circle>
              <polyline points="12 6 12 12 16 14"></polyline>
            </svg>
            <p className="text-sm">No activity recorded yet</p>
            <p className="text-xs text-gray-600 mt-1">
              Git operations and terminal commands will appear here
            </p>
          </div>
        ) : (
          <div className="py-2">
            {groupedEvents.map((group) => (
              <div key={group.label}>
                {/* Day header */}
                <div className="sticky top-0 z-10 px-4 py-1.5 bg-surface-0/90 backdrop-blur-sm border-b border-surface-3/50">
                  <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">
                    {group.label}
                  </span>
                </div>

                {/* Events in this day group */}
                {group.events.map((event, idx) => {
                  const config = EVENT_TYPES[event.type] || { label: event.type, color: '#8b949e', category: 'other' };
                  const isExpanded = expandedEvent === event.id;

                  return (
                    <div
                      key={event.id || idx}
                      className={`relative group px-4 py-2.5 hover:bg-surface-2/50 transition cursor-pointer ${
                        isExpanded ? 'bg-surface-2/30' : ''
                      }`}
                      onClick={() => setExpandedEvent(isExpanded ? null : event.id)}
                    >
                      <div className="flex items-start gap-3">
                        {/* Timeline line + icon */}
                        <div className="flex flex-col items-center flex-shrink-0 pt-0.5">
                          <div
                            className="w-7 h-7 rounded-full flex items-center justify-center border"
                            style={{
                              borderColor: config.color + '40',
                              backgroundColor: config.color + '15',
                            }}
                          >
                            <EventIcon type={event.type} />
                          </div>
                          {/* Vertical connector line (not on last item in group) */}
                          {idx < group.events.length - 1 && (
                            <div className="w-px flex-1 bg-surface-3/60 mt-1 min-h-[8px]" />
                          )}
                        </div>

                        {/* Content */}
                        <div className="flex-1 min-w-0 pt-0.5">
                          <div className="flex items-center gap-2 mb-0.5">
                            <span
                              className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                              style={{
                                color: config.color,
                                backgroundColor: config.color + '15',
                              }}
                            >
                              {config.label}
                            </span>
                            {event.project && (
                              <span className="text-[10px] text-gray-600 truncate max-w-[120px]">
                                {event.project}
                              </span>
                            )}
                            <span className="text-[10px] text-gray-600 ml-auto flex-shrink-0">
                              {formatRelativeTime(event.timestamp)}
                            </span>
                          </div>
                          <p className="text-xs text-gray-300 truncate">
                            {event.description}
                          </p>

                          {/* Expanded details */}
                          {isExpanded && event.metadata && Object.keys(event.metadata).length > 0 && (
                            <div className="mt-2 p-2 bg-surface-0 border border-surface-3 rounded text-xs">
                              {event.metadata.message && (
                                <div className="mb-1">
                                  <span className="text-gray-500">Message: </span>
                                  <span className="text-gray-300 font-mono whitespace-pre-wrap">{event.metadata.message}</span>
                                </div>
                              )}
                              {event.metadata.branch && (
                                <div className="mb-1">
                                  <span className="text-gray-500">Branch: </span>
                                  <span className="text-gray-300 font-mono">{event.metadata.branch}</span>
                                </div>
                              )}
                              {event.metadata.commit && (
                                <div className="mb-1">
                                  <span className="text-gray-500">Commit: </span>
                                  <span className="text-gray-300 font-mono">{event.metadata.commit}</span>
                                </div>
                              )}
                              {event.metadata.command && (
                                <div className="mb-1">
                                  <span className="text-gray-500">Command: </span>
                                  <span className="text-gray-300 font-mono">{event.metadata.command}</span>
                                </div>
                              )}
                              {event.metadata.summary && (
                                <div className="mb-1">
                                  <span className="text-gray-500">Summary: </span>
                                  <span className="text-gray-300">
                                    {typeof event.metadata.summary === 'object'
                                      ? JSON.stringify(event.metadata.summary)
                                      : event.metadata.summary}
                                  </span>
                                </div>
                              )}
                              {event.metadata.filePath && (
                                <div>
                                  <span className="text-gray-500">File: </span>
                                  <span className="text-gray-300 font-mono">{event.metadata.filePath}</span>
                                </div>
                              )}
                              <div className="mt-1 pt-1 border-t border-surface-3">
                                <span className="text-gray-600">
                                  {new Date(event.timestamp).toLocaleString()}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

import React, { useState, useEffect, useCallback } from 'react';

export default function GlobalSearch({ projects, isOpen, onClose, onOpenFile }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selectedProject, setSelectedProject] = useState('all');

  const performSearch = useCallback(async () => {
    if (!query.trim() || query.length < 2) {
      setResults([]);
      return;
    }

    setSearching(true);
    const allResults = [];

    const projectsToSearch = selectedProject === 'all'
      ? projects
      : projects.filter(p => p.id === selectedProject);

    for (const project of projectsToSearch) {
      try {
        // Use ripgrep if available, otherwise fallback to recursive file reading
        const files = await window.api.readDirRecursive(project.path, project.id);
        
        for (const filePath of files.slice(0, 100)) { // Limit to first 100 files
          try {
            const fullPath = `${project.path}/${filePath}`;
            const result = await window.api.readFile(fullPath);
            if (result.content && result.content.toLowerCase().includes(query.toLowerCase())) {
              // Find line numbers
              const lines = result.content.split('\n');
              const matches = [];
              lines.forEach((line, idx) => {
                if (line.toLowerCase().includes(query.toLowerCase())) {
                  matches.push({ line: idx + 1, text: line.trim().slice(0, 100) });
                }
              });
              
              if (matches.length > 0) {
                allResults.push({
                  project: project.name,
                  projectId: project.id,
                  file: filePath,
                  fullPath: fullPath,
                  matches: matches.slice(0, 3), // Show first 3 matches
                });
              }
            }
          } catch (e) {
            // Skip files that can't be read
          }
        }
      } catch (e) {
        console.error('Search failed for project:', project.name, e);
      }
    }

    setResults(allResults.slice(0, 50)); // Limit total results
    setSearching(false);
  }, [query, projects, selectedProject]);

  useEffect(() => {
    if (isOpen && query.length >= 2) {
      const timeout = setTimeout(performSearch, 300);
      return () => clearTimeout(timeout);
    }
  }, [query, isOpen, performSearch]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="bg-surface-1 border border-surface-3 rounded-lg shadow-xl w-[800px] max-h-[80vh] flex flex-col">
        <div className="px-4 py-3 border-b border-surface-3">
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search across all files..."
              className="flex-1 px-3 py-2 bg-surface-0 border border-surface-3 rounded text-sm text-white placeholder-gray-600 focus:outline-none focus:border-accent"
              autoFocus
            />
            <select
              value={selectedProject}
              onChange={(e) => setSelectedProject(e.target.value)}
              className="px-3 py-2 bg-surface-0 border border-surface-3 rounded text-sm text-white focus:outline-none focus:border-accent"
            >
              <option value="all">All Projects</option>
              {projects.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-white text-lg"
            >
              ×
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-2">
          {searching ? (
            <div className="px-4 py-8 text-center text-gray-500 text-sm">
              Searching...
            </div>
          ) : results.length === 0 ? (
            <div className="px-4 py-8 text-center text-gray-500 text-sm">
              {query.length < 2 ? 'Type at least 2 characters to search' : 'No results found'}
            </div>
          ) : (
            <div className="divide-y divide-surface-3">
              {results.map((result, idx) => (
                <div key={idx} className="px-4 py-3 hover:bg-surface-2">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs text-gray-500">{result.project}</span>
                    <span className="text-xs text-accent">{result.file}</span>
                  </div>
                  {result.matches.map((match, mIdx) => (
                    <button
                      key={mIdx}
                      onClick={() => {
                        onOpenFile(result.projectId, result.fullPath);
                        onClose();
                      }}
                      className="w-full text-left text-xs text-gray-400 hover:text-white py-1 font-mono truncate"
                    >
                      <span className="text-gray-600">{match.line}:</span>{' '}
                      {match.text}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-4 py-2 border-t border-surface-3 text-xs text-gray-500 flex justify-between">
          <span>{results.length} results</span>
          <span>Press Esc to close</span>
        </div>
      </div>
    </div>
  );
}

import React, { useState, useEffect, useCallback } from 'react';

export default function GitBlameView({ projectPath, filePath }) {
  const [blameData, setBlameData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadBlame = useCallback(async () => {
    if (!projectPath || !filePath) return;
    setLoading(true);
    try {
      const result = await window.api.gitBlame(projectPath, filePath);
      if (result.success) {
        setBlameData(result.lines || []);
      } else {
        setError(result.error);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [projectPath, filePath]);

  useEffect(() => {
    loadBlame();
  }, [loadBlame]);

  if (loading) {
    return <div className="text-gray-500 text-sm p-4">Loading blame data...</div>;
  }

  if (error) {
    return <div className="text-red-500 text-sm p-4">Error: {error}</div>;
  }

  if (blameData.length === 0) {
    return <div className="text-gray-500 text-sm p-4">No blame data available</div>;
  }

  return (
    <div className="flex flex-col h-full bg-surface-0">
      <div className="flex items-center justify-between px-4 py-2 border-b border-surface-3 bg-surface-1">
        <h3 className="text-sm font-semibold text-gray-200">Git Blame: {filePath}</h3>
        <button
          onClick={loadBlame}
          className="text-xs text-gray-400 hover:text-white transition"
        >
          Refresh
        </button>
      </div>
      <div className="flex-1 overflow-auto">
        <table className="w-full text-xs">
          <thead className="bg-surface-1 text-gray-400 sticky top-0">
            <tr>
              <th className="px-2 py-1 text-left">Commit</th>
              <th className="px-2 py-1 text-left">Author</th>
              <th className="px-2 py-1 text-left">Date</th>
              <th className="px-2 py-1 text-left">Line</th>
              <th className="px-2 py-1 text-left">Content</th>
            </tr>
          </thead>
          <tbody>
            {blameData.map((line, idx) => (
              <tr key={idx} className="border-b border-surface-3 hover:bg-surface-1">
                <td className="px-2 py-1 font-mono text-accent">{line.commit?.slice(0, 8)}</td>
                <td className="px-2 py-1 text-gray-300">{line.author}</td>
                <td className="px-2 py-1 text-gray-400">{new Date(line.date).toLocaleDateString()}</td>
                <td className="px-2 py-1 text-gray-500 text-right">{line.lineNumber}</td>
                <td className="px-2 py-1 text-gray-200 font-mono">{line.content}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

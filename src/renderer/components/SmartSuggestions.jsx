import React, { useState, useEffect, useMemo } from 'react';

const FRAMEWORK_DETECTORS = {
  'package.json': { type: 'node', label: 'Node.js' },
  'Cargo.toml': { type: 'rust', label: 'Rust' },
  'go.mod': { type: 'go', label: 'Go' },
  'requirements.txt': { type: 'python', label: 'Python' },
  'Pipfile': { type: 'python', label: 'Python (Pipenv)' },
  'pyproject.toml': { type: 'python', label: 'Python' },
  'Gemfile': { type: 'ruby', label: 'Ruby' },
  'Makefile': { type: 'make', label: 'Make' },
  'docker-compose.yml': { type: 'docker', label: 'Docker Compose' },
  'docker-compose.yaml': { type: 'docker', label: 'Docker Compose' },
  'Dockerfile': { type: 'docker', label: 'Docker' },
};

const FRAMEWORK_COMMANDS = {
  node: [
    { cmd: 'npm install', label: 'Install dependencies' },
    { cmd: 'npm start', label: 'Start dev server' },
    { cmd: 'npm test', label: 'Run tests' },
    { cmd: 'npm run build', label: 'Build for production' },
    { cmd: 'npm run lint', label: 'Run linter' },
  ],
  rust: [
    { cmd: 'cargo build', label: 'Build project' },
    { cmd: 'cargo run', label: 'Build and run' },
    { cmd: 'cargo test', label: 'Run tests' },
    { cmd: 'cargo check', label: 'Type check' },
    { cmd: 'cargo clippy', label: 'Run linter' },
  ],
  go: [
    { cmd: 'go build ./...', label: 'Build project' },
    { cmd: 'go run .', label: 'Run project' },
    { cmd: 'go test ./...', label: 'Run tests' },
    { cmd: 'go mod tidy', label: 'Tidy modules' },
  ],
  python: [
    { cmd: 'pip install -r requirements.txt', label: 'Install deps' },
    { cmd: 'python -m pytest', label: 'Run tests' },
    { cmd: 'python main.py', label: 'Run main' },
    { cmd: 'python -m venv venv && source venv/bin/activate', label: 'Create virtualenv' },
  ],
  ruby: [
    { cmd: 'bundle install', label: 'Install gems' },
    { cmd: 'bundle exec rails server', label: 'Start Rails server' },
    { cmd: 'bundle exec rspec', label: 'Run tests' },
  ],
  make: [
    { cmd: 'make', label: 'Build (default target)' },
    { cmd: 'make clean', label: 'Clean build' },
    { cmd: 'make test', label: 'Run tests' },
  ],
  docker: [
    { cmd: 'docker-compose up', label: 'Start services' },
    { cmd: 'docker-compose up -d', label: 'Start in background' },
    { cmd: 'docker-compose down', label: 'Stop services' },
    { cmd: 'docker-compose logs -f', label: 'Follow logs' },
    { cmd: 'docker-compose build', label: 'Build images' },
  ],
};

export default function SmartSuggestions({ project, onRunCommand }) {
  const [detectedTypes, setDetectedTypes] = useState([]);
  const [packageScripts, setPackageScripts] = useState({});
  const [commandHistory, setCommandHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!project?.path) return;
    const detect = async () => {
      setLoading(true);
      try {
        const entries = await window.api.readDir(project.path);
        const fileNames = entries.map((e) => e.name);
        const types = [];

        for (const [file, info] of Object.entries(FRAMEWORK_DETECTORS)) {
          if (fileNames.includes(file)) {
            types.push(info);
          }
        }
        setDetectedTypes(types);

        // Parse package.json scripts if node project
        if (fileNames.includes('package.json')) {
          try {
            const result = await window.api.readFile(project.path + '/package.json');
            if (result.content) {
              const pkg = JSON.parse(result.content);
              setPackageScripts(pkg.scripts || {});
            }
          } catch { /* ignore */ }
        }

        // Load command history
        const history = await window.api.commandHistoryGet?.() || [];
        setCommandHistory(history.slice(0, 10));
      } catch { /* ignore */ }
      setLoading(false);
    };
    detect();
  }, [project?.path]);

  const suggestions = useMemo(() => {
    const result = [];

    // Package.json scripts
    for (const [name, script] of Object.entries(packageScripts)) {
      result.push({
        category: 'npm scripts',
        cmd: `npm run ${name}`,
        label: `${name}: ${script}`,
      });
    }

    // Framework commands
    for (const type of detectedTypes) {
      const cmds = FRAMEWORK_COMMANDS[type.type] || [];
      for (const c of cmds) {
        if (!result.some((r) => r.cmd === c.cmd)) {
          result.push({ category: type.label, ...c });
        }
      }
    }

    return result;
  }, [detectedTypes, packageScripts]);

  if (loading) {
    return <div className="p-4 text-xs text-gray-500">Detecting project type...</div>;
  }

  return (
    <div className="p-4">
      <h3 className="text-sm font-semibold text-gray-300 mb-3">Smart Suggestions</h3>

      {detectedTypes.length > 0 && (
        <div className="flex gap-1.5 mb-4">
          {detectedTypes.map((t) => (
            <span key={t.type} className="px-2 py-0.5 text-[10px] bg-accent/10 text-accent rounded">
              {t.label}
            </span>
          ))}
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="mb-4">
          <h4 className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold mb-2">
            Suggested Commands
          </h4>
          <div className="space-y-1">
            {suggestions.map((s, i) => (
              <div
                key={i}
                onClick={() => onRunCommand(s.cmd, s.label)}
                className="flex items-center justify-between px-3 py-1.5 rounded cursor-pointer hover:bg-surface-2 transition group"
              >
                <div className="min-w-0">
                  <span className="text-xs text-gray-300 font-mono">{s.cmd}</span>
                  <span className="text-[10px] text-gray-500 ml-2">{s.label}</span>
                </div>
                <span className="text-[10px] text-gray-600 group-hover:text-accent transition">Run</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {commandHistory.length > 0 && (
        <div>
          <h4 className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold mb-2">
            Recent Commands
          </h4>
          <div className="space-y-1">
            {commandHistory.map((cmd, i) => (
              <div
                key={i}
                onClick={() => onRunCommand(cmd)}
                className="flex items-center justify-between px-3 py-1.5 rounded cursor-pointer hover:bg-surface-2 transition group"
              >
                <span className="text-xs text-gray-400 font-mono truncate">{cmd}</span>
                <span className="text-[10px] text-gray-600 group-hover:text-accent transition">Run</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {suggestions.length === 0 && commandHistory.length === 0 && (
        <p className="text-xs text-gray-600 py-4">No suggestions available for this project.</p>
      )}
    </div>
  );
}

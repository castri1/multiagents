/**
 * Built-in command snippets library organized by category.
 * Each snippet has: command, description, category, and optional variables.
 * Variables represent parts of the command users should fill in.
 */

const BUILTIN_SNIPPETS = [
  // ─── Git ───
  {
    id: 'git-stash',
    command: 'git stash',
    description: 'Stash uncommitted changes',
    category: 'Git',
    variables: [],
  },
  {
    id: 'git-stash-pop',
    command: 'git stash pop',
    description: 'Apply and remove last stash',
    category: 'Git',
    variables: [],
  },
  {
    id: 'git-log-oneline',
    command: 'git log --oneline -20',
    description: 'Show last 20 commits in compact format',
    category: 'Git',
    variables: [],
  },
  {
    id: 'git-branch-all',
    command: 'git branch -a',
    description: 'List all local and remote branches',
    category: 'Git',
    variables: [],
  },
  {
    id: 'git-remote-verbose',
    command: 'git remote -v',
    description: 'Show remote repository URLs',
    category: 'Git',
    variables: [],
  },
  {
    id: 'git-diff-stat',
    command: 'git diff --stat',
    description: 'Show file-level diff summary',
    category: 'Git',
    variables: [],
  },
  {
    id: 'git-reset-soft',
    command: 'git reset --soft HEAD~1',
    description: 'Undo last commit, keep changes staged',
    category: 'Git',
    variables: [],
  },
  {
    id: 'git-cherry-pick',
    command: 'git cherry-pick <commit>',
    description: 'Apply a specific commit to current branch',
    category: 'Git',
    variables: [{ name: 'commit', placeholder: 'commit hash' }],
  },
  {
    id: 'git-rebase-interactive',
    command: 'git rebase -i HEAD~<count>',
    description: 'Interactive rebase for last N commits',
    category: 'Git',
    variables: [{ name: 'count', placeholder: 'number of commits' }],
  },
  {
    id: 'git-log-graph',
    command: 'git log --oneline --graph --all',
    description: 'Show commit graph for all branches',
    category: 'Git',
    variables: [],
  },
  {
    id: 'git-clean-dry',
    command: 'git clean -fd --dry-run',
    description: 'Preview untracked files to be removed',
    category: 'Git',
    variables: [],
  },
  {
    id: 'git-blame',
    command: 'git blame <file>',
    description: 'Show line-by-line author annotations',
    category: 'Git',
    variables: [{ name: 'file', placeholder: 'file path' }],
  },

  // ─── Docker ───
  {
    id: 'docker-ps-all',
    command: 'docker ps -a',
    description: 'List all containers (running and stopped)',
    category: 'Docker',
    variables: [],
  },
  {
    id: 'docker-images',
    command: 'docker images',
    description: 'List local Docker images',
    category: 'Docker',
    variables: [],
  },
  {
    id: 'docker-compose-up',
    command: 'docker compose up -d',
    description: 'Start services in detached mode',
    category: 'Docker',
    variables: [],
  },
  {
    id: 'docker-compose-down',
    command: 'docker compose down',
    description: 'Stop and remove containers',
    category: 'Docker',
    variables: [],
  },
  {
    id: 'docker-system-prune',
    command: 'docker system prune -a',
    description: 'Remove all unused images, containers, and networks',
    category: 'Docker',
    variables: [],
  },
  {
    id: 'docker-logs',
    command: 'docker logs -f <container>',
    description: 'Follow container logs in real-time',
    category: 'Docker',
    variables: [{ name: 'container', placeholder: 'container name or ID' }],
  },
  {
    id: 'docker-exec',
    command: 'docker exec -it <container> sh',
    description: 'Open interactive shell in running container',
    category: 'Docker',
    variables: [{ name: 'container', placeholder: 'container name or ID' }],
  },
  {
    id: 'docker-build',
    command: 'docker build -t <tag> .',
    description: 'Build image from Dockerfile in current directory',
    category: 'Docker',
    variables: [{ name: 'tag', placeholder: 'image:tag' }],
  },
  {
    id: 'docker-volume-ls',
    command: 'docker volume ls',
    description: 'List all Docker volumes',
    category: 'Docker',
    variables: [],
  },
  {
    id: 'docker-network-ls',
    command: 'docker network ls',
    description: 'List all Docker networks',
    category: 'Docker',
    variables: [],
  },

  // ─── npm/yarn ───
  {
    id: 'npm-install',
    command: 'npm install',
    description: 'Install all project dependencies',
    category: 'npm',
    variables: [],
  },
  {
    id: 'npm-run-build',
    command: 'npm run build',
    description: 'Run the build script',
    category: 'npm',
    variables: [],
  },
  {
    id: 'npm-run-dev',
    command: 'npm run dev',
    description: 'Start development server',
    category: 'npm',
    variables: [],
  },
  {
    id: 'npm-outdated',
    command: 'npm outdated',
    description: 'Check for outdated packages',
    category: 'npm',
    variables: [],
  },
  {
    id: 'npm-audit',
    command: 'npm audit',
    description: 'Run security vulnerability audit',
    category: 'npm',
    variables: [],
  },
  {
    id: 'npm-audit-fix',
    command: 'npm audit fix',
    description: 'Fix known security vulnerabilities',
    category: 'npm',
    variables: [],
  },
  {
    id: 'npx-command',
    command: 'npx <command>',
    description: 'Execute an npm package binary',
    category: 'npm',
    variables: [{ name: 'command', placeholder: 'package/command' }],
  },
  {
    id: 'yarn-add-dev',
    command: 'yarn add -D <pkg>',
    description: 'Add a dev dependency with Yarn',
    category: 'npm',
    variables: [{ name: 'pkg', placeholder: 'package name' }],
  },
  {
    id: 'npm-ls-depth',
    command: 'npm ls --depth=0',
    description: 'List top-level installed packages',
    category: 'npm',
    variables: [],
  },
  {
    id: 'npm-cache-clean',
    command: 'npm cache clean --force',
    description: 'Clear the npm cache',
    category: 'npm',
    variables: [],
  },

  // ─── System ───
  {
    id: 'ps-grep',
    command: 'ps aux | grep <process>',
    description: 'Find running processes by name',
    category: 'System',
    variables: [{ name: 'process', placeholder: 'process name' }],
  },
  {
    id: 'lsof-port',
    command: 'lsof -i :<port>',
    description: 'Find which process is using a port',
    category: 'System',
    variables: [{ name: 'port', placeholder: 'port number' }],
  },
  {
    id: 'kill-pid',
    command: 'kill -9 <pid>',
    description: 'Force kill a process by PID',
    category: 'System',
    variables: [{ name: 'pid', placeholder: 'process ID' }],
  },
  {
    id: 'du-summary',
    command: 'du -sh *',
    description: 'Show disk usage of items in current directory',
    category: 'System',
    variables: [],
  },
  {
    id: 'df-human',
    command: 'df -h',
    description: 'Show disk space usage in human-readable format',
    category: 'System',
    variables: [],
  },
  {
    id: 'top',
    command: 'top',
    description: 'Monitor system processes in real-time',
    category: 'System',
    variables: [],
  },
  {
    id: 'htop',
    command: 'htop',
    description: 'Interactive process viewer (requires install)',
    category: 'System',
    variables: [],
  },
  {
    id: 'free-memory',
    command: 'free -h',
    description: 'Display memory usage',
    category: 'System',
    variables: [],
  },
  {
    id: 'uptime',
    command: 'uptime',
    description: 'Show system uptime and load averages',
    category: 'System',
    variables: [],
  },
  {
    id: 'env-vars',
    command: 'env | sort',
    description: 'List all environment variables sorted',
    category: 'System',
    variables: [],
  },

  // ─── Network ───
  {
    id: 'curl-verbose',
    command: 'curl -v <url>',
    description: 'Make HTTP request with verbose output',
    category: 'Network',
    variables: [{ name: 'url', placeholder: 'URL' }],
  },
  {
    id: 'curl-json',
    command: 'curl -s <url> | jq .',
    description: 'Fetch JSON and pretty-print with jq',
    category: 'Network',
    variables: [{ name: 'url', placeholder: 'URL' }],
  },
  {
    id: 'ping-host',
    command: 'ping <host>',
    description: 'Test connectivity to a host',
    category: 'Network',
    variables: [{ name: 'host', placeholder: 'hostname or IP' }],
  },
  {
    id: 'netstat-listen',
    command: 'netstat -tlnp',
    description: 'List listening TCP ports',
    category: 'Network',
    variables: [],
  },
  {
    id: 'ss-listen',
    command: 'ss -tlnp',
    description: 'List listening TCP sockets (modern)',
    category: 'Network',
    variables: [],
  },
  {
    id: 'dig-domain',
    command: 'dig <domain>',
    description: 'DNS lookup for a domain',
    category: 'Network',
    variables: [{ name: 'domain', placeholder: 'domain name' }],
  },
  {
    id: 'nslookup-domain',
    command: 'nslookup <domain>',
    description: 'Query DNS name server',
    category: 'Network',
    variables: [{ name: 'domain', placeholder: 'domain name' }],
  },
  {
    id: 'wget-file',
    command: 'wget <url>',
    description: 'Download a file from URL',
    category: 'Network',
    variables: [{ name: 'url', placeholder: 'URL' }],
  },
  {
    id: 'curl-post-json',
    command: 'curl -X POST -H "Content-Type: application/json" -d \'<json>\' <url>',
    description: 'Send a JSON POST request',
    category: 'Network',
    variables: [
      { name: 'json', placeholder: '{"key": "value"}' },
      { name: 'url', placeholder: 'URL' },
    ],
  },

  // ─── Files ───
  {
    id: 'find-by-name',
    command: 'find . -name "<pattern>"',
    description: 'Find files by name pattern',
    category: 'Files',
    variables: [{ name: 'pattern', placeholder: '*.ext' }],
  },
  {
    id: 'grep-recursive',
    command: 'grep -rn "<pattern>" .',
    description: 'Search file contents recursively with line numbers',
    category: 'Files',
    variables: [{ name: 'pattern', placeholder: 'search text' }],
  },
  {
    id: 'tar-compress',
    command: 'tar -czf <archive>.tar.gz <dir>',
    description: 'Create a gzipped tar archive',
    category: 'Files',
    variables: [
      { name: 'archive', placeholder: 'archive name' },
      { name: 'dir', placeholder: 'directory' },
    ],
  },
  {
    id: 'tar-extract',
    command: 'tar -xzf <archive>.tar.gz',
    description: 'Extract a gzipped tar archive',
    category: 'Files',
    variables: [{ name: 'archive', placeholder: 'archive name' }],
  },
  {
    id: 'chmod-executable',
    command: 'chmod +x <script>',
    description: 'Make a file executable',
    category: 'Files',
    variables: [{ name: 'script', placeholder: 'script.sh' }],
  },
  {
    id: 'ln-symlink',
    command: 'ln -s <target> <link>',
    description: 'Create a symbolic link',
    category: 'Files',
    variables: [
      { name: 'target', placeholder: 'target path' },
      { name: 'link', placeholder: 'link name' },
    ],
  },
  {
    id: 'wc-lines',
    command: 'wc -l <file>',
    description: 'Count lines in a file',
    category: 'Files',
    variables: [{ name: 'file', placeholder: 'file path' }],
  },
  {
    id: 'find-large-files',
    command: 'find . -type f -size +100M',
    description: 'Find files larger than 100MB',
    category: 'Files',
    variables: [],
  },
  {
    id: 'tree-dirs',
    command: 'tree -L 2 -d',
    description: 'Show directory tree 2 levels deep',
    category: 'Files',
    variables: [],
  },

  // ─── Python ───
  {
    id: 'python-venv',
    command: 'python -m venv .venv',
    description: 'Create a Python virtual environment',
    category: 'Python',
    variables: [],
  },
  {
    id: 'python-activate',
    command: 'source .venv/bin/activate',
    description: 'Activate Python virtual environment',
    category: 'Python',
    variables: [],
  },
  {
    id: 'pip-install-req',
    command: 'pip install -r requirements.txt',
    description: 'Install dependencies from requirements.txt',
    category: 'Python',
    variables: [],
  },
  {
    id: 'pip-freeze',
    command: 'pip freeze > requirements.txt',
    description: 'Export installed packages to requirements.txt',
    category: 'Python',
    variables: [],
  },
  {
    id: 'pip-install-pkg',
    command: 'pip install <package>',
    description: 'Install a Python package',
    category: 'Python',
    variables: [{ name: 'package', placeholder: 'package name' }],
  },
  {
    id: 'python-test',
    command: 'python -m pytest',
    description: 'Run tests with pytest',
    category: 'Python',
    variables: [],
  },
  {
    id: 'python-http-server',
    command: 'python -m http.server <port>',
    description: 'Start a simple HTTP server',
    category: 'Python',
    variables: [{ name: 'port', placeholder: '8000' }],
  },
  {
    id: 'pip-list',
    command: 'pip list',
    description: 'List installed Python packages',
    category: 'Python',
    variables: [],
  },
];

// All built-in categories in display order
const CATEGORIES = ['Git', 'Docker', 'npm', 'System', 'Network', 'Files', 'Python'];

function getBuiltinSnippets() {
  return BUILTIN_SNIPPETS;
}

function getCategories() {
  return CATEGORIES;
}

module.exports = { getBuiltinSnippets, getCategories };

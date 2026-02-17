const simpleGit = require('simple-git');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

async function getGitStatus(projectPath) {
  try {
    const git = simpleGit(projectPath);
    const isRepo = await git.checkIsRepo();
    if (!isRepo) return { isRepo: false };

    const status = await git.status();
    return {
      isRepo: true,
      current: status.current,
      tracking: status.tracking,
      staged: status.staged,
      modified: status.modified,
      not_added: status.not_added,
      deleted: status.deleted,
      conflicted: status.conflicted,
      ahead: status.ahead,
      behind: status.behind,
      files: status.files.map((f) => ({
        path: f.path,
        index: f.index,
        working_dir: f.working_dir,
      })),
    };
  } catch (e) {
    return { isRepo: false, error: e.message };
  }
}

async function getGitDiff(projectPath, filePath) {
  try {
    const git = simpleGit(projectPath);
    const diff = await git.diff([filePath]);
    if (!diff) {
      const stagedDiff = await git.diff(['--cached', filePath]);
      return stagedDiff || '(no changes)';
    }
    return diff;
  } catch (e) {
    return `Error: ${e.message}`;
  }
}

async function getGitStagedDiff(projectPath, filePath) {
  try {
    const git = simpleGit(projectPath);
    const diff = await git.diff(['--cached', filePath]);
    return diff || '(no staged changes)';
  } catch (e) {
    return `Error: ${e.message}`;
  }
}

async function getGitLog(projectPath, count = 10) {
  try {
    const git = simpleGit(projectPath);
    const isRepo = await git.checkIsRepo();
    if (!isRepo) return [];

    const log = await git.log({ maxCount: count });
    return log.all.map((entry) => ({
      hash: entry.hash.slice(0, 8),
      message: entry.message,
      author: entry.author_name,
      date: entry.date,
    }));
  } catch (e) {
    return [];
  }
}

async function gitStage(projectPath, filePath) {
  try {
    const git = simpleGit(projectPath);
    await git.add(filePath);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitStageAll(projectPath) {
  try {
    const git = simpleGit(projectPath);
    await git.add('-A');
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitUnstage(projectPath, filePath) {
  try {
    const git = simpleGit(projectPath);
    await git.reset(['HEAD', '--', filePath]);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitUnstageAll(projectPath) {
  try {
    const git = simpleGit(projectPath);
    await git.reset(['HEAD']);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitCommit(projectPath, message) {
  try {
    if (!message || message.trim().length === 0) {
      return { success: false, error: 'Commit message cannot be empty' };
    }
    const git = simpleGit(projectPath);
    const result = await git.commit(message.trim());
    return {
      success: true,
      summary: {
        branch: result.branch,
        commit: result.commit,
        summary: result.summary,
      },
    };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitPush(projectPath) {
  try {
    const git = simpleGit(projectPath);
    const status = await git.status();
    if (!status.tracking) {
      await git.push(['--set-upstream', 'origin', status.current]);
    } else {
      await git.push();
    }
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitPull(projectPath) {
  try {
    const git = simpleGit(projectPath);
    const result = await git.pull();
    return {
      success: true,
      summary: {
        changes: result.summary.changes,
        insertions: result.summary.insertions,
        deletions: result.summary.deletions,
      },
    };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitDiscard(projectPath, filePath) {
  try {
    const git = simpleGit(projectPath);
    const status = await git.status();
    const fileStatus = status.files.find((f) => f.path === filePath);
    if (fileStatus && fileStatus.index === '?' && fileStatus.working_dir === '?') {
      await git.clean('f', ['--', filePath]);
    } else {
      await git.checkout(['--', filePath]);
    }
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitDiscardAll(projectPath) {
  try {
    const git = simpleGit(projectPath);
    await git.checkout(['--', '.']);
    await git.clean('f', ['-d']);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitBranches(projectPath) {
  try {
    const git = simpleGit(projectPath);
    const isRepo = await git.checkIsRepo();
    if (!isRepo) return { branches: [], current: null };

    const summary = await git.branch(['-a', '-v']);
    const branches = [];
    for (const [name, info] of Object.entries(summary.branches)) {
      // Parse ahead/behind from tracking info
      let ahead = 0, behind = 0;
      if (!name.startsWith('remotes/')) {
        try {
          const tracking = await git.raw(['rev-list', '--left-right', '--count', `${name}...${name}@{upstream}`]);
          const parts = tracking.trim().split(/\s+/);
          ahead = parseInt(parts[0]) || 0;
          behind = parseInt(parts[1]) || 0;
        } catch { /* no upstream */ }
      }
      branches.push({
        name,
        current: info.current,
        commit: info.commit,
        label: info.label,
        isRemote: name.startsWith('remotes/'),
        ahead,
        behind,
      });
    }
    return { branches, current: summary.current };
  } catch (e) {
    return { branches: [], current: null, error: e.message };
  }
}

async function gitCheckout(projectPath, branchName, force = false) {
  try {
    const git = simpleGit(projectPath);
    const args = [branchName];
    if (force) args.unshift('-f');
    await git.checkout(args);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitCreateBranch(projectPath, branchName, startPoint) {
  try {
    const git = simpleGit(projectPath);
    const args = [branchName];
    if (startPoint) args.push(startPoint);
    await git.checkoutBranch(branchName, startPoint || 'HEAD');
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitDeleteBranch(projectPath, branchName, force = false) {
  try {
    const git = simpleGit(projectPath);
    await git.deleteLocalBranch(branchName, force);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitStash(projectPath) {
  try {
    const git = simpleGit(projectPath);
    await git.stash();
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitStashPop(projectPath) {
  try {
    const git = simpleGit(projectPath);
    await git.stash(['pop']);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitStashList(projectPath) {
  try {
    const git = simpleGit(projectPath);
    const stashList = await git.stashList();
    return {
      success: true,
      stashes: stashList.all.map((stash, index) => ({
        index: index,
        message: stash.message,
        hash: stash.hash.slice(0, 8),
        date: stash.date,
        author: stash.author_name,
      })),
    };
  } catch (e) {
    return { success: false, stashes: [], error: e.message };
  }
}

async function gitStashApply(projectPath, stashIndex = 0) {
  try {
    const git = simpleGit(projectPath);
    await git.stash(['apply', `stash@{${stashIndex}}`]);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitStashDrop(projectPath, stashIndex = 0) {
  try {
    const git = simpleGit(projectPath);
    await git.stash(['drop', `stash@{${stashIndex}}`]);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitStashPushWithMessage(projectPath, message) {
  try {
    const git = simpleGit(projectPath);
    await git.stash(['push', '-m', message]);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitApplyPatch(projectPath, patch, reverse = false) {
  try {
    const git = simpleGit(projectPath);
    const gitDir = path.join(projectPath, '.git');
    const tempDir = path.join(gitDir, 'multiconsole-temp');

    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    const tempPatchFile = path.join(tempDir, `patch-${Date.now()}.diff`);
    fs.writeFileSync(tempPatchFile, patch, 'utf-8');

    try {
      const args = reverse ? ['--reverse', tempPatchFile] : [tempPatchFile];
      await git.applyPatch(args);
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    } finally {
      try {
        fs.unlinkSync(tempPatchFile);
      } catch (e) {
        // Ignore cleanup errors
      }
    }
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function gitStagePatch(projectPath, filePath, selectedLines) {
  try {
    const git = simpleGit(projectPath);
    const diff = await git.diff([filePath]);
    if (!diff) {
      return { success: false, error: 'No diff available' };
    }

    const lines = diff.split('\n');
    const headers = [];
    const hunks = [];
    let currentHunk = null;
    let inHunk = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('@@')) {
        break;
      }
      headers.push(line);
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (line.startsWith('@@')) {
        inHunk = true;
        currentHunk = {
          header: line,
          lines: [],
          oldStart: 0,
          oldCount: 0,
          newStart: 0,
          newCount: 0,
        };

        const match = line.match(/@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
        if (match) {
          currentHunk.oldStart = parseInt(match[1], 10);
          currentHunk.oldCount = parseInt(match[2] || '1', 10);
          currentHunk.newStart = parseInt(match[3], 10);
          currentHunk.newCount = parseInt(match[4] || '1', 10);
        }

        hunks.push(currentHunk);
        continue;
      }

      if (inHunk && currentHunk) {
        if (line.startsWith('@@') || line.startsWith('diff --git')) {
          inHunk = false;
          currentHunk = null;
          i--;
        } else {
          currentHunk.lines.push(line);
        }
      }
    }

    const partialPatch = [...headers];
    let hasSelectedContent = false;

    for (const hunk of hunks) {
      const hunkLines = [];
      let oldLine = hunk.oldStart;
      let newLine = hunk.newStart;
      let selectedInHunk = false;

      for (const line of hunk.lines) {
        const isSelected = selectedLines.includes(newLine) || selectedLines.includes(oldLine);

        if (line.startsWith('+')) {
          if (isSelected) {
            hunkLines.push(line);
            hasSelectedContent = true;
            selectedInHunk = true;
          }
          newLine++;
        } else if (line.startsWith('-')) {
          if (isSelected) {
            hunkLines.push(line);
            hasSelectedContent = true;
            selectedInHunk = true;
          }
          oldLine++;
        } else if (line.startsWith(' ')) {
          hunkLines.push(line);
          oldLine++;
          newLine++;
        } else if (line.startsWith('\\')) {
          if (hunkLines.length > 0) {
            hunkLines.push(line);
          }
        }
      }

      if (selectedInHunk && hunkLines.length > 0) {
        const oldAdditions = hunkLines.filter((l) => l.startsWith('-')).length;
        const newAdditions = hunkLines.filter((l) => l.startsWith('+')).length;
        const contextLines = hunkLines.filter((l) => l.startsWith(' ')).length;

        const newOldCount = oldAdditions + contextLines;
        const newNewCount = newAdditions + contextLines;

        const newHeader = `@@ -${hunk.oldStart}${newOldCount === 1 ? '' : ',' + newOldCount} +${hunk.newStart}${newNewCount === 1 ? '' : ',' + newNewCount} @@`;

        partialPatch.push(newHeader);
        partialPatch.push(...hunkLines);
      }
    }

    if (!hasSelectedContent) {
      return { success: false, error: 'No lines selected for staging' };
    }

    const gitDir = path.join(projectPath, '.git');
    const tempDir = path.join(gitDir, 'multiconsole-temp');

    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    const tempPatchFile = path.join(tempDir, `partial-${Date.now()}.diff`);
    fs.writeFileSync(tempPatchFile, partialPatch.join('\n'), 'utf-8');

    try {
      await git.applyPatch([tempPatchFile, '--cached']);
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    } finally {
      try {
        fs.unlinkSync(tempPatchFile);
      } catch (e) {
        // Ignore cleanup errors
      }
    }
  } catch (e) {
    return { success: false, error: e.message };
  }
}

// Check if gh CLI is available
function isGhAvailable() {
  try {
    execSync('gh --version', { encoding: 'utf-8', timeout: 5000, stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

async function getRemoteUrl(projectPath) {
  try {
    const git = simpleGit(projectPath);
    const url = await git.remote(['get-url', 'origin']);
    const trimmed = (url || '').trim();
    // Parse GitHub/GitLab URL from SSH or HTTPS format
    // SSH: git@github.com:user/repo.git
    // HTTPS: https://github.com/user/repo.git
    let owner = '', repo = '', host = '';
    const sshMatch = trimmed.match(/^git@([^:]+):([^/]+)\/(.+?)(?:\.git)?$/);
    const httpsMatch = trimmed.match(/^https?:\/\/([^/]+)\/([^/]+)\/(.+?)(?:\.git)?$/);
    if (sshMatch) {
      host = sshMatch[1];
      owner = sshMatch[2];
      repo = sshMatch[3];
    } else if (httpsMatch) {
      host = httpsMatch[1];
      owner = httpsMatch[2];
      repo = httpsMatch[3];
    }
    return {
      success: true,
      url: trimmed,
      host,
      owner,
      repo,
      isGitHub: host.includes('github'),
      isGitLab: host.includes('gitlab'),
    };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function listPullRequests(projectPath, stateFilter = 'open') {
  try {
    if (!isGhAvailable()) {
      return { success: false, error: 'gh_not_installed' };
    }
    const stateArg = stateFilter === 'all' ? '--state all' : `--state ${stateFilter}`;
    const output = execSync(
      `gh pr list ${stateArg} --json number,title,author,state,headRefName,url,createdAt,labels --limit 30`,
      { cwd: projectPath, encoding: 'utf-8', timeout: 15000, stdio: ['pipe', 'pipe', 'pipe'] }
    );
    const prs = JSON.parse(output || '[]');
    return { success: true, pullRequests: prs };
  } catch (e) {
    const msg = e.message || '';
    if (msg.includes('gh_not_installed') || msg.includes('not found') || msg.includes('ENOENT')) {
      return { success: false, error: 'gh_not_installed' };
    }
    if (msg.includes('not a git repository')) {
      return { success: false, error: 'Not a git repository' };
    }
    // gh might return error for repos without remotes or non-GitHub repos
    return { success: false, error: msg.slice(0, 500) };
  }
}

async function getPullRequestDetail(projectPath, prNumber) {
  try {
    if (!isGhAvailable()) {
      return { success: false, error: 'gh_not_installed' };
    }
    const output = execSync(
      `gh pr view ${prNumber} --json number,title,body,author,state,headRefName,baseRefName,url,additions,deletions,files,reviews,comments`,
      { cwd: projectPath, encoding: 'utf-8', timeout: 15000, stdio: ['pipe', 'pipe', 'pipe'] }
    );
    const pr = JSON.parse(output);
    return { success: true, pullRequest: pr };
  } catch (e) {
    return { success: false, error: (e.message || '').slice(0, 500) };
  }
}

async function checkoutPullRequest(projectPath, prNumber) {
  try {
    if (!isGhAvailable()) {
      return { success: false, error: 'gh_not_installed' };
    }
    execSync(`gh pr checkout ${prNumber}`, {
      cwd: projectPath,
      encoding: 'utf-8',
      timeout: 30000,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return { success: true };
  } catch (e) {
    return { success: false, error: (e.message || '').slice(0, 500) };
  }
}

async function getPrDiff(projectPath, prNumber) {
  try {
    if (!isGhAvailable()) {
      return { success: false, error: 'gh_not_installed' };
    }
    const output = execSync(`gh pr diff ${prNumber}`, {
      cwd: projectPath,
      encoding: 'utf-8',
      timeout: 15000,
      maxBuffer: 10 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return { success: true, diff: output };
  } catch (e) {
    return { success: false, error: (e.message || '').slice(0, 500) };
  }
}

module.exports = {
  getGitStatus,
  getGitDiff,
  getGitStagedDiff,
  getGitLog,
  gitStage,
  gitStageAll,
  gitUnstage,
  gitUnstageAll,
  gitCommit,
  gitPush,
  gitPull,
  gitDiscard,
  gitDiscardAll,
  gitBranches,
  gitCheckout,
  gitCreateBranch,
  gitDeleteBranch,
  gitStash,
  gitStashPop,
  gitStashList,
  gitStashApply,
  gitStashDrop,
  gitStashPushWithMessage,
  gitApplyPatch,
  gitStagePatch,
  getRemoteUrl,
  listPullRequests,
  getPullRequestDetail,
  checkoutPullRequest,
  getPrDiff,
};

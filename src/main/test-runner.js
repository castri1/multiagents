const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

/**
 * Detect the test framework used in a project by examining config files.
 * @param {string} projectPath - Absolute path to the project directory
 * @returns {{ framework: string|null, command: string|null, configFile: string|null }}
 */
function detectTestFramework(projectPath) {
  // Check package.json for JS test frameworks
  try {
    const pkgPath = path.join(projectPath, 'package.json');
    const pkgContent = fs.readFileSync(pkgPath, 'utf-8');
    const pkg = JSON.parse(pkgContent);

    const allDeps = {
      ...(pkg.dependencies || {}),
      ...(pkg.devDependencies || {}),
    };
    const scripts = pkg.scripts || {};
    const scriptValues = Object.values(scripts).join(' ');

    // Check in priority order (more specific first)
    if (allDeps['vitest'] || scriptValues.includes('vitest')) {
      return { framework: 'vitest', command: getTestCommand(projectPath, 'vitest'), configFile: 'package.json' };
    }
    if (allDeps['jest'] || scriptValues.includes('jest') || pkg.jest) {
      return { framework: 'jest', command: getTestCommand(projectPath, 'jest'), configFile: 'package.json' };
    }
    if (allDeps['mocha'] || scriptValues.includes('mocha')) {
      return { framework: 'mocha', command: getTestCommand(projectPath, 'mocha'), configFile: 'package.json' };
    }
    if (allDeps['ava'] || scriptValues.includes('ava')) {
      return { framework: 'ava', command: getTestCommand(projectPath, 'ava'), configFile: 'package.json' };
    }
    if (allDeps['playwright'] || allDeps['@playwright/test']) {
      return { framework: 'playwright', command: getTestCommand(projectPath, 'playwright'), configFile: 'package.json' };
    }
    if (allDeps['cypress']) {
      return { framework: 'cypress', command: getTestCommand(projectPath, 'cypress'), configFile: 'package.json' };
    }
  } catch {
    // No package.json or parse error — try other frameworks
  }

  // Check for pytest
  const pytestConfigs = ['pytest.ini', 'setup.cfg', 'pyproject.toml'];
  for (const configFile of pytestConfigs) {
    const configPath = path.join(projectPath, configFile);
    try {
      const content = fs.readFileSync(configPath, 'utf-8');
      if (configFile === 'setup.cfg' && content.includes('[tool:pytest]')) {
        return { framework: 'pytest', command: getTestCommand(projectPath, 'pytest'), configFile };
      }
      if (configFile === 'pyproject.toml' && content.includes('[tool.pytest')) {
        return { framework: 'pytest', command: getTestCommand(projectPath, 'pytest'), configFile };
      }
      if (configFile === 'pytest.ini') {
        return { framework: 'pytest', command: getTestCommand(projectPath, 'pytest'), configFile };
      }
    } catch {
      // File doesn't exist — continue
    }
  }

  // Also check for requirements.txt or any *.py test files as a fallback for pytest
  try {
    const reqPath = path.join(projectPath, 'requirements.txt');
    const content = fs.readFileSync(reqPath, 'utf-8');
    if (content.includes('pytest')) {
      return { framework: 'pytest', command: getTestCommand(projectPath, 'pytest'), configFile: 'requirements.txt' };
    }
  } catch { /* ignore */ }

  // Check for Cargo.toml (Rust)
  try {
    fs.accessSync(path.join(projectPath, 'Cargo.toml'));
    return { framework: 'cargo', command: getTestCommand(projectPath, 'cargo'), configFile: 'Cargo.toml' };
  } catch { /* ignore */ }

  // Check for go.mod (Go)
  try {
    fs.accessSync(path.join(projectPath, 'go.mod'));
    return { framework: 'go', command: getTestCommand(projectPath, 'go'), configFile: 'go.mod' };
  } catch { /* ignore */ }

  return { framework: null, command: null, configFile: null };
}

/**
 * Returns the appropriate test command for a framework with JSON/structured output flags.
 * @param {string} projectPath - Absolute path to the project
 * @param {string} framework - The detected framework name
 * @param {object} [options] - Optional flags
 * @param {string} [options.testFile] - Specific test file to run
 * @param {boolean} [options.failedOnly] - Re-run only failed tests
 * @returns {string} The command string
 */
function getTestCommand(projectPath, framework, options = {}) {
  const { testFile, failedOnly } = options;

  switch (framework) {
    case 'jest': {
      let cmd = 'npx jest --json';
      if (testFile) cmd += ` "${testFile}"`;
      if (failedOnly) cmd += ' --onlyFailures';
      return cmd;
    }
    case 'mocha': {
      let cmd = 'npx mocha --reporter json';
      if (testFile) cmd += ` "${testFile}"`;
      return cmd;
    }
    case 'vitest': {
      let cmd = 'npx vitest run --reporter json';
      if (testFile) cmd += ` "${testFile}"`;
      return cmd;
    }
    case 'ava': {
      let cmd = 'npx ava --tap';
      if (testFile) cmd += ` "${testFile}"`;
      return cmd;
    }
    case 'playwright': {
      let cmd = 'npx playwright test --reporter=json';
      if (testFile) cmd += ` "${testFile}"`;
      return cmd;
    }
    case 'cypress': {
      let cmd = 'npx cypress run --reporter json';
      if (testFile) cmd += ` --spec "${testFile}"`;
      return cmd;
    }
    case 'pytest': {
      let cmd = 'python -m pytest --tb=short -q';
      if (testFile) cmd += ` "${testFile}"`;
      if (failedOnly) cmd += ' --lf';
      return cmd;
    }
    case 'cargo': {
      let cmd = 'cargo test';
      if (testFile) cmd += ` ${testFile}`;
      cmd += ' -- --format=json -Z unstable-options 2>&1 || cargo test';
      if (testFile) cmd += ` ${testFile}`;
      return 'cargo test' + (testFile ? ` ${testFile}` : '') + ' 2>&1';
    }
    case 'go': {
      let cmd = 'go test -v';
      if (testFile) {
        cmd += ` ./${testFile}`;
      } else {
        cmd += ' ./...';
      }
      return cmd;
    }
    default:
      return null;
  }
}

/**
 * Parse test output into a unified format.
 * @param {string} framework - The framework that produced the output
 * @param {string} output - The raw test output (stdout)
 * @param {string} stderr - The raw stderr output
 * @param {number} exitCode - Process exit code
 * @returns {{ total: number, passed: number, failed: number, skipped: number, duration: number, tests: Array<{name: string, status: string, duration: number, error: string|null}> }}
 */
function parseTestResults(framework, output, stderr = '', exitCode = 0) {
  const result = {
    total: 0,
    passed: 0,
    failed: 0,
    skipped: 0,
    duration: 0,
    tests: [],
  };

  try {
    switch (framework) {
      case 'jest':
        return parseJestResults(output);
      case 'mocha':
        return parseMochaResults(output);
      case 'vitest':
        return parseVitestResults(output);
      case 'pytest':
        return parsePytestResults(output, stderr);
      case 'go':
        return parseGoResults(output);
      case 'cargo':
        return parseCargoResults(output, stderr);
      case 'ava':
        return parseTapResults(output);
      case 'playwright':
        return parsePlaywrightResults(output);
      default:
        return parseGenericResults(output, exitCode);
    }
  } catch (e) {
    // If parsing fails, return a generic result
    return parseGenericResults(output, exitCode);
  }
}

function parseJestResults(output) {
  // Jest --json outputs a JSON blob. It may be preceded by console output.
  // Find the JSON portion
  const jsonMatch = output.match(/(\{[\s\S]*"testResults"[\s\S]*\})\s*$/);
  if (!jsonMatch) return parseGenericResults(output, 1);

  const data = JSON.parse(jsonMatch[1]);
  const tests = [];
  let totalDuration = 0;

  for (const suite of (data.testResults || [])) {
    for (const test of (suite.assertionResults || [])) {
      const status = test.status === 'passed' ? 'passed' :
                     test.status === 'failed' ? 'failed' :
                     test.status === 'pending' ? 'skipped' : test.status;
      tests.push({
        name: test.ancestorTitles.concat(test.title).join(' > '),
        status,
        duration: test.duration || 0,
        error: test.failureMessages?.join('\n') || null,
        suite: suite.testFilePath ? path.basename(suite.testFilePath) : null,
      });
    }
    totalDuration += suite.perfStats?.runtime || 0;
  }

  return {
    total: data.numTotalTests || tests.length,
    passed: data.numPassedTests || tests.filter(t => t.status === 'passed').length,
    failed: data.numFailedTests || tests.filter(t => t.status === 'failed').length,
    skipped: data.numPendingTests || tests.filter(t => t.status === 'skipped').length,
    duration: totalDuration,
    tests,
  };
}

function parseMochaResults(output) {
  const jsonMatch = output.match(/(\{[\s\S]*"stats"[\s\S]*\})\s*$/);
  if (!jsonMatch) return parseGenericResults(output, 1);

  const data = JSON.parse(jsonMatch[1]);
  const tests = [];

  function extractTests(items, prefix = '') {
    for (const item of items) {
      if (item.tests) {
        for (const test of item.tests) {
          tests.push({
            name: prefix ? `${prefix} > ${test.fullTitle || test.title}` : (test.fullTitle || test.title),
            status: test.err && Object.keys(test.err).length > 0 ? 'failed' : 'passed',
            duration: test.duration || 0,
            error: test.err?.message ? `${test.err.message}\n${test.err.stack || ''}` : null,
            suite: item.title || null,
          });
        }
      }
      if (item.suites) {
        extractTests(item.suites, prefix ? `${prefix} > ${item.title}` : item.title);
      }
    }
  }

  if (data.passes) {
    for (const t of data.passes) {
      tests.push({
        name: t.fullTitle || t.title,
        status: 'passed',
        duration: t.duration || 0,
        error: null,
        suite: null,
      });
    }
  }
  if (data.failures) {
    for (const t of data.failures) {
      tests.push({
        name: t.fullTitle || t.title,
        status: 'failed',
        duration: t.duration || 0,
        error: t.err?.message ? `${t.err.message}\n${t.err.stack || ''}` : null,
        suite: null,
      });
    }
  }
  if (data.pending) {
    for (const t of data.pending) {
      tests.push({
        name: t.fullTitle || t.title,
        status: 'skipped',
        duration: 0,
        error: null,
        suite: null,
      });
    }
  }

  const stats = data.stats || {};
  return {
    total: stats.tests || tests.length,
    passed: stats.passes || tests.filter(t => t.status === 'passed').length,
    failed: stats.failures || tests.filter(t => t.status === 'failed').length,
    skipped: stats.pending || tests.filter(t => t.status === 'skipped').length,
    duration: stats.duration || 0,
    tests,
  };
}

function parseVitestResults(output) {
  // Vitest --reporter json outputs similar to Jest
  const jsonMatch = output.match(/(\{[\s\S]*"testResults"[\s\S]*\})\s*$/);
  if (!jsonMatch) return parseGenericResults(output, 1);

  // Vitest JSON format is very similar to Jest
  return parseJestResults(output);
}

function parsePytestResults(output, stderr = '') {
  const combined = output + '\n' + stderr;
  const tests = [];

  // Parse individual test lines: path/test.py::test_name PASSED/FAILED/SKIPPED
  const testLineRegex = /^(.+?::[\w\[\]]+)\s+(PASSED|FAILED|ERROR|SKIPPED)/gm;
  let match;
  while ((match = testLineRegex.exec(combined)) !== null) {
    const name = match[1];
    const rawStatus = match[2].toLowerCase();
    const status = rawStatus === 'error' ? 'failed' : rawStatus;
    tests.push({
      name,
      status,
      duration: 0,
      error: null,
      suite: name.split('::')[0] || null,
    });
  }

  // Parse FAILURES section for error details
  const failureSection = combined.match(/={3,} FAILURES ={3,}([\s\S]*?)(?:={3,}|$)/);
  if (failureSection) {
    const failureBlocks = failureSection[1].split(/_{3,}/);
    for (const block of failureBlocks) {
      const nameMatch = block.match(/(\S+::\S+)/);
      if (nameMatch) {
        const failedTest = tests.find(t => t.name === nameMatch[1] && t.status === 'failed');
        if (failedTest) {
          failedTest.error = block.trim().slice(0, 2000);
        }
      }
    }
  }

  // Parse summary line: "X passed, Y failed, Z skipped in Ns"
  const summaryMatch = combined.match(
    /(?:(\d+)\s+passed)?[,\s]*(?:(\d+)\s+failed)?[,\s]*(?:(\d+)\s+(?:error|errors))?[,\s]*(?:(\d+)\s+skipped)?[,\s]*(?:in\s+([\d.]+)s)?/
  );

  let passed = tests.filter(t => t.status === 'passed').length;
  let failed = tests.filter(t => t.status === 'failed').length;
  let skipped = tests.filter(t => t.status === 'skipped').length;
  let duration = 0;

  if (summaryMatch) {
    if (summaryMatch[1]) passed = parseInt(summaryMatch[1], 10);
    if (summaryMatch[2]) failed = parseInt(summaryMatch[2], 10);
    if (summaryMatch[3]) failed += parseInt(summaryMatch[3], 10);
    if (summaryMatch[4]) skipped = parseInt(summaryMatch[4], 10);
    if (summaryMatch[5]) duration = Math.round(parseFloat(summaryMatch[5]) * 1000);
  }

  return {
    total: passed + failed + skipped,
    passed,
    failed,
    skipped,
    duration,
    tests,
  };
}

function parseGoResults(output) {
  const tests = [];
  const lines = output.split('\n');
  let totalDuration = 0;

  for (const line of lines) {
    // --- PASS: TestName (0.00s)
    // --- FAIL: TestName (0.00s)
    // --- SKIP: TestName (0.00s)
    const testMatch = line.match(/---\s+(PASS|FAIL|SKIP):\s+(\S+)\s+\(([\d.]+)s\)/);
    if (testMatch) {
      const status = testMatch[1] === 'PASS' ? 'passed' :
                     testMatch[1] === 'FAIL' ? 'failed' : 'skipped';
      const duration = Math.round(parseFloat(testMatch[3]) * 1000);
      tests.push({
        name: testMatch[2],
        status,
        duration,
        error: null,
        suite: null,
      });
      continue;
    }

    // ok  package-name  0.123s
    // FAIL  package-name  0.123s
    const pkgMatch = line.match(/^(ok|FAIL)\s+(\S+)\s+([\d.]+)s/);
    if (pkgMatch) {
      totalDuration += Math.round(parseFloat(pkgMatch[3]) * 1000);
      // If tests weren't individually listed, create a package-level entry
      if (tests.length === 0 || !tests.some(t => t.suite === pkgMatch[2])) {
        // Mark suite for existing tests
        for (const t of tests) {
          if (!t.suite) t.suite = pkgMatch[2];
        }
      }
    }
  }

  // Collect failure output for failed tests
  let currentFailTest = null;
  let failOutput = '';
  for (const line of lines) {
    const failStart = line.match(/---\s+FAIL:\s+(\S+)/);
    if (failStart) {
      if (currentFailTest && failOutput) {
        const t = tests.find(t => t.name === currentFailTest);
        if (t) t.error = failOutput.trim().slice(0, 2000);
      }
      currentFailTest = failStart[1];
      failOutput = '';
      continue;
    }
    if (currentFailTest) {
      if (line.match(/---\s+(PASS|FAIL|SKIP):|^(ok|FAIL)\s+/)) {
        const t = tests.find(t => t.name === currentFailTest);
        if (t) t.error = failOutput.trim().slice(0, 2000);
        currentFailTest = null;
        failOutput = '';
      } else {
        failOutput += line + '\n';
      }
    }
  }
  if (currentFailTest && failOutput) {
    const t = tests.find(t => t.name === currentFailTest);
    if (t) t.error = failOutput.trim().slice(0, 2000);
  }

  return {
    total: tests.length,
    passed: tests.filter(t => t.status === 'passed').length,
    failed: tests.filter(t => t.status === 'failed').length,
    skipped: tests.filter(t => t.status === 'skipped').length,
    duration: totalDuration,
    tests,
  };
}

function parseCargoResults(output, stderr = '') {
  const combined = output + '\n' + stderr;
  const tests = [];
  let totalDuration = 0;

  const lines = combined.split('\n');
  for (const line of lines) {
    // test module::test_name ... ok
    // test module::test_name ... FAILED
    // test module::test_name ... ignored
    const testMatch = line.match(/^test\s+(\S+)\s+\.\.\.\s+(ok|FAILED|ignored)/);
    if (testMatch) {
      const status = testMatch[2] === 'ok' ? 'passed' :
                     testMatch[2] === 'FAILED' ? 'failed' : 'skipped';
      tests.push({
        name: testMatch[1],
        status,
        duration: 0,
        error: null,
        suite: testMatch[1].split('::').slice(0, -1).join('::') || null,
      });
    }

    // test result: ok. X passed; Y failed; Z ignored; ... finished in Ns
    const summaryMatch = line.match(
      /test result:.*?(\d+)\s+passed;\s+(\d+)\s+failed;\s+(\d+)\s+ignored.*?finished in\s+([\d.]+)s/
    );
    if (summaryMatch) {
      totalDuration += Math.round(parseFloat(summaryMatch[4]) * 1000);
    }
  }

  // Parse failures section
  const failureSection = combined.match(/---- (.*?) stdout ----\n([\s\S]*?)(?=---- |$)/g);
  if (failureSection) {
    for (const block of failureSection) {
      const nameMatch = block.match(/---- (\S+) stdout ----/);
      if (nameMatch) {
        const failedTest = tests.find(t => t.name === nameMatch[1] && t.status === 'failed');
        if (failedTest) {
          failedTest.error = block.replace(/---- \S+ stdout ----\n/, '').trim().slice(0, 2000);
        }
      }
    }
  }

  return {
    total: tests.length,
    passed: tests.filter(t => t.status === 'passed').length,
    failed: tests.filter(t => t.status === 'failed').length,
    skipped: tests.filter(t => t.status === 'skipped').length,
    duration: totalDuration,
    tests,
  };
}

function parseTapResults(output) {
  // TAP (Test Anything Protocol) parser for AVA
  const tests = [];
  const lines = output.split('\n');
  let planTotal = 0;

  for (const line of lines) {
    // Plan: 1..N
    const planMatch = line.match(/^1\.\.(\d+)/);
    if (planMatch) {
      planTotal = parseInt(planMatch[1], 10);
      continue;
    }

    // ok N - test name
    // not ok N - test name
    const testMatch = line.match(/^(ok|not ok)\s+(\d+)\s+-?\s*(.*)/);
    if (testMatch) {
      const ok = testMatch[1] === 'ok';
      const name = testMatch[3] || `Test ${testMatch[2]}`;
      const isSkip = name.includes('# SKIP') || name.includes('# skip');
      const isTodo = name.includes('# TODO') || name.includes('# todo');

      tests.push({
        name: name.replace(/\s*#\s*(SKIP|TODO|skip|todo).*$/, '').trim(),
        status: isSkip || isTodo ? 'skipped' : (ok ? 'passed' : 'failed'),
        duration: 0,
        error: ok ? null : name,
        suite: null,
      });
    }
  }

  return {
    total: planTotal || tests.length,
    passed: tests.filter(t => t.status === 'passed').length,
    failed: tests.filter(t => t.status === 'failed').length,
    skipped: tests.filter(t => t.status === 'skipped').length,
    duration: 0,
    tests,
  };
}

function parsePlaywrightResults(output) {
  // Playwright --reporter=json outputs JSON
  try {
    const jsonMatch = output.match(/(\{[\s\S]*"suites"[\s\S]*\})\s*$/);
    if (!jsonMatch) return parseGenericResults(output, 1);

    const data = JSON.parse(jsonMatch[1]);
    const tests = [];
    let totalDuration = 0;

    function extractSuites(suites, prefix = '') {
      for (const suite of suites) {
        const suiteName = prefix ? `${prefix} > ${suite.title}` : suite.title;
        for (const spec of (suite.specs || [])) {
          for (const test of (spec.tests || [])) {
            for (const result of (test.results || [])) {
              tests.push({
                name: `${suiteName} > ${spec.title}`,
                status: result.status === 'passed' ? 'passed' :
                        result.status === 'failed' ? 'failed' : 'skipped',
                duration: result.duration || 0,
                error: result.error?.message || null,
                suite: suite.title,
              });
              totalDuration += result.duration || 0;
            }
          }
        }
        if (suite.suites) {
          extractSuites(suite.suites, suiteName);
        }
      }
    }

    extractSuites(data.suites || []);

    return {
      total: tests.length,
      passed: tests.filter(t => t.status === 'passed').length,
      failed: tests.filter(t => t.status === 'failed').length,
      skipped: tests.filter(t => t.status === 'skipped').length,
      duration: totalDuration,
      tests,
    };
  } catch {
    return parseGenericResults(output, 1);
  }
}

function parseGenericResults(output, exitCode = 0) {
  // Fallback: try to extract pass/fail counts from output
  const tests = [];
  const lines = output.split('\n');

  let passed = 0;
  let failed = 0;
  let skipped = 0;

  for (const line of lines) {
    // Look for common patterns
    const passMatch = line.match(/(\d+)\s+(?:pass(?:ed|ing)?|succeeded|ok)/i);
    const failMatch = line.match(/(\d+)\s+(?:fail(?:ed|ing|ure)?|error)/i);
    const skipMatch = line.match(/(\d+)\s+(?:skip(?:ped)?|pending|ignored)/i);

    if (passMatch) passed = Math.max(passed, parseInt(passMatch[1], 10));
    if (failMatch) failed = Math.max(failed, parseInt(failMatch[1], 10));
    if (skipMatch) skipped = Math.max(skipped, parseInt(skipMatch[1], 10));
  }

  const total = passed + failed + skipped;

  return {
    total: total || (exitCode === 0 ? 1 : 1),
    passed: total > 0 ? passed : (exitCode === 0 ? 1 : 0),
    failed: total > 0 ? failed : (exitCode === 0 ? 0 : 1),
    skipped,
    duration: 0,
    tests,
  };
}

// Active test processes - keyed by projectPath
const activeProcesses = new Map();

/**
 * Run tests for a project.
 * @param {string} projectPath
 * @param {string} framework
 * @param {object} [options]
 * @param {string} [options.testFile] - Specific file to test
 * @param {boolean} [options.failedOnly] - Re-run failed only
 * @param {function} [options.onOutput] - Callback for streaming output
 * @param {function} [options.onComplete] - Callback when tests finish
 * @returns {{ pid: number }}
 */
function runTests(projectPath, framework, options = {}) {
  // Kill existing process for this project if any
  stopTests(projectPath);

  const command = getTestCommand(projectPath, framework, options);
  if (!command) {
    if (options.onComplete) {
      options.onComplete({ error: 'Unknown test framework' });
    }
    return { pid: null };
  }

  // Determine shell and args based on platform
  const isWin = process.platform === 'win32';
  const shell = isWin ? 'cmd.exe' : '/bin/sh';
  const shellArgs = isWin ? ['/c', command] : ['-c', command];

  const child = spawn(shell, shellArgs, {
    cwd: projectPath,
    env: { ...process.env, FORCE_COLOR: '0', CI: 'true' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  let stdout = '';
  let stderr = '';

  child.stdout.on('data', (data) => {
    const text = data.toString('utf-8');
    stdout += text;
    if (options.onOutput) {
      options.onOutput(text);
    }
  });

  child.stderr.on('data', (data) => {
    const text = data.toString('utf-8');
    stderr += text;
    if (options.onOutput) {
      options.onOutput(text);
    }
  });

  child.on('close', (exitCode) => {
    activeProcesses.delete(projectPath);
    if (options.onComplete) {
      const results = parseTestResults(framework, stdout, stderr, exitCode);
      options.onComplete({
        exitCode,
        results,
        stdout,
        stderr,
      });
    }
  });

  child.on('error', (err) => {
    activeProcesses.delete(projectPath);
    if (options.onComplete) {
      options.onComplete({
        error: err.message,
        exitCode: -1,
        results: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 0, tests: [] },
        stdout,
        stderr,
      });
    }
  });

  activeProcesses.set(projectPath, child);
  return { pid: child.pid };
}

/**
 * Stop running test process for a project.
 * @param {string} projectPath
 * @returns {boolean}
 */
function stopTests(projectPath) {
  const child = activeProcesses.get(projectPath);
  if (child) {
    try {
      // Kill process tree on unix
      if (process.platform !== 'win32') {
        try {
          process.kill(-child.pid, 'SIGTERM');
        } catch {
          child.kill('SIGTERM');
        }
      } else {
        child.kill('SIGTERM');
      }
    } catch { /* already dead */ }
    activeProcesses.delete(projectPath);
    return true;
  }
  return false;
}

module.exports = {
  detectTestFramework,
  getTestCommand,
  parseTestResults,
  runTests,
  stopTests,
};

const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

/**
 * Database Browser backend (Task 67)
 * Supports SQLite (via sqlite3 CLI), PostgreSQL (via psql), and MySQL (via mysql CLI).
 * Uses CLI tools rather than Node.js drivers to avoid dependency issues.
 */

const MAX_QUERY_LIMIT = 1000;
const DEFAULT_QUERY_LIMIT = 100;
const QUERY_TIMEOUT = 15000; // 15 seconds

/**
 * Sanitize a limit value.
 */
function sanitizeLimit(limit) {
  const n = parseInt(limit, 10);
  if (isNaN(n) || n < 1) return DEFAULT_QUERY_LIMIT;
  return Math.min(n, MAX_QUERY_LIMIT);
}

/**
 * Escape a shell argument to prevent injection.
 */
function shellEscape(str) {
  if (!str) return "''";
  return "'" + str.replace(/'/g, "'\\''") + "'";
}

/**
 * Build environment variables for PostgreSQL connections.
 * We pass the password via PGPASSWORD env var to avoid it appearing in process lists.
 */
function buildPgEnv(config) {
  const env = { ...process.env };
  if (config.password) {
    env.PGPASSWORD = config.password;
  }
  return env;
}

/**
 * Build the base psql command arguments.
 */
function buildPsqlArgs(config, extraArgs = []) {
  const args = [];
  if (config.host) args.push('-h', config.host);
  if (config.port) args.push('-p', String(config.port));
  if (config.username) args.push('-U', config.username);
  if (config.database) args.push('-d', config.database);
  return [...args, ...extraArgs];
}

/**
 * Build the base mysql command arguments.
 * Password is passed via MYSQL_PWD env var.
 */
function buildMysqlEnv(config) {
  const env = { ...process.env };
  if (config.password) {
    env.MYSQL_PWD = config.password;
  }
  return env;
}

function buildMysqlArgs(config, extraArgs = []) {
  const args = [];
  if (config.host) args.push('-h', config.host);
  if (config.port) args.push('-P', String(config.port));
  if (config.username) args.push('-u', config.username);
  if (config.database) args.push(config.database);
  return [...args, ...extraArgs];
}

// ============================================================
// SQLite
// ============================================================

function sqliteTestConnection(config) {
  try {
    const filePath = config.filePath || config.database;
    if (!filePath) {
      return { success: false, error: 'File path is required for SQLite' };
    }
    if (!fs.existsSync(filePath)) {
      return { success: false, error: `File not found: ${filePath}` };
    }
    // Quick test: try to get the SQLite version
    const output = execSync(
      `sqlite3 ${shellEscape(filePath)} "SELECT sqlite_version();"`,
      { encoding: 'utf-8', timeout: 5000 }
    );
    return { success: true, version: `SQLite ${output.trim()}` };
  } catch (e) {
    return { success: false, error: e.message.includes('not found') ? 'sqlite3 CLI not installed' : e.message };
  }
}

function sqliteListDatabases(config) {
  // SQLite doesn't have multiple databases per file, return the file itself
  const filePath = config.filePath || config.database;
  const name = filePath ? path.basename(filePath) : 'unknown';
  return { success: true, databases: [name] };
}

function sqliteListTables(config) {
  try {
    const filePath = config.filePath || config.database;
    const output = execSync(
      `sqlite3 ${shellEscape(filePath)} ".tables"`,
      { encoding: 'utf-8', timeout: QUERY_TIMEOUT }
    );
    // .tables outputs space-separated table names, possibly multi-line
    const tables = output
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .sort();
    return { success: true, tables };
  } catch (e) {
    return { success: false, tables: [], error: e.message };
  }
}

function sqliteDescribeTable(config, tableName) {
  try {
    const filePath = config.filePath || config.database;
    // Use PRAGMA table_info for column details
    const output = execSync(
      `sqlite3 -json ${shellEscape(filePath)} "PRAGMA table_info(${shellEscape(tableName).slice(1, -1)});"`,
      { encoding: 'utf-8', timeout: QUERY_TIMEOUT }
    );
    let columns;
    try {
      columns = JSON.parse(output);
    } catch {
      // Fallback: parse non-JSON output
      const rawOutput = execSync(
        `sqlite3 -header -separator '|' ${shellEscape(filePath)} "PRAGMA table_info(${tableName});"`,
        { encoding: 'utf-8', timeout: QUERY_TIMEOUT }
      );
      const lines = rawOutput.trim().split('\n');
      if (lines.length < 2) return { success: true, columns: [] };
      const headers = lines[0].split('|');
      columns = lines.slice(1).map((line) => {
        const values = line.split('|');
        const obj = {};
        headers.forEach((h, i) => {
          obj[h] = values[i] || '';
        });
        return obj;
      });
    }
    const result = (columns || []).map((col) => ({
      name: col.name,
      type: col.type || 'TEXT',
      nullable: col.notnull === 0 || col.notnull === '0',
      defaultValue: col.dflt_value,
      primaryKey: col.pk === 1 || col.pk === '1',
    }));
    return { success: true, columns: result };
  } catch (e) {
    return { success: false, columns: [], error: e.message };
  }
}

function sqliteExecuteQuery(config, query, limit) {
  try {
    const filePath = config.filePath || config.database;
    const safeLimit = sanitizeLimit(limit);

    // Basic safety: reject dangerous statements
    const upperQuery = query.trim().toUpperCase();
    const dangerousKeywords = ['DROP ', 'DELETE ', 'UPDATE ', 'INSERT ', 'ALTER ', 'CREATE ', 'TRUNCATE ', 'REPLACE '];
    // Allow only SELECT, EXPLAIN, PRAGMA, WITH
    const safeStarts = ['SELECT', 'EXPLAIN', 'PRAGMA', 'WITH'];
    const isSafe = safeStarts.some((s) => upperQuery.startsWith(s));

    if (!isSafe) {
      return { success: false, rows: [], columns: [], error: 'Only SELECT, EXPLAIN, PRAGMA, and WITH queries are allowed' };
    }

    // Add LIMIT if not present and it's a SELECT
    let finalQuery = query.trim();
    if (finalQuery.endsWith(';')) {
      finalQuery = finalQuery.slice(0, -1);
    }
    if (upperQuery.startsWith('SELECT') || upperQuery.startsWith('WITH')) {
      if (!upperQuery.includes(' LIMIT ')) {
        finalQuery = `${finalQuery} LIMIT ${safeLimit}`;
      }
    }

    const output = execSync(
      `sqlite3 -json ${shellEscape(filePath)} ${shellEscape(finalQuery + ';')}`,
      { encoding: 'utf-8', timeout: QUERY_TIMEOUT, maxBuffer: 10 * 1024 * 1024 }
    );

    if (!output.trim()) {
      return { success: true, rows: [], columns: [], rowCount: 0 };
    }

    let rows;
    try {
      rows = JSON.parse(output);
    } catch {
      // Fallback for older sqlite3 without -json
      return sqliteExecuteQueryFallback(config, finalQuery + ';', filePath);
    }

    const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
    return {
      success: true,
      rows,
      columns,
      rowCount: rows.length,
    };
  } catch (e) {
    return { success: false, rows: [], columns: [], error: e.stderr || e.message };
  }
}

function sqliteExecuteQueryFallback(config, query, filePath) {
  try {
    const output = execSync(
      `sqlite3 -header -separator '\t' ${shellEscape(filePath)} ${shellEscape(query)}`,
      { encoding: 'utf-8', timeout: QUERY_TIMEOUT, maxBuffer: 10 * 1024 * 1024 }
    );
    if (!output.trim()) {
      return { success: true, rows: [], columns: [], rowCount: 0 };
    }
    const lines = output.trim().split('\n');
    const columns = lines[0].split('\t');
    const rows = lines.slice(1).map((line) => {
      const values = line.split('\t');
      const obj = {};
      columns.forEach((col, i) => {
        obj[col] = values[i] !== undefined ? values[i] : null;
      });
      return obj;
    });
    return { success: true, rows, columns, rowCount: rows.length };
  } catch (e) {
    return { success: false, rows: [], columns: [], error: e.stderr || e.message };
  }
}

function sqliteGetTablePreview(config, tableName, limit) {
  const safeLimit = sanitizeLimit(limit);
  return sqliteExecuteQuery(config, `SELECT * FROM "${tableName}" LIMIT ${safeLimit}`, safeLimit);
}

// ============================================================
// PostgreSQL
// ============================================================

function pgTestConnection(config) {
  try {
    const args = buildPsqlArgs(config, ['-c', 'SELECT version();', '-t', '-A']);
    const output = execSync(
      `psql ${args.map(shellEscape).join(' ')}`,
      { encoding: 'utf-8', timeout: 10000, env: buildPgEnv(config) }
    );
    return { success: true, version: output.trim() };
  } catch (e) {
    if (e.message.includes('not found') || e.message.includes('command not found')) {
      return { success: false, error: 'psql CLI not installed. Install PostgreSQL client tools.' };
    }
    return { success: false, error: e.stderr || e.message };
  }
}

function pgListDatabases(config) {
  try {
    const args = buildPsqlArgs(
      { ...config, database: 'postgres' },
      ['-c', 'SELECT datname FROM pg_database WHERE datistemplate = false ORDER BY datname;', '-t', '-A']
    );
    const output = execSync(
      `psql ${args.map(shellEscape).join(' ')}`,
      { encoding: 'utf-8', timeout: QUERY_TIMEOUT, env: buildPgEnv(config) }
    );
    const databases = output.trim().split('\n').filter(Boolean);
    return { success: true, databases };
  } catch (e) {
    return { success: false, databases: [], error: e.stderr || e.message };
  }
}

function pgListTables(config) {
  try {
    const query = `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;`;
    const args = buildPsqlArgs(config, ['-c', query, '-t', '-A']);
    const output = execSync(
      `psql ${args.map(shellEscape).join(' ')}`,
      { encoding: 'utf-8', timeout: QUERY_TIMEOUT, env: buildPgEnv(config) }
    );
    const tables = output.trim().split('\n').filter(Boolean);
    return { success: true, tables };
  } catch (e) {
    return { success: false, tables: [], error: e.stderr || e.message };
  }
}

function pgDescribeTable(config, tableName) {
  try {
    const query = `SELECT column_name, data_type, is_nullable, column_default,
      CASE WHEN tc.constraint_type = 'PRIMARY KEY' THEN true ELSE false END as is_pk
      FROM information_schema.columns c
      LEFT JOIN information_schema.key_column_usage kcu
        ON c.column_name = kcu.column_name AND c.table_name = kcu.table_name AND c.table_schema = kcu.table_schema
      LEFT JOIN information_schema.table_constraints tc
        ON kcu.constraint_name = tc.constraint_name AND tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = kcu.table_schema
      WHERE c.table_schema = 'public' AND c.table_name = '${tableName.replace(/'/g, "''")}'
      ORDER BY c.ordinal_position;`;
    const args = buildPsqlArgs(config, ['-c', query, '-t', '-A', '-F', '\t']);
    const output = execSync(
      `psql ${args.map(shellEscape).join(' ')}`,
      { encoding: 'utf-8', timeout: QUERY_TIMEOUT, env: buildPgEnv(config) }
    );
    const columns = output
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [name, type, nullable, defaultValue, isPk] = line.split('\t');
        return {
          name,
          type: type || 'unknown',
          nullable: nullable === 'YES',
          defaultValue: defaultValue || null,
          primaryKey: isPk === 't' || isPk === 'true',
        };
      });
    return { success: true, columns };
  } catch (e) {
    return { success: false, columns: [], error: e.stderr || e.message };
  }
}

function pgExecuteQuery(config, query, limit) {
  try {
    const safeLimit = sanitizeLimit(limit);
    const upperQuery = query.trim().toUpperCase();

    const safeStarts = ['SELECT', 'EXPLAIN', 'WITH', 'SHOW', 'TABLE'];
    const isSafe = safeStarts.some((s) => upperQuery.startsWith(s));
    if (!isSafe) {
      return { success: false, rows: [], columns: [], error: 'Only SELECT, EXPLAIN, WITH, SHOW, and TABLE queries are allowed' };
    }

    let finalQuery = query.trim();
    if (finalQuery.endsWith(';')) {
      finalQuery = finalQuery.slice(0, -1);
    }
    if ((upperQuery.startsWith('SELECT') || upperQuery.startsWith('WITH') || upperQuery.startsWith('TABLE')) && !upperQuery.includes(' LIMIT ')) {
      finalQuery = `${finalQuery} LIMIT ${safeLimit}`;
    }

    // Use psql with CSV output for easier parsing
    const args = buildPsqlArgs(config, ['-c', finalQuery + ';', '--csv', '-q']);
    const output = execSync(
      `psql ${args.map(shellEscape).join(' ')}`,
      { encoding: 'utf-8', timeout: QUERY_TIMEOUT, env: buildPgEnv(config), maxBuffer: 10 * 1024 * 1024 }
    );

    if (!output.trim()) {
      return { success: true, rows: [], columns: [], rowCount: 0 };
    }

    const parsed = parseCSV(output.trim());
    return {
      success: true,
      rows: parsed.rows,
      columns: parsed.columns,
      rowCount: parsed.rows.length,
    };
  } catch (e) {
    return { success: false, rows: [], columns: [], error: e.stderr || e.message };
  }
}

function pgGetTablePreview(config, tableName, limit) {
  const safeLimit = sanitizeLimit(limit);
  return pgExecuteQuery(config, `SELECT * FROM "${tableName}" LIMIT ${safeLimit}`, safeLimit);
}

// ============================================================
// MySQL
// ============================================================

function mysqlTestConnection(config) {
  try {
    const args = buildMysqlArgs(config, ['-e', 'SELECT VERSION();', '-N', '-s']);
    const output = execSync(
      `mysql ${args.map(shellEscape).join(' ')}`,
      { encoding: 'utf-8', timeout: 10000, env: buildMysqlEnv(config) }
    );
    return { success: true, version: `MySQL ${output.trim()}` };
  } catch (e) {
    if (e.message.includes('not found') || e.message.includes('command not found')) {
      return { success: false, error: 'mysql CLI not installed. Install MySQL client tools.' };
    }
    return { success: false, error: e.stderr || e.message };
  }
}

function mysqlListDatabases(config) {
  try {
    const args = buildMysqlArgs({ ...config, database: '' }, ['-e', 'SHOW DATABASES;', '-N', '-s']);
    const output = execSync(
      `mysql ${args.map(shellEscape).join(' ')}`,
      { encoding: 'utf-8', timeout: QUERY_TIMEOUT, env: buildMysqlEnv(config) }
    );
    const databases = output.trim().split('\n').filter(Boolean);
    return { success: true, databases };
  } catch (e) {
    return { success: false, databases: [], error: e.stderr || e.message };
  }
}

function mysqlListTables(config) {
  try {
    const args = buildMysqlArgs(config, ['-e', 'SHOW TABLES;', '-N', '-s']);
    const output = execSync(
      `mysql ${args.map(shellEscape).join(' ')}`,
      { encoding: 'utf-8', timeout: QUERY_TIMEOUT, env: buildMysqlEnv(config) }
    );
    const tables = output.trim().split('\n').filter(Boolean);
    return { success: true, tables };
  } catch (e) {
    return { success: false, tables: [], error: e.stderr || e.message };
  }
}

function mysqlDescribeTable(config, tableName) {
  try {
    const query = `SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_DEFAULT, COLUMN_KEY
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = '${(config.database || '').replace(/'/g, "''")}'
        AND TABLE_NAME = '${tableName.replace(/'/g, "''")}'
      ORDER BY ORDINAL_POSITION;`;
    const args = buildMysqlArgs(config, ['-e', query, '-N', '-s']);
    const output = execSync(
      `mysql ${args.map(shellEscape).join(' ')}`,
      { encoding: 'utf-8', timeout: QUERY_TIMEOUT, env: buildMysqlEnv(config) }
    );
    const columns = output
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const parts = line.split('\t');
        return {
          name: parts[0],
          type: parts[1] || 'unknown',
          nullable: parts[2] === 'YES',
          defaultValue: parts[3] === 'NULL' ? null : parts[3] || null,
          primaryKey: parts[4] === 'PRI',
        };
      });
    return { success: true, columns };
  } catch (e) {
    return { success: false, columns: [], error: e.stderr || e.message };
  }
}

function mysqlExecuteQuery(config, query, limit) {
  try {
    const safeLimit = sanitizeLimit(limit);
    const upperQuery = query.trim().toUpperCase();

    const safeStarts = ['SELECT', 'EXPLAIN', 'WITH', 'SHOW', 'DESCRIBE', 'DESC'];
    const isSafe = safeStarts.some((s) => upperQuery.startsWith(s));
    if (!isSafe) {
      return { success: false, rows: [], columns: [], error: 'Only SELECT, EXPLAIN, WITH, SHOW, and DESCRIBE queries are allowed' };
    }

    let finalQuery = query.trim();
    if (finalQuery.endsWith(';')) {
      finalQuery = finalQuery.slice(0, -1);
    }
    if ((upperQuery.startsWith('SELECT') || upperQuery.startsWith('WITH')) && !upperQuery.includes(' LIMIT ')) {
      finalQuery = `${finalQuery} LIMIT ${safeLimit}`;
    }

    // Use mysql with tab-separated output
    const args = buildMysqlArgs(config, ['-e', finalQuery + ';', '--batch']);
    const output = execSync(
      `mysql ${args.map(shellEscape).join(' ')}`,
      { encoding: 'utf-8', timeout: QUERY_TIMEOUT, env: buildMysqlEnv(config), maxBuffer: 10 * 1024 * 1024 }
    );

    if (!output.trim()) {
      return { success: true, rows: [], columns: [], rowCount: 0 };
    }

    const lines = output.trim().split('\n');
    const columns = lines[0].split('\t');
    const rows = lines.slice(1).map((line) => {
      const values = line.split('\t');
      const obj = {};
      columns.forEach((col, i) => {
        obj[col] = values[i] === 'NULL' ? null : (values[i] !== undefined ? values[i] : null);
      });
      return obj;
    });

    return {
      success: true,
      rows,
      columns,
      rowCount: rows.length,
    };
  } catch (e) {
    return { success: false, rows: [], columns: [], error: e.stderr || e.message };
  }
}

function mysqlGetTablePreview(config, tableName, limit) {
  const safeLimit = sanitizeLimit(limit);
  return mysqlExecuteQuery(config, `SELECT * FROM \`${tableName}\` LIMIT ${safeLimit}`, safeLimit);
}

// ============================================================
// CSV Parser (simple, for psql --csv output)
// ============================================================

function parseCSV(csvText) {
  const lines = [];
  let currentLine = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    if (char === '"') {
      if (inQuotes && csvText[i + 1] === '"') {
        currentLine += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === '\n' && !inQuotes) {
      lines.push(currentLine);
      currentLine = '';
    } else {
      currentLine += char;
    }
  }
  if (currentLine) {
    lines.push(currentLine);
  }

  if (lines.length === 0) {
    return { columns: [], rows: [] };
  }

  const columns = parseCSVLine(lines[0]);
  const rows = lines.slice(1).map((line) => {
    const values = parseCSVLine(line);
    const obj = {};
    columns.forEach((col, i) => {
      obj[col] = values[i] !== undefined ? values[i] : null;
    });
    return obj;
  });

  return { columns, rows };
}

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

// ============================================================
// Dispatcher: route to the correct DB type
// ============================================================

function testConnection(config) {
  switch (config.type) {
    case 'sqlite':
      return sqliteTestConnection(config);
    case 'postgresql':
      return pgTestConnection(config);
    case 'mysql':
      return mysqlTestConnection(config);
    default:
      return { success: false, error: `Unsupported database type: ${config.type}` };
  }
}

function listDatabases(config) {
  switch (config.type) {
    case 'sqlite':
      return sqliteListDatabases(config);
    case 'postgresql':
      return pgListDatabases(config);
    case 'mysql':
      return mysqlListDatabases(config);
    default:
      return { success: false, databases: [], error: `Unsupported database type: ${config.type}` };
  }
}

function listTables(config) {
  switch (config.type) {
    case 'sqlite':
      return sqliteListTables(config);
    case 'postgresql':
      return pgListTables(config);
    case 'mysql':
      return mysqlListTables(config);
    default:
      return { success: false, tables: [], error: `Unsupported database type: ${config.type}` };
  }
}

function describeTable(config, tableName) {
  if (!tableName) {
    return { success: false, columns: [], error: 'Table name is required' };
  }
  switch (config.type) {
    case 'sqlite':
      return sqliteDescribeTable(config, tableName);
    case 'postgresql':
      return pgDescribeTable(config, tableName);
    case 'mysql':
      return mysqlDescribeTable(config, tableName);
    default:
      return { success: false, columns: [], error: `Unsupported database type: ${config.type}` };
  }
}

function executeQuery(config, query, limit) {
  if (!query || !query.trim()) {
    return { success: false, rows: [], columns: [], error: 'Query is required' };
  }
  switch (config.type) {
    case 'sqlite':
      return sqliteExecuteQuery(config, query, limit);
    case 'postgresql':
      return pgExecuteQuery(config, query, limit);
    case 'mysql':
      return mysqlExecuteQuery(config, query, limit);
    default:
      return { success: false, rows: [], columns: [], error: `Unsupported database type: ${config.type}` };
  }
}

function getTablePreview(config, tableName, limit) {
  if (!tableName) {
    return { success: false, rows: [], columns: [], error: 'Table name is required' };
  }
  switch (config.type) {
    case 'sqlite':
      return sqliteGetTablePreview(config, tableName, limit);
    case 'postgresql':
      return pgGetTablePreview(config, tableName, limit);
    case 'mysql':
      return mysqlGetTablePreview(config, tableName, limit);
    default:
      return { success: false, rows: [], columns: [], error: `Unsupported database type: ${config.type}` };
  }
}

module.exports = {
  testConnection,
  listDatabases,
  listTables,
  describeTable,
  executeQuery,
  getTablePreview,
};

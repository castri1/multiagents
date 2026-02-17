const fs = require('fs');
const path = require('path');
const os = require('os');

const PLUGINS_DIR = path.join(os.homedir(), '.multiconsole', 'plugins');

// In-memory state for loaded plugins
const loadedPlugins = new Map(); // pluginName -> { manifest, module, enabled }
const pluginHooks = new Map(); // hookName -> Set of callback functions

/**
 * Get the plugins directory path, creating it if needed.
 */
function getPluginsDir() {
  if (!fs.existsSync(PLUGINS_DIR)) {
    fs.mkdirSync(PLUGINS_DIR, { recursive: true });
  }
  return PLUGINS_DIR;
}

/**
 * Scan the plugins directory and read each plugin's manifest.json.
 * Returns an array of plugin info objects.
 */
function listPlugins() {
  const dir = getPluginsDir();
  const results = [];

  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const manifestPath = path.join(dir, entry.name, 'manifest.json');
    if (!fs.existsSync(manifestPath)) continue;

    try {
      const raw = fs.readFileSync(manifestPath, 'utf-8');
      const manifest = JSON.parse(raw);
      const loaded = loadedPlugins.get(entry.name);
      results.push({
        dirName: entry.name,
        name: manifest.name || entry.name,
        version: manifest.version || '0.0.0',
        description: manifest.description || '',
        author: manifest.author || '',
        main: manifest.main || 'index.js',
        hooks: Array.isArray(manifest.hooks) ? manifest.hooks : [],
        enabled: loaded ? loaded.enabled : false,
        loaded: !!loaded,
      });
    } catch {
      // Skip plugins with invalid manifests
    }
  }

  return results;
}

/**
 * Load a plugin by directory name. Reads its manifest and requires its main module.
 */
function loadPlugin(pluginName) {
  if (loadedPlugins.has(pluginName)) {
    return { success: true, message: 'Plugin already loaded' };
  }

  const pluginDir = path.join(getPluginsDir(), pluginName);
  const manifestPath = path.join(pluginDir, 'manifest.json');

  if (!fs.existsSync(manifestPath)) {
    return { success: false, error: 'Plugin manifest not found' };
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
  } catch (e) {
    return { success: false, error: `Invalid manifest: ${e.message}` };
  }

  const mainFile = path.join(pluginDir, manifest.main || 'index.js');
  if (!fs.existsSync(mainFile)) {
    return { success: false, error: 'Plugin main file not found' };
  }

  let pluginModule;
  try {
    pluginModule = require(mainFile);
  } catch (e) {
    return { success: false, error: `Failed to load plugin: ${e.message}` };
  }

  const pluginEntry = {
    manifest,
    module: pluginModule,
    enabled: true,
    registeredHooks: [],
    menuItems: [],
    commands: [],
    toolbarButtons: [],
  };

  // Provide the plugin API to the module's activate function
  if (typeof pluginModule.activate === 'function') {
    try {
      pluginModule.activate(getPluginApi(pluginName, pluginEntry));
    } catch (e) {
      return { success: false, error: `Plugin activation failed: ${e.message}` };
    }
  }

  loadedPlugins.set(pluginName, pluginEntry);
  return { success: true };
}

/**
 * Enable a plugin (load if not loaded, set enabled flag).
 */
function enablePlugin(pluginName) {
  const entry = loadedPlugins.get(pluginName);
  if (entry) {
    entry.enabled = true;
    return { success: true };
  }
  // Try to load and enable
  return loadPlugin(pluginName);
}

/**
 * Disable a plugin (keeps it loaded but stops it from responding to hooks).
 */
function disablePlugin(pluginName) {
  const entry = loadedPlugins.get(pluginName);
  if (!entry) {
    return { success: false, error: 'Plugin not loaded' };
  }

  entry.enabled = false;

  // Call deactivate if available
  if (typeof entry.module.deactivate === 'function') {
    try {
      entry.module.deactivate();
    } catch {
      // Ignore deactivation errors
    }
  }

  // Remove registered hooks
  for (const { hookName, callback } of entry.registeredHooks) {
    const hooks = pluginHooks.get(hookName);
    if (hooks) {
      hooks.delete(callback);
    }
  }
  entry.registeredHooks = [];

  return { success: true };
}

/**
 * Unload a plugin completely.
 */
function unloadPlugin(pluginName) {
  const result = disablePlugin(pluginName);
  loadedPlugins.delete(pluginName);
  return result.success ? { success: true } : result;
}

/**
 * Build the API surface exposed to a specific plugin.
 * Provides a limited set of actions for safety.
 */
function getPluginApi(pluginName, pluginEntry) {
  return {
    // Register a hook callback
    onHook(hookName, callback) {
      if (typeof callback !== 'function') return;
      if (!pluginHooks.has(hookName)) {
        pluginHooks.set(hookName, new Set());
      }
      pluginHooks.get(hookName).add(callback);
      pluginEntry.registeredHooks.push({ hookName, callback });
    },

    // Add a menu item (stored for UI to display)
    addMenuItem(item) {
      if (!item || !item.label) return;
      pluginEntry.menuItems.push({
        label: item.label,
        action: item.action || null,
        accelerator: item.accelerator || null,
        pluginName,
      });
    },

    // Register a command (for command palette)
    registerCommand(command) {
      if (!command || !command.name) return;
      pluginEntry.commands.push({
        name: command.name,
        description: command.description || '',
        handler: command.handler || null,
        pluginName,
      });
    },

    // Add a toolbar button
    addToolbarButton(button) {
      if (!button || !button.label) return;
      pluginEntry.toolbarButtons.push({
        label: button.label,
        icon: button.icon || null,
        tooltip: button.tooltip || '',
        action: button.action || null,
        pluginName,
      });
    },

    // Log a message (scoped to plugin)
    log(...args) {
      console.log(`[plugin:${pluginName}]`, ...args);
    },
  };
}

/**
 * Emit a hook event to all registered plugins.
 * Returns an array of results from each handler.
 */
function emitHook(hookName, data) {
  const hooks = pluginHooks.get(hookName);
  if (!hooks || hooks.size === 0) return [];

  const results = [];
  for (const callback of hooks) {
    try {
      const result = callback(data);
      results.push(result);
    } catch (e) {
      console.error(`Plugin hook error (${hookName}):`, e.message);
    }
  }
  return results;
}

/**
 * Get all menu items registered by enabled plugins.
 */
function getPluginMenuItems() {
  const items = [];
  for (const [, entry] of loadedPlugins) {
    if (entry.enabled) {
      items.push(...entry.menuItems);
    }
  }
  return items;
}

/**
 * Get all commands registered by enabled plugins.
 */
function getPluginCommands() {
  const commands = [];
  for (const [, entry] of loadedPlugins) {
    if (entry.enabled) {
      commands.push(...entry.commands);
    }
  }
  return commands;
}

/**
 * Get all toolbar buttons registered by enabled plugins.
 */
function getPluginToolbarButtons() {
  const buttons = [];
  for (const [, entry] of loadedPlugins) {
    if (entry.enabled) {
      buttons.push(...entry.toolbarButtons);
    }
  }
  return buttons;
}

module.exports = {
  getPluginsDir,
  listPlugins,
  loadPlugin,
  enablePlugin,
  disablePlugin,
  unloadPlugin,
  emitHook,
  getPluginMenuItems,
  getPluginCommands,
  getPluginToolbarButtons,
};

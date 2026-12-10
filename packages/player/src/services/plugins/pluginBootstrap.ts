import { normalize } from '@tauri-apps/api/path';

import { usePluginStore } from '../../stores/pluginStore';
import { useStartupStore } from '../../stores/startupStore';
import { errorMessage } from '../../utils/errorMessage';
import { Logger } from '../logger';
import { providersHost } from '../providersHost';
import {
  BUILTIN_PLUGINS,
  builtinPathFor,
  BuiltinPlugin,
} from './builtinPlugins';
import { createPluginAPI } from './createPluginAPI';
import { checkAndUpdatePlugins } from './pluginAutoUpdate';
import { getPluginsDir } from './pluginDir';
import { PluginLoader } from './PluginLoader';
import {
  adoptBuiltinRegistryEntry,
  getRegistryEntry,
  listRegistryEntries,
  setRegistryEntryWarnings,
} from './pluginRegistry';

const isManagedPath = async (absPath: string): Promise<boolean> => {
  const normalizedPath = await normalize(absPath);
  const normalizedBase = await normalize(await getPluginsDir());
  return normalizedPath.startsWith(normalizedBase);
};

const recordLoadDuration = (id: string, startTime: number) =>
  useStartupStore.getState().setPluginDuration(id, Date.now() - startTime);

const hydrateBuiltinPlugin = async ({ metadata, plugin }: BuiltinPlugin) => {
  const loadStartTime = Date.now();
  try {
    const path = builtinPathFor(metadata.id);
    const entry = await adoptBuiltinRegistryEntry(
      metadata.id,
      metadata.version,
      path,
    );
    const api = createPluginAPI(metadata.id, metadata.displayName);
    await plugin.onLoad?.(api);
    usePluginStore.setState((state) => ({
      plugins: {
        ...state.plugins,
        [metadata.id]: {
          metadata,
          path,
          enabled: false,
          warning: false,
          warnings: [],
          installationMethod: 'builtin',
          instance: plugin,
          api,
        },
      },
    }));
    if (entry.enabled) {
      await usePluginStore.getState().enablePlugin(metadata.id);
    }
  } catch (error) {
    Logger.plugins.error(
      `Failed to load built-in plugin ${metadata.id}: ${errorMessage(error)}`,
    );
  } finally {
    recordLoadDuration(metadata.id, loadStartTime);
  }
};

export const hydratePluginsFromRegistry = async (
  builtinPlugins: BuiltinPlugin[] = BUILTIN_PLUGINS,
): Promise<void> => {
  useStartupStore.getState().startStartup();
  const now = Date.now();

  for (const builtin of builtinPlugins) {
    await hydrateBuiltinPlugin(builtin);
  }

  const builtinIds = new Set(
    builtinPlugins.map((builtin) => builtin.metadata.id),
  );
  const entries = (await listRegistryEntries())
    .filter(
      (entry) =>
        entry.installationMethod !== 'builtin' && !builtinIds.has(entry.id),
    )
    .sort(
      (a, b) =>
        new Date(a.installedAt).getTime() - new Date(b.installedAt).getTime(),
    );

  for (const entry of entries) {
    // TODO: Support non-managed paths (dev plugins)
    if (!(await isManagedPath(entry.path))) {
      continue;
    }
    const pluginLoadStartTime = Date.now();
    try {
      const loader = new PluginLoader(entry.path);
      const metadata = await loader.loadMetadata();
      const api = createPluginAPI(metadata.id, metadata.displayName);
      const { instance } = await loader.load(api);
      const warnings = entry.warnings ?? loader.getWarnings() ?? [];
      usePluginStore.setState((state) => ({
        plugins: {
          ...state.plugins,
          [entry.id]: {
            metadata,
            path: entry.path,
            enabled: false,
            warning: warnings.length > 0,
            warnings,
            installationMethod: entry.installationMethod,
            originalPath: entry.originalPath,
            instance,
            api,
          },
        },
      }));
      if (entry.enabled) {
        await usePluginStore.getState().enablePlugin(entry.id);
      }
    } catch (error) {
      const message = errorMessage(error);
      const current = await getRegistryEntry(entry.id);
      const merged = Array.from(
        new Set([...(current?.warnings ?? []), message]),
      );
      await setRegistryEntryWarnings(entry.id, merged);
    } finally {
      recordLoadDuration(entry.id, pluginLoadStartTime);
    }
  }

  providersHost.resolveActiveOnBootstrap();

  const startupFinishTime = Date.now();
  useStartupStore.getState().finishStartup(startupFinishTime - now);

  void checkAndUpdatePlugins();
};

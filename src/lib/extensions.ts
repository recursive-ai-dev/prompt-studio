import type { Extension, ExtensionContext } from './types';

type ExtensionExports = {
  name?: unknown;
  description?: unknown;
  version?: unknown;
  transform?: unknown;
  register?: unknown;
};

const evaluateModule = (code: string): ExtensionExports => {
  if (typeof code !== 'string' || !code) {
    throw new Error('Extension has no source code');
  }
  const moduleShim: { exports: Record<string, unknown> } = { exports: {} };
  const factory = new Function('module', 'exports', code) as (
    module: { exports: Record<string, unknown> },
    exports: Record<string, unknown>
  ) => void;
  factory(moduleShim, moduleShim.exports);
  const exported = (moduleShim.exports.default ?? moduleShim.exports) as ExtensionExports;
  return exported && typeof exported === 'object' ? exported : {};
};

const attachRuntime = (extension: Extension, exported: ExtensionExports): Extension => ({
  ...extension,
  transform: typeof exported.transform === 'function'
    ? (exported.transform as Extension['transform'])
    : undefined,
  register: typeof exported.register === 'function'
    ? (exported.register as Extension['register'])
    : undefined,
});

export const loadExtension = (code: string, filename: string): Extension | null => {
  try {
    const exported = evaluateModule(code);
    if (!exported || typeof exported !== 'object') {
      throw new Error('Extension must export an object');
    }
    if (typeof exported.name !== 'string' || !exported.name) {
      throw new Error('Extension must have a name property');
    }
    return attachRuntime(
      {
        id: `ext-${crypto.randomUUID()}`,
        name: exported.name,
        description: typeof exported.description === 'string' ? exported.description : '',
        version: typeof exported.version === 'string' ? exported.version : '1.0.0',
        enabled: true,
        // The source is kept so runtime functions can be re-created after
        // JSON persistence strips them (functions cannot be serialized).
        code,
      },
      exported
    );
  } catch (error) {
    console.error(`Failed to load extension from ${filename}:`, error);
    return null;
  }
};

/** Re-attach runtime functions that JSON persistence stripped from an extension. */
export const hydrateExtension = (extension: Extension): Extension => {
  if (extension.transform || extension.register) return extension;
  try {
    return attachRuntime(extension, evaluateModule(extension.code));
  } catch (error) {
    console.error(`Failed to re-evaluate extension "${extension.name}":`, error);
    return extension;
  }
};

export const hydrateExtensions = (extensions: Extension[]): Extension[] =>
  extensions.map((extension) => (extension.enabled ? hydrateExtension(extension) : extension));

/** Run enabled extensions' transforms over `text` in load order.
 *  Returns the transformed text plus the names of extensions that applied.
 *  A transform that throws (or rejects) is skipped — its failure is logged
 *  and the remaining extensions still run on the last good text, so one
 *  broken extension cannot block the rest of the pipeline. */
export const applyExtensionTransforms = async (
  extensions: Extension[],
  text: string
): Promise<{ text: string; applied: string[] }> => {
  let result = text;
  const applied: string[] = [];
  for (const extension of extensions) {
    if (!extension.enabled || typeof extension.transform !== 'function') continue;
    try {
      const output = await extension.transform(result);
      if (typeof output === 'string') {
        result = output;
        applied.push(extension.name);
      }
    } catch (error) {
      console.error(`Extension "${extension.name}" failed while transforming:`, error);
    }
  }
  return { text: result, applied };
};

export const createExtensionContext = (): ExtensionContext & { 
  transforms: Map<string, (prompt: string) => string | Promise<string>>;
  commands: Map<string, () => void>;
} => {
  const transforms = new Map<string, (prompt: string) => string | Promise<string>>();
  const commands = new Map<string, () => void>();
  
  return {
    transforms,
    commands,
    addTransform: (name: string, fn: (prompt: string) => string | Promise<string>) => {
      transforms.set(name, fn);
    },
    addCommand: (name: string, fn: () => void) => {
      commands.set(name, fn);
    },
  };
};

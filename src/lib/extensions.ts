import { Extension, ExtensionContext } from './types';

export const loadExtension = (code: string, filename: string): Extension | null => {
  try {
    const module: any = { exports: {} };
    const exports = module.exports;
    
    const extensionFunction = new Function('module', 'exports', code);
    extensionFunction(module, exports);
    
    const ext = module.exports.default || module.exports;
    
    if (!ext || typeof ext !== 'object') {
      throw new Error('Extension must export an object');
    }
    
    if (!ext.name || typeof ext.name !== 'string') {
      throw new Error('Extension must have a name property');
    }
    
    const extension: Extension = {
      id: `ext-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name: ext.name,
      description: ext.description || '',
      version: ext.version || '1.0.0',
      enabled: true,
      transform: typeof ext.transform === 'function' ? ext.transform : undefined,
      register: typeof ext.register === 'function' ? ext.register : undefined,
    };
    
    return extension;
  } catch (error) {
    console.error(`Failed to load extension from ${filename}:`, error);
    return null;
  }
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

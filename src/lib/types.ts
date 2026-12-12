export interface Prompt {
  id: string;
  title: string;
  content: string;
  tags: string[];
  isFavorite: boolean;
  isTemplate: boolean;
  createdAt: number;
  updatedAt: number;
  folderId?: string;
}

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  color?: string;
  icon?: string;
  isExpanded: boolean;
  depth: number;
  createdAt: number;
  updatedAt: number;
  description?: string;
}

export interface FolderTreeNode {
  folder: Folder;
  children: FolderTreeNode[];
  prompts: Prompt[];
  promptCount: number;
  totalPrompts: number;
}

export interface DragItem {
  type: 'prompt' | 'folder';
  id: string;
  sourceFolder?: string | null;
}

export interface APIEndpoint {
  id: string;
  name: string;
  url: string;
  headers: Record<string, string>;
  isActive: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface Extension {
  id: string;
  name: string;
  description: string;
  version: string;
  enabled: boolean;
  /** Extension source code. Functions can't survive JSON persistence, so the
   *  code is kept and re-evaluated on load (see hydrateExtension). */
  code: string;
  /** Runtime-only, re-created from `code` on load. Not serialized. */
  transform?: (prompt: string) => string | Promise<string>;
  /** Runtime-only, re-created from `code` on load. Not serialized. */
  register?: (context: ExtensionContext) => void;
}

export interface ExtensionContext {
  addTransform: (name: string, fn: (prompt: string) => string | Promise<string>) => void;
  addCommand: (name: string, fn: () => void) => void;
}

export type ViewMode = 'all' | 'favorites' | 'templates';

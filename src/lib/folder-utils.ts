import type { Folder, FolderTreeNode, Prompt } from './types';

export function buildFolderTree(
  folders: Folder[],
  prompts: Prompt[],
  parentId: string | null = null,
  depth = 0
): FolderTreeNode[] {
  const children = folders.filter((f) => f.parentId === parentId);

  return children.map((folder) => {
    const folderPrompts = prompts.filter((p) => p.folderId === folder.id);
    const childNodes = buildFolderTree(folders, prompts, folder.id, depth + 1);
    const totalPrompts = folderPrompts.length + childNodes.reduce((sum, child) => sum + child.totalPrompts, 0);

    return {
      // Depth is derived from tree position so rendering never depends on
      // stored values that can go stale (after moves, imports, or edits).
      folder: { ...folder, depth },
      children: childNodes,
      prompts: folderPrompts,
      promptCount: folderPrompts.length,
      totalPrompts,
    };
  });
}

/** Walk the parent chain to compute a folder's depth. Tolerates cycles and missing parents. */
export function getFolderDepth(folders: Folder[], folderId: string): number {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const seen = new Set<string>([folderId]);
  let depth = 0;
  let current = byId.get(folderId);
  while (current?.parentId && !seen.has(current.parentId)) {
    seen.add(current.parentId);
    depth += 1;
    current = byId.get(current.parentId);
  }
  return depth;
}

/** Recompute every folder's stored `depth` from its parent chain. */
export function recalculateDepths(folders: Folder[]): Folder[] {
  return folders.map((folder) => ({ ...folder, depth: getFolderDepth(folders, folder.id) }));
}

export function getAllChildFolderIds(folders: Folder[], parentId: string): string[] {
  const children = folders.filter((f) => f.parentId === parentId);
  const childIds = children.map((c) => c.id);
  const grandchildIds = children.flatMap((c) => getAllChildFolderIds(folders, c.id));
  return [...childIds, ...grandchildIds];
}

export function canMoveFolder(
  folders: Folder[],
  folderId: string,
  targetParentId: string | null
): boolean {
  if (folderId === targetParentId) return false;
  
  if (targetParentId === null) return true;
  
  const childIds = getAllChildFolderIds(folders, folderId);
  if (childIds.includes(targetParentId)) return false;
  
  return true;
}

export function getFolderPath(folders: Folder[], folderId: string): string[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const path: string[] = [];
  const seen = new Set<string>();
  let current = byId.get(folderId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    path.unshift(current.name);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return path;
}

export const FOLDER_COLORS = [
  { name: 'Blue', value: 'oklch(0.60 0.20 250)' },
  { name: 'Cyan', value: 'oklch(0.70 0.18 195)' },
  { name: 'Green', value: 'oklch(0.65 0.20 140)' },
  { name: 'Yellow', value: 'oklch(0.75 0.18 90)' },
  { name: 'Orange', value: 'oklch(0.70 0.20 50)' },
  { name: 'Red', value: 'oklch(0.60 0.22 25)' },
  { name: 'Pink', value: 'oklch(0.65 0.22 340)' },
  { name: 'Purple', value: 'oklch(0.60 0.22 290)' },
  { name: 'Gray', value: 'oklch(0.55 0.02 240)' },
];

export const FOLDER_ICONS = [
  'Folder',
  'FolderOpen',
  'FolderStar',
  'FolderLock',
  'FolderNotch',
  'Archive',
  'BookBookmark',
  'Package',
  'Briefcase',
  'Stack',
];

import type { Folder, FolderTreeNode, Prompt } from './types';

export function buildFolderTree(
  folders: Folder[],
  prompts: Prompt[],
  parentId: string | null = null,
  depth = 0
): FolderTreeNode[] {
  // Group once up front so the recursion is linear in folders + prompts
  // instead of re-filtering the full arrays at every level.
  const foldersByParent = new Map<string | null, Folder[]>();
  for (const folder of folders) {
    const siblings = foldersByParent.get(folder.parentId ?? null);
    if (siblings) siblings.push(folder);
    else foldersByParent.set(folder.parentId ?? null, [folder]);
  }
  const promptsByFolder = new Map<string, Prompt[]>();
  for (const prompt of prompts) {
    if (!prompt.folderId) continue;
    const inFolder = promptsByFolder.get(prompt.folderId);
    if (inFolder) inFolder.push(prompt);
    else promptsByFolder.set(prompt.folderId, [prompt]);
  }

  const buildLevel = (parentId: string | null, depth: number): FolderTreeNode[] =>
    (foldersByParent.get(parentId) ?? []).map((folder) => {
      const folderPrompts = promptsByFolder.get(folder.id) ?? [];
      const childNodes = buildLevel(folder.id, depth + 1);
      const totalPrompts =
        folderPrompts.length + childNodes.reduce((sum, child) => sum + child.totalPrompts, 0);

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

  return buildLevel(parentId ?? null, depth);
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

/** Recompute every folder's stored `depth` from its parent chain in a single pass. */
export function recalculateDepths(folders: Folder[]): Folder[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  return folders.map((folder) => {
    const seen = new Set<string>([folder.id]);
    let depth = 0;
    let current = byId.get(folder.id);
    while (current?.parentId && !seen.has(current.parentId)) {
      seen.add(current.parentId);
      depth += 1;
      current = byId.get(current.parentId);
    }
    return { ...folder, depth };
  });
}

/** Build a parentId -> child folder IDs map once for the traversal below. */
function childIdsFrom(folders: Folder[], parentId: string): string[] {
  const byParent = new Map<string, string[]>();
  for (const folder of folders) {
    if (!folder.parentId) continue;
    const siblings = byParent.get(folder.parentId);
    if (siblings) siblings.push(folder.id);
    else byParent.set(folder.parentId, [folder.id]);
  }

  const ids: string[] = [];
  const seen = new Set<string>();
  const stack = [...(byParent.get(parentId) ?? [])];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (seen.has(id)) continue; // tolerate parent cycles in corrupt data
    seen.add(id);
    ids.push(id);
    const grandchildren = byParent.get(id);
    if (grandchildren) stack.push(...grandchildren);
  }
  return ids;
}

export function getAllChildFolderIds(folders: Folder[], parentId: string): string[] {
  return childIdsFrom(folders, parentId);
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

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

  // `visited` guards against parent cycles in corrupt data: a folder already
  // placed in the tree is never entered again, so the recursion terminates.
  const visited = new Set<string>();
  const buildNode = (folder: Folder, nodeDepth: number): FolderTreeNode => {
    visited.add(folder.id);
    const folderPrompts = promptsByFolder.get(folder.id) ?? [];
    const childNodes = (foldersByParent.get(folder.id) ?? [])
      .filter((child) => !visited.has(child.id))
      .map((child) => buildNode(child, nodeDepth + 1));
    const totalPrompts =
      folderPrompts.length + childNodes.reduce((sum, child) => sum + child.totalPrompts, 0);

    return {
      // Depth is derived from tree position so rendering never depends on
      // stored values that can go stale (after moves, imports, or edits).
      folder: { ...folder, depth: nodeDepth },
      children: childNodes,
      prompts: folderPrompts,
      promptCount: folderPrompts.length,
      totalPrompts,
    };
  };

  const roots = (foldersByParent.get(parentId ?? null) ?? [])
    .filter((folder) => !visited.has(folder.id))
    .map((folder) => buildNode(folder, depth));

  // Promote folders the walk from `parentId` never reached — orphans whose
  // parent is missing and members of parent cycles — so corrupted hierarchy
  // data hides folders (and their prompts) instead of silently dropping them.
  for (const folder of folders) {
    if (!visited.has(folder.id)) roots.push(buildNode(folder, depth));
  }
  return roots;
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

/**
 * Depth of every folder id, resolved with memoization in overall linear time.
 * Semantics replicate the per-folder parent walk in `getFolderDepth` exactly:
 * a root is 0, a missing parent still counts as one step, and a parent cycle
 * stops before the repeated node is counted (every cycle member therefore
 * ends up with `cycleLength - 1`, plus one per tail step leading into it).
 */
function computeDepths(folders: Folder[]): Map<string, number> {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const memo = new Map<string, number>();

  for (const start of folders) {
    if (memo.has(start.id)) continue;
    const path: Folder[] = [];
    const indexInPath = new Map<string, number>();
    let current = byId.get(start.id);

    while (current) {
      const memoized = memo.get(current.id);
      if (memoized !== undefined) {
        // `current` is the (already resolved) parent of the last path node.
        for (let i = path.length - 1; i >= 0; i -= 1) {
          memo.set(path[i].id, memoized + (path.length - i));
        }
        break;
      }
      const cycleStart = indexInPath.get(current.id);
      if (cycleStart !== undefined) {
        const cycleLength = path.length - cycleStart;
        for (let i = 0; i < path.length; i += 1) {
          memo.set(
            path[i].id,
            i >= cycleStart ? cycleLength - 1 : cycleStart - i + (cycleLength - 1)
          );
        }
        break;
      }

      indexInPath.set(current.id, path.length);
      path.push(current);

      if (!current.parentId) {
        // Root reached: the last path node is the root (depth 0).
        for (let i = path.length - 1; i >= 0; i -= 1) {
          memo.set(path[i].id, path.length - 1 - i);
        }
        break;
      }
      current = byId.get(current.parentId);
      if (!current) {
        // Missing parent counts as one step, then the walk stops.
        for (let i = path.length - 1; i >= 0; i -= 1) {
          memo.set(path[i].id, path.length - i);
        }
        break;
      }
    }
  }
  return memo;
}

/** Recompute every folder's stored `depth` from its parent chain in a single pass. */
export function recalculateDepths(folders: Folder[]): Folder[] {
  const depths = computeDepths(folders);
  return folders.map((folder) => ({ ...folder, depth: depths.get(folder.id) ?? 0 }));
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

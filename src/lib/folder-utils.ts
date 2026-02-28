import { Folder, FolderTreeNode, Prompt } from './types';

export function buildFolderTree(
  folders: Folder[],
  prompts: Prompt[],
  parentId: string | null = null
): FolderTreeNode[] {
  const children = folders.filter((f) => f.parentId === parentId);

  return children.map((folder) => {
    const folderPrompts = prompts.filter((p) => p.folderId === folder.id);
    const childNodes = buildFolderTree(folders, prompts, folder.id);
    const totalPrompts = folderPrompts.length + childNodes.reduce((sum, child) => sum + child.totalPrompts, 0);

    return {
      folder,
      children: childNodes,
      prompts: folderPrompts,
      promptCount: folderPrompts.length,
      totalPrompts,
    };
  });
}

export function getFolderDepth(folders: Folder[], folderId: string): number {
  const folder = folders.find((f) => f.id === folderId);
  if (!folder || !folder.parentId) return 0;
  return 1 + getFolderDepth(folders, folder.parentId);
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
  const folder = folders.find((f) => f.id === folderId);
  if (!folder) return [];
  
  if (!folder.parentId) return [folder.name];
  
  return [...getFolderPath(folders, folder.parentId), folder.name];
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

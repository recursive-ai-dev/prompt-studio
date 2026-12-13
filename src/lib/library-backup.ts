import { z } from 'zod';
import type { Folder, Prompt } from './types';

const promptSchema = z.object({
  id: z.string().min(1), title: z.string(), content: z.string(), tags: z.array(z.string()),
  isFavorite: z.boolean(), isTemplate: z.boolean(), createdAt: z.number().finite(), updatedAt: z.number().finite(),
  folderId: z.string().optional(),
});
const folderSchema = z.object({
  id: z.string().min(1), name: z.string(), parentId: z.string().nullable(), color: z.string().optional(),
  icon: z.string().optional(), isExpanded: z.boolean(), depth: z.number().finite(),
  createdAt: z.number().finite(), updatedAt: z.number().finite(), description: z.string().optional(),
});
const backupSchema = z.object({ version: z.literal(1), prompts: z.array(promptSchema), folders: z.array(folderSchema) });

/** Validate the entire file before creating independent copies with fresh IDs. */
export function importLibrary(text: string): { prompts: Prompt[]; folders: Folder[] } {
  const data = backupSchema.parse(JSON.parse(text));
  const foldersById = new Map(data.folders.map(folder => [folder.id, folder]));
  if (foldersById.size !== data.folders.length || new Set(data.prompts.map(p => p.id)).size !== data.prompts.length) {
    throw new Error('Duplicate IDs in backup');
  }
  // Validate every ancestor chain once (memoized DFS): each folder is marked
  // good after its whole chain checks out, so deep hierarchies stay linear
  // instead of re-walking the chain for every folder. A folder still marked
  // "visiting" when reached again means the chain loops back on itself.
  const state = new Map<string, 'visiting' | 'ok'>();
  for (const folder of data.folders) {
    if (state.get(folder.id) === 'ok') continue;
    const path: string[] = [];
    let currentId: string | null = folder.id;
    while (currentId) {
      const currentState = state.get(currentId);
      if (currentState === 'ok') break;
      if (currentState === 'visiting') throw new Error('Invalid folder hierarchy');
      const current = foldersById.get(currentId);
      if (!current) throw new Error('Invalid folder hierarchy');
      state.set(currentId, 'visiting');
      path.push(currentId);
      currentId = current.parentId;
    }
    for (const id of path) state.set(id, 'ok');
  }
  if (data.prompts.some(prompt => prompt.folderId && !foldersById.has(prompt.folderId))) {
    throw new Error('A prompt refers to a missing folder');
  }
  const ids = new Map(data.folders.map(folder => [folder.id, crypto.randomUUID()]));
  return {
    folders: data.folders.map(folder => ({ ...folder, id: ids.get(folder.id)!, parentId: folder.parentId ? ids.get(folder.parentId)! : null })),
    // Duplicate tags are dropped (order preserved): they render as duplicate
    // keys/badges in the library and cannot arise from the editors.
    prompts: data.prompts.map(prompt => ({ ...prompt, id: crypto.randomUUID(), tags: [...new Set(prompt.tags)], folderId: prompt.folderId ? ids.get(prompt.folderId) : undefined })),
  };
}

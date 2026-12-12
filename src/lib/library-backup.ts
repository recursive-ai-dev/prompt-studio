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
  for (const folder of data.folders) {
    const seen = new Set([folder.id]);
    let parentId = folder.parentId;
    while (parentId) {
      if (seen.has(parentId) || !foldersById.has(parentId)) throw new Error('Invalid folder hierarchy');
      seen.add(parentId);
      parentId = foldersById.get(parentId)!.parentId;
    }
  }
  if (data.prompts.some(prompt => prompt.folderId && !foldersById.has(prompt.folderId))) {
    throw new Error('A prompt refers to a missing folder');
  }
  const ids = new Map(data.folders.map(folder => [folder.id, crypto.randomUUID()]));
  return {
    folders: data.folders.map(folder => ({ ...folder, id: ids.get(folder.id)!, parentId: folder.parentId ? ids.get(folder.parentId)! : null })),
    prompts: data.prompts.map(prompt => ({ ...prompt, id: crypto.randomUUID(), folderId: prompt.folderId ? ids.get(prompt.folderId) : undefined })),
  };
}

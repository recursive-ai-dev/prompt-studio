import { useState, useEffect, useMemo } from 'react';
import { Prompt, Folder } from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { X, Folder as FolderIcon } from '@phosphor-icons/react';
import { recalculateDepths } from '@/lib/folder-utils';

interface PromptEditorProps {
  prompt: Prompt | null;
  open: boolean;
  onClose: () => void;
  onSave: (prompt: Prompt) => void;
  folders?: Folder[];
  currentFolderId?: string | null;
}

export function PromptEditor({ prompt, open, onClose, onSave, folders, currentFolderId }: PromptEditorProps) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);
  const [isTemplate, setIsTemplate] = useState(false);
  const [folderId, setFolderId] = useState<string | undefined>(undefined);

  // Depths for the folder dropdown, computed once per folder list instead of
  // a parent-chain walk (with a fresh id map) for every dropdown row.
  const folderDepths = useMemo(
    () => new Map(recalculateDepths(folders || []).map((f) => [f.id, f.depth])),
    [folders]
  );

  useEffect(() => {
    if (prompt) {
      setTitle(prompt.title);
      setContent(prompt.content);
      setTags(prompt.tags);
      setTagInput('');
      setIsFavorite(prompt.isFavorite);
      setIsTemplate(prompt.isTemplate);
      setFolderId(prompt.folderId);
    } else {
      setTitle('');
      setContent('');
      setTags([]);
      setTagInput('');
      setIsFavorite(false);
      setIsTemplate(false);
      setFolderId(currentFolderId || undefined);
    }
  }, [prompt, open, currentFolderId]);

  const handleAddTag = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && tagInput.trim()) {
      e.preventDefault();
      if (!tags.includes(tagInput.trim())) {
        setTags([...tags, tagInput.trim()]);
      }
      setTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((tag) => tag !== tagToRemove));
  };

  const handleSave = () => {
    const now = Date.now();
    const savedPrompt: Prompt = {
      id: prompt?.id || crypto.randomUUID(),
      title: title.trim(),
      content,
      tags,
      isFavorite,
      isTemplate,
      folderId,
      createdAt: prompt?.createdAt || now,
      updatedAt: now,
    };
    onSave(savedPrompt);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{prompt ? 'Edit Prompt' : 'New Prompt'}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter prompt title..."
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="content">Prompt Content</Label>
            <Textarea
              id="content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Enter your prompt here..."
              className="min-h-[300px] font-mono text-[13px] leading-relaxed"
            />
          </div>

          {folders && folders.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="folder">Folder</Label>
              <Select
                value={folderId || 'none'}
                onValueChange={(value) => setFolderId(value === 'none' ? undefined : value)}
              >
                <SelectTrigger id="folder">
                  <SelectValue placeholder="Select a folder..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">
                    <div className="flex items-center gap-2">
                      <FolderIcon className="h-4 w-4 text-muted-foreground" />
                      <span>No folder (Root)</span>
                    </div>
                  </SelectItem>
                  {folders.map((folder) => (
                    <SelectItem key={folder.id} value={folder.id}>
                      <div className="flex items-center gap-2" style={{ paddingLeft: `${(folderDepths.get(folder.id) ?? 0) * 12}px` }}>
                        <FolderIcon
                          className="h-4 w-4"
                          style={{ color: folder.color || 'oklch(0.55 0.02 240)' }}
                        />
                        <span>{folder.name}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="tags">Tags</Label>
            <Input
              id="tags"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={handleAddTag}
              placeholder="Type tag and press Enter..."
            />
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {tags.map((tag) => (
                  <Badge key={tag} variant="secondary" className="text-xs">
                    {tag}
                    <button
                      onClick={() => handleRemoveTag(tag)}
                      className="ml-1 hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <Switch
                id="favorite"
                checked={isFavorite}
                onCheckedChange={setIsFavorite}
              />
              <Label htmlFor="favorite" className="cursor-pointer">
                Mark as Favorite
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="template"
                checked={isTemplate}
                onCheckedChange={setIsTemplate}
              />
              <Label htmlFor="template" className="cursor-pointer">
                Save as Template
              </Label>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={!title.trim() || !content.trim()}>
            Save Prompt
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

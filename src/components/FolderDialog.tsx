import { useState, useEffect } from 'react';
import { Folder } from '@/lib/types';
import { FOLDER_COLORS } from '@/lib/folder-utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { motion } from 'framer-motion';
import { Check } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';

interface FolderDialogProps {
  folder?: Folder | null;
  parentId?: string;
  open: boolean;
  onClose: () => void;
  onSave: (folder: Folder) => void;
}

export function FolderDialog({
  folder,
  parentId,
  open,
  onClose,
  onSave,
}: FolderDialogProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedColor, setSelectedColor] = useState(FOLDER_COLORS[0].value);

  useEffect(() => {
    if (folder) {
      setName(folder.name);
      setDescription(folder.description || '');
      setSelectedColor(folder.color || FOLDER_COLORS[0].value);
    } else {
      setName('');
      setDescription('');
      setSelectedColor(FOLDER_COLORS[0].value);
    }
  }, [folder, open]);

  const handleSave = () => {
    if (!name.trim()) return;

    const folderData: Folder = {
      id: folder?.id || `folder-${crypto.randomUUID()}`,
      name: name.trim(),
      parentId: folder?.parentId ?? parentId ?? null,
      color: selectedColor,
      isExpanded: folder?.isExpanded ?? false,
      depth: folder?.depth ?? 0,
      createdAt: folder?.createdAt || Date.now(),
      updatedAt: Date.now(),
      description: description.trim() || undefined,
    };

    onSave(folderData);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{folder ? 'Edit Folder' : 'New Folder'}</DialogTitle>
          <DialogDescription>
            {folder
              ? 'Update folder name, color, and description'
              : 'Create a new folder to organize your prompts'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="folder-name">Folder Name</Label>
            <Input
              id="folder-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter folder name..."
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <Label>Color</Label>
            <div className="grid grid-cols-9 gap-2">
              {FOLDER_COLORS.map((color) => (
                <motion.button
                  key={color.value}
                  className={cn(
                    'relative w-8 h-8 rounded-md transition-all cursor-pointer',
                    'hover:scale-110 hover:shadow-lg',
                    selectedColor === color.value && 'ring-2 ring-foreground ring-offset-2 ring-offset-background'
                  )}
                  style={{ backgroundColor: color.value }}
                  onClick={() => setSelectedColor(color.value)}
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.95 }}
                  title={color.name}
                >
                  {selectedColor === color.value && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="absolute inset-0 flex items-center justify-center"
                    >
                      <Check className="w-5 h-5 text-white drop-shadow-md" weight="bold" />
                    </motion.div>
                  )}
                </motion.button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="folder-description">Description (Optional)</Label>
            <Textarea
              id="folder-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add a description for this folder..."
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={!name.trim()}>
            {folder ? 'Update' : 'Create'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Folder, Prompt } from '@/lib/types';
import { buildFolderTree, canMoveFolder, getAllChildFolderIds } from '@/lib/folder-utils';
import { FolderNode } from '@/components/FolderNode';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  FolderPlus,
  HouseLine,
  Stack,
  CaretDown,
  CaretUp,
} from '@phosphor-icons/react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface FolderTreeProps {
  folders: Folder[];
  prompts: Prompt[];
  selectedFolderId: string | null;
  onSelectFolder: (folderId: string | null) => void;
  onToggleExpand: (folderId: string) => void;
  onRenameFolder: (folder: Folder) => void;
  onDeleteFolder: (folderId: string) => void;
  onCreateFolder: (parentId?: string) => void;
  onChangeColor: (folderId: string) => void;
  onMoveFolder: (folderId: string, targetParentId: string | null) => void;
  onMovePrompt: (promptId: string, targetFolderId: string | null) => void;
  className?: string;
}

export function FolderTree({
  folders,
  prompts,
  selectedFolderId,
  onSelectFolder,
  onToggleExpand,
  onRenameFolder,
  onDeleteFolder,
  onCreateFolder,
  onChangeColor,
  onMoveFolder,
  onMovePrompt,
  className,
}: FolderTreeProps) {
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const [draggingFolderId, setDraggingFolderId] = useState<string | null>(null);
  const [expandOnHover, setExpandOnHover] = useState(true);
  const [collapseAll, setCollapseAll] = useState(false);

  const folderTree = useMemo(() => {
    return buildFolderTree(folders, prompts, null);
  }, [folders, prompts]);

  const unfiledPrompts = useMemo(() => {
    return prompts.filter((p) => !p.folderId);
  }, [prompts]);

  const handleDragStart = (folderId: string) => {
    setDraggingFolderId(folderId);
  };

  const handleDrop = (targetFolderId: string) => {
    if (!draggingFolderId) return;

    if (draggingFolderId === targetFolderId) {
      setDraggingFolderId(null);
      return;
    }

    if (!canMoveFolder(folders, draggingFolderId, targetFolderId)) {
      toast.error('Cannot move folder into its own child');
      setDraggingFolderId(null);
      return;
    }

    onMoveFolder(draggingFolderId, targetFolderId);
    setDraggingFolderId(null);
    toast.success('Folder moved');
  };

  const handleDropOnRoot = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (draggingFolderId) {
      onMoveFolder(draggingFolderId, null);
      setDraggingFolderId(null);
      toast.success('Folder moved to root');
    }

    setDragOverFolderId(null);
  };

  const handleCollapseAll = () => {
    folders.forEach((folder) => {
      if (folder.isExpanded) {
        onToggleExpand(folder.id);
      }
    });
    setCollapseAll(true);
    toast.success('All folders collapsed');
  };

  const handleExpandAll = () => {
    folders.forEach((folder) => {
      if (!folder.isExpanded) {
        onToggleExpand(folder.id);
      }
    });
    setCollapseAll(false);
    toast.success('All folders expanded');
  };

  return (
    <div className={cn('flex flex-col h-full', className)}>
      <div className="p-4 border-b border-border/50 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground/90">Folders</h2>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={handleCollapseAll}
              title="Collapse All"
            >
              <CaretUp className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={handleExpandAll}
              title="Expand All"
            >
              <CaretDown className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={() => onCreateFolder()}
              title="New Folder"
            >
              <FolderPlus className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Switch
            id="expand-on-hover"
            checked={expandOnHover}
            onCheckedChange={setExpandOnHover}
          />
          <Label htmlFor="expand-on-hover" className="text-xs text-muted-foreground cursor-pointer">
            Expand on hover
          </Label>
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-2 space-y-1">
          <motion.div
            className={cn(
              'flex items-center gap-2 py-2 px-3 rounded-md cursor-pointer transition-all',
              selectedFolderId === null && 'bg-secondary/50'
            )}
            whileHover={{ x: 2, backgroundColor: 'oklch(0.22 0.01 240)' }}
            transition={{ duration: 0.15 }}
            onClick={() => onSelectFolder(null)}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverFolderId('root');
            }}
            onDragLeave={() => setDragOverFolderId(null)}
            onDrop={handleDropOnRoot}
          >
            <HouseLine className="w-5 h-5 text-accent" weight="duotone" />
            <span className="flex-1 text-sm font-medium">All Prompts</span>
            {unfiledPrompts.length > 0 && (
              <span className="text-xs font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded">
                {unfiledPrompts.length}
              </span>
            )}
          </motion.div>

          <AnimatePresence mode="popLayout">
            {folderTree.map((node) => (
              <motion.div
                key={node.folder.id}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                <FolderNode
                  node={node}
                  selectedFolderId={selectedFolderId}
                  onSelectFolder={onSelectFolder}
                  onToggleExpand={onToggleExpand}
                  onRenameFolder={onRenameFolder}
                  onDeleteFolder={onDeleteFolder}
                  onCreateSubfolder={onCreateFolder}
                  onChangeColor={onChangeColor}
                  onDragStart={handleDragStart}
                  onDrop={handleDrop}
                  dragOverFolderId={dragOverFolderId}
                  setDragOverFolderId={setDragOverFolderId}
                  expandOnHover={expandOnHover}
                />
              </motion.div>
            ))}
          </AnimatePresence>

          {folderTree.length === 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center py-8 text-muted-foreground text-sm"
            >
              <Stack className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p>No folders yet</p>
              <Button
                variant="link"
                size="sm"
                onClick={() => onCreateFolder()}
                className="mt-2 text-accent"
              >
                Create your first folder
              </Button>
            </motion.div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

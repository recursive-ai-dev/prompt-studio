import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Folder, FolderTreeNode } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  CaretRight,
  Folder as FolderIcon,
  FolderOpen,
  DotsThree,
  Pencil,
  Trash,
  FolderPlus,
  Palette,
} from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface FolderNodeProps {
  node: FolderTreeNode;
  selectedFolderId: string | null;
  onSelectFolder: (folderId: string | null) => void;
  onToggleExpand: (folderId: string) => void;
  onRenameFolder: (folder: Folder) => void;
  onDeleteFolder: (folderId: string) => void;
  onCreateSubfolder: (parentId: string) => void;
  onChangeColor: (folderId: string) => void;
  onDragStart?: (folderId: string) => void;
  onDrop?: (targetFolderId: string) => void;
  dragOverFolderId: string | null;
  setDragOverFolderId: (id: string | null) => void;
  expandOnHover?: boolean;
}

export function FolderNode({
  node,
  selectedFolderId,
  onSelectFolder,
  onToggleExpand,
  onRenameFolder,
  onDeleteFolder,
  onCreateSubfolder,
  onChangeColor,
  onDragStart,
  onDrop,
  dragOverFolderId,
  setDragOverFolderId,
  expandOnHover = true,
}: FolderNodeProps) {
  const [isHovered, setIsHovered] = useState(false);
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Never fire the hover-expand timer after the node unmounts.
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, []);

  const { folder, children, totalPrompts } = node;
  const isSelected = selectedFolderId === folder.id;
  const isExpanded = folder.isExpanded;
  const hasChildren = children.length > 0;
  const isDragOver = dragOverFolderId === folder.id;

  const depth = folder.depth;
  const indentAmount = depth * 20;

  const handleMouseEnter = () => {
    setIsHovered(true);
    if (expandOnHover && hasChildren && !isExpanded) {
      hoverTimeoutRef.current = setTimeout(() => {
        onToggleExpand(folder.id);
      }, 600);
    }
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelectFolder(folder.id);
  };

  const handleToggleExpand = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleExpand(folder.id);
  };

  const handleDragStart = (e: React.DragEvent) => {
    e.stopPropagation();
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('folderId', folder.id);
    onDragStart?.(folder.id);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    setDragOverFolderId(folder.id);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.stopPropagation();
    if (e.currentTarget === e.target) {
      setDragOverFolderId(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverFolderId(null);
    onDrop?.(folder.id);
  };

  const folderColor = folder.color || 'oklch(0.55 0.02 240)';
  const FolderIconComponent = isExpanded ? FolderOpen : FolderIcon;

  return (
    <div className="select-none">
      <div
        className={cn(
          'group relative flex items-center gap-2 py-2 px-3 rounded-md cursor-pointer transition-all',
          'border border-transparent',
          isSelected && 'bg-secondary/50',
          isHovered && !isSelected && 'bg-muted/30',
          isDragOver && 'border-accent/50 shadow-lg shadow-accent/20'
        )}
        style={{
          paddingLeft: `${indentAmount + 12}px`,
          backgroundColor: isSelected
            ? 'oklch(0.35 0.01 240)'
            : isHovered
            ? 'oklch(0.22 0.01 240)'
            : isDragOver
            ? 'oklch(0.30 0.05 250)'
            : 'transparent',
          transform: isHovered ? 'translateX(2px) scale(1.01)' : 'none',
          transition: 'all 0.15s ease-out',
        }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onClick={handleClick}
        draggable
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >

        <motion.div
          className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 rounded-r-full"
          initial={false}
          animate={{
            backgroundColor: folderColor,
            opacity: isSelected ? 1 : isHovered ? 0.6 : 0,
            scaleY: isSelected ? 1 : isHovered ? 0.8 : 0.6,
          }}
          transition={{ duration: 0.2 }}
        />

        {hasChildren && (
          <motion.button
            className="flex items-center justify-center w-4 h-4 text-muted-foreground hover:text-foreground transition-colors"
            onClick={handleToggleExpand}
            whileHover={{ scale: 1.2 }}
            whileTap={{ scale: 0.9 }}
          >
            <motion.div
              animate={{ rotate: isExpanded ? 90 : 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
              <CaretRight className="w-4 h-4" weight="bold" />
            </motion.div>
          </motion.button>
        )}

        {!hasChildren && <div className="w-4" />}

        <motion.div
          animate={{
            color: folderColor,
            scale: isHovered ? 1.1 : 1,
          }}
          transition={{ duration: 0.15 }}
        >
          <FolderIconComponent className="w-5 h-5" weight="duotone" />
        </motion.div>

        <span className="flex-1 text-sm font-medium truncate">{folder.name}</span>

        <AnimatePresence>
          {totalPrompts > 0 && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ duration: 0.15 }}
            >
              <Badge
                variant="secondary"
                className="text-xs px-2 py-0.5 font-mono"
                style={{
                  // Alpha suffix only works on hex colors; web palette values
                  // are oklch(), where appending "30" is invalid CSS.
                  backgroundColor: isSelected
                    ? (folderColor.startsWith('#') ? folderColor + '30' : 'oklch(0.30 0.01 240)')
                    : 'oklch(0.30 0.01 240)',
                  color: folderColor,
                }}
              >
                {totalPrompts}
              </Badge>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isHovered && (
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.15 }}
              className="flex items-center gap-1"
            >
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <DotsThree className="h-4 w-4" weight="bold" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem onClick={() => onRenameFolder(folder)}>
                    <Pencil className="h-4 w-4 mr-2" />
                    Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onChangeColor(folder.id)}>
                    <Palette className="h-4 w-4 mr-2" />
                    Change Color
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onCreateSubfolder(folder.id)}>
                    <FolderPlus className="h-4 w-4 mr-2" />
                    New Subfolder
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => onDeleteFolder(folder.id)}
                    className="text-destructive focus:text-destructive"
                  >
                    <Trash className="h-4 w-4 mr-2" />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {isExpanded && children.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{
              duration: 0.25,
              ease: [0.4, 0, 0.2, 1],
            }}
            className="overflow-hidden"
          >
            {children.map((child) => (
              <FolderNode
                key={child.folder.id}
                node={child}
                selectedFolderId={selectedFolderId}
                onSelectFolder={onSelectFolder}
                onToggleExpand={onToggleExpand}
                onRenameFolder={onRenameFolder}
                onDeleteFolder={onDeleteFolder}
                onCreateSubfolder={onCreateSubfolder}
                onChangeColor={onChangeColor}
                onDragStart={onDragStart}
                onDrop={onDrop}
                dragOverFolderId={dragOverFolderId}
                setDragOverFolderId={setDragOverFolderId}
                expandOnHover={expandOnHover}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

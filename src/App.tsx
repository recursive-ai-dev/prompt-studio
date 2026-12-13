import { useState, useEffect, useMemo, useRef } from 'react';
import { importLibrary } from '@/lib/library-backup';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useKV } from '@github/spark/hooks';
import { Prompt, APIEndpoint, Extension, ViewMode, Folder } from '@/lib/types';
import { recalculateDepths, getAllChildFolderIds } from '@/lib/folder-utils';
import { hydrateExtensions } from '@/lib/extensions';
import { useDebouncedValue } from '@/lib/hooks';
import { PromptCard } from '@/components/PromptCard';
import { PromptDetailView } from '@/components/PromptDetailView';
import { PromptEditor } from '@/components/PromptEditor';
import { APIConfig } from '@/components/APIConfig';
import { ChatInterface } from '@/components/ChatInterface';
import { FindReplace } from '@/components/FindReplace';
import { TestPrompt } from '@/components/TestPrompt';
import { ExtensionManager } from '@/components/ExtensionManager';
import { FolderTree } from '@/components/FolderTree';
import { FolderDialog } from '@/components/FolderDialog';
import { ColorPickerDialog } from '@/components/ColorPickerDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Toaster } from '@/components/ui/sonner';
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Plus,
  MagnifyingGlass,
  Gear,
  Sparkle,
  ArrowsClockwise,
  Star,
  FolderOpen,
  PuzzlePiece,
  X,
  Sidebar as SidebarIcon,
} from '@phosphor-icons/react';
import { toast } from 'sonner';

function App() {
  const [prompts, setPrompts] = useKV<Prompt[]>('prompts', []);
  const [folders, setFolders] = useKV<Folder[]>('folders', []);
  const [endpoints, setEndpoints] = useKV<APIEndpoint[]>('api-endpoints', []);
  const [extensions, setExtensions] = useKV<Extension[]>('extensions', []);

  // Re-attach extension runtime functions that JSON persistence strips away.
  const runtimeExtensions = useMemo(() => hydrateExtensions(extensions || []), [extensions]);

  const [searchQuery, setSearchQuery] = useState('');
  // Search filters are debounced so typing stays smooth on large libraries.
  const debouncedSearch = useDebouncedValue(searchQuery, 300);
  const [selectedTag, setSelectedTag] = useState('');
  const [sortBy, setSortBy] = useState('updated');
  const importInput = useRef<HTMLInputElement>(null);
  const tags = useMemo(() => Array.from(new Set((prompts || []).flatMap(p => p.tags))).sort((a, b) => a.localeCompare(b)), [prompts]);
  const [viewMode, setViewMode] = useState<ViewMode>('all');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [selectedPrompt, setSelectedPrompt] = useState<Prompt | null>(null);
  const [editingPrompt, setEditingPrompt] = useState<Prompt | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isAPIConfigOpen, setIsAPIConfigOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isFindReplaceOpen, setIsFindReplaceOpen] = useState(false);
  const [isExtensionManagerOpen, setIsExtensionManagerOpen] = useState(false);
  const [testingPrompt, setTestingPrompt] = useState<Prompt | null>(null);
  const [isTestDialogOpen, setIsTestDialogOpen] = useState(false);
  
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
  const [isFolderDialogOpen, setIsFolderDialogOpen] = useState(false);
  const [parentFolderForNew, setParentFolderForNew] = useState<string | undefined>();
  const [colorPickerFolderId, setColorPickerFolderId] = useState<string | null>(null);
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // Keep the detail view pointed at the live prompt object: bulk operations
  // (find & replace, folder deletion) replace prompt objects in the store,
  // and a stale snapshot would show — and could overwrite — pre-edit data.
  useEffect(() => {
    setSelectedPrompt((current) => {
      if (!current) return current;
      const fresh = (prompts || []).find((p) => p.id === current.id);
      return fresh && fresh !== current ? fresh : current;
    });
  }, [prompts]);

  useEffect(() => {
    const handleKeyboard = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'h') {
        e.preventDefault();
        setIsFindReplaceOpen(true);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setIsChatOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyboard);
    return () => window.removeEventListener('keydown', handleKeyboard);
  }, []);

  const filteredPrompts = useMemo(() => {
    let filtered = prompts || [];

    // Selecting a folder shows its prompts plus those in nested subfolders,
    // matching the totalPrompts count the folder tree badge displays.
    if (selectedFolderId !== null) {
      const descendantIds = new Set(getAllChildFolderIds(folders || [], selectedFolderId));
      filtered = filtered.filter((p) => p.folderId && (p.folderId === selectedFolderId || descendantIds.has(p.folderId)));
    }

    if (viewMode === 'favorites') {
      filtered = filtered.filter((p) => p.isFavorite);
    } else if (viewMode === 'templates') {
      filtered = filtered.filter((p) => p.isTemplate);
    }

    if (selectedTag) filtered = filtered.filter(p => p.tags.includes(selectedTag));

    if (debouncedSearch.trim()) {
      const query = debouncedSearch.trim().toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.title.toLowerCase().includes(query) ||
          p.content.toLowerCase().includes(query) ||
          p.tags.some((tag) => tag.toLowerCase().includes(query))
      );
    }

    return [...filtered].sort((a, b) => sortBy === 'title' ? a.title.localeCompare(b.title) : sortBy === 'created' ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt);
  }, [prompts, viewMode, debouncedSearch, selectedFolderId, selectedTag, sortBy, folders]);

  const handleSavePrompt = (prompt: Prompt) => {
    setPrompts((current) => {
      const currentArray = current || [];
      const existing = currentArray.find((p) => p.id === prompt.id);
      if (existing) {
        return currentArray.map((p) => (p.id === prompt.id ? prompt : p));
      }
      return [...currentArray, prompt];
    });
    setSelectedPrompt(current => current?.id === prompt.id ? prompt : current);
    toast.success('Prompt saved successfully');
  };

  const handleDeletePrompt = (id: string) => {
    const index = (prompts || []).findIndex((p) => p.id === id);
    const deleted = index >= 0 ? (prompts || [])[index] : undefined;
    setPrompts((current) => (current || []).filter((p) => p.id !== id));
    if (deleted) {
      toast('Prompt deleted', {
        action: {
          label: 'Undo',
          // Restore at the original position, clamped in case the list
          // changed while the toast was showing.
          onClick: () => setPrompts((current) => {
            const next = [...(current || [])];
            next.splice(Math.min(index, next.length), 0, deleted);
            return next;
          }),
        },
      });
    } else {
      toast.success('Prompt deleted');
    }
  };

  const handleToggleFavorite = (id: string) => {
    setSelectedPrompt(current => current?.id === id ? { ...current, isFavorite: !current.isFavorite } : current);
    setPrompts((current) =>
      (current || []).map((p) => (p.id === id ? { ...p, isFavorite: !p.isFavorite } : p))
    );
  };

  const handleDuplicatePrompt = (prompt: Prompt) => {
    const duplicated: Prompt = {
      ...prompt,
      id: crypto.randomUUID(),
      title: `${prompt.title} (Copy)`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setPrompts((current) => [...(current || []), duplicated]);
    toast.success('Prompt duplicated');
  };

  const handleNewPrompt = () => {
    setEditingPrompt(null);
    setIsEditorOpen(true);
  };

  const handleEditPrompt = (prompt: Prompt) => {
    setEditingPrompt(prompt);
    setIsEditorOpen(true);
  };

  const handleTestPrompt = (prompt: Prompt) => {
    setTestingPrompt(prompt);
    setIsTestDialogOpen(true);
  };

  const handleSaveFromChat = (content: string) => {
    const newPrompt: Prompt = {
      id: crypto.randomUUID(),
      title: 'AI Generated Prompt',
      content,
      tags: ['ai-generated'],
      isFavorite: false,
      isTemplate: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setPrompts((current) => [...(current || []), newPrompt]);
    toast.success('Prompt saved from chat');
    setIsChatOpen(false);
  };

  const handleFindReplace = (updatedPrompts: Prompt[]) => {
    setPrompts(updatedPrompts);
  };

  const handleCreateFolder = (parentId?: string) => {
    setParentFolderForNew(parentId);
    setEditingFolder(null);
    setIsFolderDialogOpen(true);
  };

  const handleSaveFolder = (folder: Folder) => {
    const exists = (folders || []).some((f) => f.id === folder.id);
    setFolders((current) => {
      const currentArray = current || [];
      const next = exists
        ? currentArray.map((f) => (f.id === folder.id ? { ...folder } : f))
        : [...currentArray, { ...folder }];
      return recalculateDepths(next);
    });
    toast.success(exists ? 'Folder updated' : 'Folder created');
  };

  const handleDeleteFolder = (folderId: string) => {
    const childIds = getAllChildFolderIds(folders || [], folderId);
    const affectedPrompts = (prompts || []).filter(
      (p) => p.folderId === folderId || (p.folderId && childIds.includes(p.folderId))
    );

    if (affectedPrompts.length > 0) {
      const confirm = window.confirm(
        `This folder contains ${affectedPrompts.length} prompt(s). Delete folder and move prompts to root?`
      );
      if (!confirm) return;

      setPrompts((current) =>
        (current || []).map((p) =>
          p.folderId === folderId || (p.folderId && childIds.includes(p.folderId))
            ? { ...p, folderId: undefined }
            : p
        )
      );
    }

    setFolders((current) =>
      (current || []).filter((f) => f.id !== folderId && !childIds.includes(f.id))
    );
    
    if (selectedFolderId === folderId || (selectedFolderId && childIds.includes(selectedFolderId))) {
      setSelectedFolderId(null);
    }
    
    toast.success('Folder deleted');
  };

  const handleToggleFolderExpand = (folderId: string) => {
    setFolders((current) =>
      (current || []).map((f) =>
        f.id === folderId ? { ...f, isExpanded: !f.isExpanded } : f
      )
    );
  };

  // Batched so expand/collapse-all is a single state update, not one per folder.
  const handleSetAllFoldersExpanded = (expanded: boolean) => {
    setFolders((current) =>
      (current || []).map((f) => (f.isExpanded === expanded ? f : { ...f, isExpanded: expanded }))
    );
  };

  const handleRenameFolder = (folder: Folder) => {
    setEditingFolder(folder);
    setIsFolderDialogOpen(true);
  };

  const handleChangeFolderColor = (folderId: string) => {
    setColorPickerFolderId(folderId);
    setIsColorPickerOpen(true);
  };

  const handleSelectColor = (color: string) => {
    if (colorPickerFolderId) {
      setFolders((current) =>
        (current || []).map((f) =>
          f.id === colorPickerFolderId ? { ...f, color } : f
        )
      );
      toast.success('Folder color updated');
    }
  };

  const handleMoveFolder = (folderId: string, targetParentId: string | null) => {
    setFolders((current) =>
      recalculateDepths(
        (current || []).map((f) =>
          f.id === folderId ? { ...f, parentId: targetParentId } : f
        )
      )
    );
  };

  const handleOpenPrompt = (prompt: Prompt) => {
    setSelectedPrompt(prompt);
  };

  const handleBackToLibrary = () => {
    setSelectedPrompt(null);
  };

  const exportLibrary = () => {
    const blob = new Blob([JSON.stringify({ version: 1, prompts: prompts || [], folders: folders || [] }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'promptforge-library.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    // Refuse absurd inputs before reading/parsing them wholesale (10 MB is
    // far beyond any realistic prompt library backup).
    if (file.size > 10_000_000) {
      toast.error('Backup too large (max 10 MB).');
      return;
    }
    try {
      const imported = importLibrary(await file.text());
      if (!window.confirm(`Import ${imported.prompts.length} prompts and ${imported.folders.length} folders as copies? Your existing library will not be changed.`)) return;
      setFolders(current => [...(current || []), ...recalculateDepths(imported.folders)]);
      setPrompts(current => [...(current || []), ...imported.prompts]);
      toast.success('Library imported');
    } catch {
      toast.error('Invalid library backup. Please select a PromptForge export.');
    }
  };


  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <div className="border-b bg-card/30 backdrop-blur-xl sticky top-0 z-10 shadow-lg shadow-background/20">
        <div className="absolute inset-0 bg-gradient-to-r from-accent/5 via-transparent to-primary/5 opacity-50" />
        <div className="relative container mx-auto px-6 py-5">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div className="flex items-center gap-4">
              {!selectedPrompt && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 w-9 p-0 hover:bg-accent/10"
                  aria-label={isSidebarOpen ? "Hide folders" : "Show folders"}
                  onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                >
                  <SidebarIcon className="h-5 w-5" weight={isSidebarOpen ? 'fill' : 'regular'} />
                </Button>
              )}
              <div>
                <h1 className="text-2xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text">
                  PromptForge
                </h1>
                <p className="text-xs text-muted-foreground">
                  AI Prompt Engineering Workspace
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input ref={importInput} type="file" accept="application/json,.json" className="hidden" onChange={handleImport} aria-label="Import library backup" />
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="outline">Tools</Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setIsChatOpen(true)}><Sparkle /> Develop with AI</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setIsFindReplaceOpen(true)}><ArrowsClockwise /> Find and replace</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setIsAPIConfigOpen(true)}><Gear /> API settings</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setIsExtensionManagerOpen(true)}><PuzzlePiece /> Extensions</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => importInput.current?.click()}>Import library…</DropdownMenuItem>
                  <DropdownMenuItem onSelect={exportLibrary}>Export library</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button 
                onClick={handleNewPrompt}
                className="bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20"
              >
                <Plus className="h-4 w-4 mr-2" />
                New Prompt
              </Button>
            </div>
          </div>

          {!selectedPrompt && (
            <div className="flex flex-wrap items-center gap-4">
              <div className="relative flex-1 min-w-[220px] max-w-xl">
                <MagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search prompts"
                  placeholder="Search prompts by title, content, or tags..."
                  className="pl-12 pr-10 h-11 bg-card/50 border-border/50 focus:border-accent/50 transition-colors"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as ViewMode)}>
                <TabsList className="bg-card/50">
                  <TabsTrigger value="all" className="text-xs data-[state=active]:bg-accent/20">
                    All Prompts
                  </TabsTrigger>
                  <TabsTrigger value="favorites" className="text-xs gap-1.5 data-[state=active]:bg-accent/20">
                    <Star className="h-3.5 w-3.5" weight="fill" />
                    Favorites
                  </TabsTrigger>
                  <TabsTrigger value="templates" className="text-xs gap-1.5 data-[state=active]:bg-accent/20">
                    <FolderOpen className="h-3.5 w-3.5" />
                    Templates
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              <Select value={selectedTag || '__all__'} onValueChange={(v) => setSelectedTag(v === '__all__' ? '' : v)}>
                <SelectTrigger className="h-9 w-[140px]" aria-label="Filter by tag">
                  <SelectValue placeholder="All tags" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All tags</SelectItem>
                  {tags.map(tag => <SelectItem key={tag} value={tag}>{tag}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="h-9 w-[170px]" aria-label="Sort prompts">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="updated">Recently updated</SelectItem>
                  <SelectItem value="created">Recently created</SelectItem>
                  <SelectItem value="title">Title A–Z</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
        <ResizablePanelGroup direction="horizontal">
          {isSidebarOpen && (
            <>
              <ResizablePanel defaultSize={20} minSize={15} maxSize={30}>
                <FolderTree
                  folders={folders || []}
                  prompts={prompts || []}
                  selectedFolderId={selectedFolderId}
                  onSelectFolder={setSelectedFolderId}
                  onToggleExpand={handleToggleFolderExpand}
                  onSetAllExpanded={handleSetAllFoldersExpanded}
                  onRenameFolder={handleRenameFolder}
                  onDeleteFolder={handleDeleteFolder}
                  onCreateFolder={handleCreateFolder}
                  onChangeColor={handleChangeFolderColor}
                  onMoveFolder={handleMoveFolder}
                  className="h-full border-r"
                />
              </ResizablePanel>
              <ResizableHandle withHandle />
            </>
          )}

          <ResizablePanel defaultSize={isSidebarOpen ? 80 : 100}>
            <AnimatePresence mode="wait">
              {selectedPrompt ? (
                <PromptDetailView
                  key={selectedPrompt.id}
                  prompt={selectedPrompt}
                  onBack={handleBackToLibrary}
                  onEdit={handleEditPrompt}
                  onDelete={handleDeletePrompt}
                  onToggleFavorite={handleToggleFavorite}
                  onDuplicate={handleDuplicatePrompt}
                  onTest={handleTestPrompt}
                  onSave={handleSavePrompt}
                  extensions={runtimeExtensions}
                />
              ) : (
                <div key="library" className="h-full overflow-auto">
                  <div className="container mx-auto px-6 py-8">
                    <div className="flex items-center justify-between gap-4 mb-5">
                      <p className="text-sm text-muted-foreground" aria-live="polite">{filteredPrompts.length} {filteredPrompts.length === 1 ? 'prompt' : 'prompts'}</p>
                      {(searchQuery || selectedTag || selectedFolderId || viewMode !== 'all') && <Button variant="ghost" size="sm" onClick={() => { setSearchQuery(''); setSelectedTag(''); setSelectedFolderId(null); setViewMode('all'); }}>Clear filters</Button>}
                    </div>
                    {filteredPrompts.length === 0 ? (
                      <motion.div 
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4 }}
                        className="text-center py-20"
                      >
                        <motion.div 
                          initial={{ scale: 0.8 }}
                          animate={{ scale: 1 }}
                          transition={{ delay: 0.1, type: "spring", stiffness: 200 }}
                          className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-accent/20 to-primary/20 mb-6"
                        >
                          <FolderOpen className="h-10 w-10 text-accent" weight="duotone" />
                        </motion.div>
                        <h3 className="text-xl font-semibold mb-2">
                          {searchQuery || selectedTag
                            ? 'No prompts found'
                            : viewMode === 'favorites'
                            ? 'No favorite prompts'
                            : viewMode === 'templates'
                            ? 'No templates'
                            : selectedFolderId
                            ? 'No prompts in this folder'
                            : 'No prompts yet'}
                        </h3>
                        <p className="text-sm text-muted-foreground mb-8 max-w-md mx-auto">
                          {searchQuery || selectedTag
                            ? 'Try adjusting your search terms or clearing filters to see more results'
                            : viewMode !== 'all' || selectedFolderId
                            ? 'Try another view or clear your filters to see more prompts.'
                            : 'Create a prompt to start building your library.'}
                        </p>
                        {!searchQuery && !selectedTag && viewMode === 'all' && !selectedFolderId && (
                          <Button 
                            onClick={handleNewPrompt}
                            size="lg"
                            className="bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20"
                          >
                            <Plus className="h-5 w-5 mr-2" />
                            Create First Prompt
                          </Button>
                        )}
                      </motion.div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 pb-6">
                        {filteredPrompts.map((prompt) => (
                          <PromptCard
                            key={prompt.id}
                            prompt={prompt}
                            onOpen={handleOpenPrompt}
                            onToggleFavorite={handleToggleFavorite}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </AnimatePresence>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>

      <PromptEditor
        prompt={editingPrompt}
        open={isEditorOpen}
        onClose={() => {
          setIsEditorOpen(false);
          setEditingPrompt(null);
        }}
        onSave={handleSavePrompt}
        folders={folders || []}
        currentFolderId={selectedFolderId}
      />

      <APIConfig
        open={isAPIConfigOpen}
        onClose={() => setIsAPIConfigOpen(false)}
        endpoints={endpoints || []}
        onSave={setEndpoints}
      />

      <ChatInterface
        open={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        onSavePrompt={handleSaveFromChat}
      />

      <FindReplace
        open={isFindReplaceOpen}
        onClose={() => setIsFindReplaceOpen(false)}
        prompts={prompts || []}
        onReplace={handleFindReplace}
      />

      <TestPrompt
        prompt={testingPrompt}
        open={isTestDialogOpen}
        onClose={() => {
          setIsTestDialogOpen(false);
          setTestingPrompt(null);
        }}
        endpoints={endpoints || []}
      />

      <ExtensionManager
        open={isExtensionManagerOpen}
        onClose={() => setIsExtensionManagerOpen(false)}
        extensions={runtimeExtensions}
        onUpdateExtensions={setExtensions}
      />

      <FolderDialog
        folder={editingFolder}
        parentId={parentFolderForNew}
        open={isFolderDialogOpen}
        onClose={() => {
          setIsFolderDialogOpen(false);
          setEditingFolder(null);
          setParentFolderForNew(undefined);
        }}
        onSave={handleSaveFolder}
      />

      <ColorPickerDialog
        currentColor={
          colorPickerFolderId
            ? (folders || []).find((f) => f.id === colorPickerFolderId)?.color
            : undefined
        }
        open={isColorPickerOpen}
        onClose={() => {
          setIsColorPickerOpen(false);
          setColorPickerFolderId(null);
        }}
        onSelectColor={handleSelectColor}
      />

      <Toaster />
    </div>
  );
}

export default App;

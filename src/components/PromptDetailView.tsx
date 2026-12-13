import { useState } from 'react';
import { Prompt, Extension } from '@/lib/types';
import { applyExtensionTransforms } from '@/lib/extensions';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  PencilSimple,
  Trash,
  Copy,
  Play,
  Star,
  Calendar,
  Hash,
  Code,
  Sparkle,
} from '@phosphor-icons/react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface PromptDetailViewProps {
  prompt: Prompt;
  onBack: () => void;
  onEdit: (prompt: Prompt) => void;
  onDelete: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onDuplicate: (prompt: Prompt) => void;
  onTest: (prompt: Prompt) => void;
  onSave?: (prompt: Prompt) => void;
  extensions?: Extension[];
}

export function PromptDetailView({
  prompt,
  onBack,
  onEdit,
  onDelete,
  onToggleFavorite,
  onDuplicate,
  onTest,
  onSave,
  extensions = [],
}: PromptDetailViewProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  const transformCount = extensions.filter(
    (ext) => ext.enabled && typeof ext.transform === 'function'
  ).length;

  const handleApplyExtensions = async () => {
    if (!onSave || isApplying) return;
    setIsApplying(true);
    try {
      const { text, applied } = await applyExtensionTransforms(extensions, prompt.content);
      if (applied.length === 0) {
        toast.info('No enabled extension transforms ran');
        return;
      }
      onSave({ ...prompt, content: text, updatedAt: Date.now() });
      toast.success(`Applied ${applied.length} transform${applied.length === 1 ? '' : 's'}: ${applied.join(', ')}`);
    } catch {
      toast.error('An extension failed while transforming the prompt');
    } finally {
      setIsApplying(false);
    }
  };

  const handleDelete = () => {
    if (window.confirm('Are you sure you want to delete this prompt?')) {
      setIsDeleting(true);
      setTimeout(() => {
        onDelete(prompt.id);
        onBack();
      }, 300);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ duration: 0.3 }}
      className="h-full flex flex-col bg-background"
    >
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-xl border-b">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center gap-4 mb-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={onBack}
              className="hover:bg-accent/10"
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Library
            </Button>
          </div>

          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-2">
                {prompt.isTemplate && (
                  <Badge variant="outline" className="text-xs px-2 py-0.5 border-accent/30 text-accent">
                    TEMPLATE
                  </Badge>
                )}
                {prompt.isFavorite && (
                  <div className="flex items-center gap-1 text-accent text-xs">
                    <Star weight="fill" className="h-4 w-4" />
                    <span>Favorite</span>
                  </div>
                )}
              </div>
              <h1 className="text-3xl font-bold mb-2 leading-tight">{prompt.title}</h1>
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-4 w-4" />
                  <span>
                    Created {new Date(prompt.createdAt).toLocaleDateString('en-US', {
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-4 w-4" />
                  <span>
                    Updated {new Date(prompt.updatedAt).toLocaleDateString('en-US', {
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onToggleFavorite(prompt.id)}
                className={cn(
                  'transition-all',
                  prompt.isFavorite && 'border-accent/50 bg-accent/5'
                )}
              >
                <Star
                  weight={prompt.isFavorite ? 'fill' : 'regular'}
                  className={cn(
                    'h-4 w-4 mr-2',
                    prompt.isFavorite ? 'text-accent' : 'text-muted-foreground'
                  )}
                />
                {prompt.isFavorite ? 'Favorited' : 'Favorite'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onDuplicate(prompt)}
              >
                <Copy className="h-4 w-4 mr-2" />
                Duplicate
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onTest(prompt)}
                className="border-accent/30 hover:bg-accent/10"
              >
                <Play className="h-4 w-4 mr-2" />
                Test Prompt
              </Button>
              {transformCount > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleApplyExtensions}
                  disabled={isApplying}
                  className="border-accent/30 hover:bg-accent/10"
                >
                  <Sparkle className={cn('h-4 w-4 mr-2', isApplying && 'animate-spin')} />
                  {isApplying ? 'Applying…' : `Apply Extensions (${transformCount})`}
                </Button>
              )}
              <Button
                variant="default"
                size="sm"
                onClick={() => onEdit(prompt)}
              >
                <PencilSimple className="h-4 w-4 mr-2" />
                Edit
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleDelete}
                className="border-destructive/30 text-destructive hover:bg-destructive/10"
                disabled={isDeleting}
              >
                <Trash className="h-4 w-4 mr-2" />
                Delete
              </Button>
            </div>
          </div>
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="container mx-auto px-6 py-8">
          <div className="max-w-4xl mx-auto space-y-8">
            {prompt.tags.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
              >
                <div className="flex items-center gap-2 mb-3">
                  <Hash className="h-5 w-5 text-muted-foreground" />
                  <h2 className="text-lg font-semibold">Tags</h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  {prompt.tags.map((tag) => (
                    <Badge
                      key={tag}
                      variant="secondary"
                      className="text-sm px-3 py-1 bg-secondary/70 hover:bg-secondary transition-colors"
                    >
                      {tag}
                    </Badge>
                  ))}
                </div>
              </motion.div>
            )}

            <Separator />

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
            >
              <div className="flex items-center gap-2 mb-4">
                <Code className="h-5 w-5 text-muted-foreground" />
                <h2 className="text-lg font-semibold">Prompt Content</h2>
              </div>
              <div className="relative rounded-lg border bg-card/50 backdrop-blur-sm overflow-hidden group">
                <div className="absolute inset-0 bg-gradient-to-br from-accent/5 via-transparent to-primary/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                <div className="relative p-6">
                  <pre className="font-mono text-sm leading-relaxed whitespace-pre-wrap break-words">
                    {prompt.content}
                  </pre>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(prompt.content);
                      toast.success('Prompt content copied');
                    } catch {
                      toast.error('Could not copy to clipboard');
                    }
                  }}
                >
                  <Copy className="h-4 w-4 mr-2" />
                  Copy
                </Button>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="pt-8"
            >
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 rounded-lg border bg-card/30">
                  <div className="text-sm text-muted-foreground mb-1">Total Characters</div>
                  <div className="text-2xl font-bold">{prompt.content.length.toLocaleString()}</div>
                </div>
                <div className="p-4 rounded-lg border bg-card/30">
                  <div className="text-sm text-muted-foreground mb-1">Word Count</div>
                  <div className="text-2xl font-bold">
                    {prompt.content.split(/\s+/).filter(Boolean).length.toLocaleString()}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </ScrollArea>
    </motion.div>
  );
}

import { Prompt } from '@/lib/types';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Star, ArrowRight } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';

interface PromptCardProps {
  prompt: Prompt;
  onOpen: (prompt: Prompt) => void;
  onToggleFavorite: (id: string) => void;
}

export function PromptCard({
  prompt,
  onOpen,
  onToggleFavorite,
}: PromptCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      whileHover={{ y: -4, transition: { duration: 0.2 } }}
    >
      <Card className="group relative overflow-hidden hover:shadow-2xl hover:shadow-accent/5 transition-all duration-300 hover:border-accent/40 bg-gradient-to-br from-card to-card/80 backdrop-blur-sm">
        <div className="absolute inset-0 bg-gradient-to-br from-accent/0 via-accent/0 to-accent/5 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        
        <div className="relative p-6">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                {prompt.isTemplate && (
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 border-accent/30 text-accent">
                    TEMPLATE
                  </Badge>
                )}
                {prompt.isFavorite && (
                  <Star weight="fill" className="h-4 w-4 text-accent shrink-0" />
                )}
              </div>
              <h3 className="text-lg font-semibold mb-1 line-clamp-2 leading-tight group-hover:text-accent transition-colors">
                {prompt.title}
              </h3>
              <p className="text-xs text-muted-foreground">
                Updated {new Date(prompt.updatedAt).toLocaleDateString('en-US', { 
                  month: 'short', 
                  day: 'numeric',
                  year: 'numeric'
                })}
              </p>
            </div>
            
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 shrink-0 hover:bg-accent/10 transition-all"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(prompt.id);
              }}
            >
              <Star
                weight={prompt.isFavorite ? 'fill' : 'regular'}
                className={cn(
                  'h-5 w-5 transition-all',
                  prompt.isFavorite ? 'text-accent scale-110' : 'text-muted-foreground group-hover:text-accent group-hover:scale-110'
                )}
              />
            </Button>
          </div>

          <div className="relative">
            <div className="font-mono text-[13px] text-muted-foreground/80 mb-4 line-clamp-3 leading-relaxed">
              {prompt.content}
            </div>
            <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-card to-transparent pointer-events-none opacity-80" />
          </div>

          {prompt.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-5">
              {prompt.tags.slice(0, 3).map((tag) => (
                <Badge 
                  key={tag} 
                  variant="secondary" 
                  className="text-[11px] px-2 py-0.5 bg-secondary/50 hover:bg-secondary/70 transition-colors"
                >
                  {tag}
                </Badge>
              ))}
              {prompt.tags.length > 3 && (
                <Badge 
                  variant="secondary" 
                  className="text-[11px] px-2 py-0.5 bg-secondary/30"
                >
                  +{prompt.tags.length - 3}
                </Badge>
              )}
            </div>
          )}

          <Button
            onClick={() => onOpen(prompt)}
            className="w-full group/btn bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20 hover:shadow-xl hover:shadow-primary/30 transition-all duration-300"
            size="lg"
          >
            <span className="flex items-center justify-center gap-2 font-medium">
              Open Prompt
              <ArrowRight 
                className="h-4 w-4 group-hover/btn:translate-x-1 transition-transform duration-300" 
                weight="bold"
              />
            </span>
          </Button>
        </div>

        <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-radial from-accent/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 blur-2xl" />
      </Card>
    </motion.div>
  );
}

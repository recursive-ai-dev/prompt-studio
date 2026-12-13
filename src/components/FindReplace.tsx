import { useState, useEffect } from 'react';
import { Prompt } from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

interface FindReplaceProps {
  open: boolean;
  onClose: () => void;
  prompts: Prompt[];
  onReplace: (updatedPrompts: Prompt[]) => void;
}

interface Match {
  promptId: string;
  promptTitle: string;
  matches: number;
}

function buildPattern(findText: string, useRegex: boolean, caseSensitive: boolean): RegExp {
  const flags = caseSensitive ? 'g' : 'gi';
  return useRegex
    ? new RegExp(findText, flags)
    : new RegExp(findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
}

export function FindReplace({ open, onClose, prompts, onReplace }: FindReplaceProps) {
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [useRegex, setUseRegex] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [matches, setMatches] = useState<Match[]>([]);
  const [hasSearched, setHasSearched] = useState(false);

  // Matches belong to the criteria that produced them; changing the find
  // text or options invalidates them so "Replace All" can never act on
  // stale results computed for a different pattern.
  useEffect(() => {
    setMatches([]);
    setHasSearched(false);
  }, [findText, useRegex, caseSensitive]);

  const handleFind = () => {
    if (!findText.trim()) {
      toast.error('Please enter text to find');
      return;
    }

    try {
      const searchPattern = buildPattern(findText, useRegex, caseSensitive);
      // A pattern that matches the empty string (e.g. `x*`) would count and
      // replace at every character position; refuse it instead.
      if (new RegExp(searchPattern.source, caseSensitive ? '' : 'i').test('')) {
        toast.error('Pattern can match empty text. Please use a more specific pattern.');
        return;
      }
      const foundMatches: Match[] = [];

      prompts.forEach((prompt) => {
        const matchCount = (prompt.content.match(searchPattern) || []).length +
                          (prompt.title.match(searchPattern) || []).length;
        
        if (matchCount > 0) {
          foundMatches.push({
            promptId: prompt.id,
            promptTitle: prompt.title,
            matches: matchCount,
          });
        }
      });

      setMatches(foundMatches);
      setHasSearched(true);

      if (foundMatches.length === 0) {
        toast.info('No matches found');
      } else {
        const totalMatches = foundMatches.reduce((sum, m) => sum + m.matches, 0);
        toast.success(`Found ${totalMatches} match${totalMatches === 1 ? '' : 'es'} in ${foundMatches.length} prompt${foundMatches.length === 1 ? '' : 's'}`);
      }
    } catch {
      toast.error('Invalid regex pattern');
    }
  };

  const handleReplaceAll = () => {
    if (!findText.trim()) {
      toast.error('Please enter text to find');
      return;
    }

    if (matches.length === 0) {
      toast.error('No matches to replace. Click "Find" first.');
      return;
    }

    try {
      const searchPattern = buildPattern(findText, useRegex, caseSensitive);
      // Literal mode must replace verbatim (no `$&`/`$1` patterns);
      // regex mode keeps standard replacement-pattern behavior.
      const applyReplace = useRegex
        ? (text: string) => text.replace(searchPattern, replaceText)
        : (text: string) => text.replace(searchPattern, () => replaceText);

      const previousPrompts = prompts;
      const matchedIds = new Set(matches.map((m) => m.promptId));
      const updatedPrompts = prompts.map((prompt) => {
        if (matchedIds.has(prompt.id)) {
          return {
            ...prompt,
            title: applyReplace(prompt.title),
            content: applyReplace(prompt.content),
            updatedAt: Date.now(),
          };
        }
        return prompt;
      });

      onReplace(updatedPrompts);
      const totalReplaced = matches.reduce((sum, m) => sum + m.matches, 0);
      toast.success(`Replaced ${totalReplaced} occurrence${totalReplaced === 1 ? '' : 's'}`, {
        action: {
          label: 'Undo',
          onClick: () => onReplace(previousPrompts),
        },
      });
      
      setFindText('');
      setReplaceText('');
      setMatches([]);
      setHasSearched(false);
      onClose();
    } catch {
      toast.error('Error during replacement');
    }
  };

  const handleClear = () => {
    setFindText('');
    setReplaceText('');
    setMatches([]);
    setHasSearched(false);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Find and Replace</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="find">Find</Label>
            <Input
              id="find"
              value={findText}
              onChange={(e) => setFindText(e.target.value)}
              placeholder="Enter text to find..."
              onKeyDown={(e) => e.key === 'Enter' && handleFind()}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="replace">Replace with</Label>
            <Input
              id="replace"
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              placeholder="Enter replacement text..."
            />
          </div>

          <div className="flex gap-6">
            <div className="flex items-center gap-2">
              <Switch
                id="regex"
                checked={useRegex}
                onCheckedChange={setUseRegex}
              />
              <Label htmlFor="regex" className="cursor-pointer">
                Use Regular Expression
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="case"
                checked={caseSensitive}
                onCheckedChange={setCaseSensitive}
              />
              <Label htmlFor="case" className="cursor-pointer">
                Case Sensitive
              </Label>
            </div>
          </div>

          {hasSearched && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Matches ({matches.length} prompts)</Label>
                <Button variant="ghost" size="sm" onClick={handleClear}>
                  Clear
                </Button>
              </div>
              <ScrollArea className="h-48 border rounded-md p-2">
                {matches.length === 0 ? (
                  <div className="text-sm text-muted-foreground text-center py-8">
                    No matches found
                  </div>
                ) : (
                  <div className="space-y-1">
                    {matches.map((match) => (
                      <div
                        key={match.promptId}
                        className="flex items-center justify-between p-2 rounded bg-muted/50 hover:bg-muted"
                      >
                        <span className="text-sm truncate flex-1">
                          {match.promptTitle}
                        </span>
                        <Badge variant="secondary" className="ml-2">
                          {match.matches} {match.matches === 1 ? 'match' : 'matches'}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="secondary" onClick={handleFind}>
            Find
          </Button>
          <Button
            onClick={handleReplaceAll}
            disabled={matches.length === 0}
          >
            Replace All
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

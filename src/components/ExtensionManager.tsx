import { useState } from 'react';
import { Extension } from '@/lib/types';
import { loadExtension } from '@/lib/extensions';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Plus, PuzzlePiece, Trash } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface ExtensionManagerProps {
  open: boolean;
  onClose: () => void;
  extensions: Extension[];
  onUpdateExtensions: (extensions: Extension[]) => void;
}

export function ExtensionManager({
  open,
  onClose,
  extensions,
  onUpdateExtensions,
}: ExtensionManagerProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [extensionCode, setExtensionCode] = useState('');

  const handleAddExtension = () => {
    if (!extensionCode.trim()) {
      toast.error('Please enter extension code');
      return;
    }

    const extension = loadExtension(extensionCode, 'user-extension.js');
    if (extension) {
      onUpdateExtensions([...extensions, extension]);
      setExtensionCode('');
      setShowAddForm(false);
      toast.success(`Extension "${extension.name}" loaded successfully`);
    } else {
      toast.error('Failed to load extension. Check the code and try again.');
    }
  };

  const handleToggleExtension = (id: string, enabled: boolean) => {
    onUpdateExtensions(
      extensions.map((ext) =>
        ext.id === id ? { ...ext, enabled } : ext
      )
    );
  };

  const handleDeleteExtension = (id: string) => {
    onUpdateExtensions(extensions.filter((ext) => ext.id !== id));
    toast.success('Extension removed');
  };

  const exampleExtension = `// Example Extension
module.exports = {
  name: "Uppercase Transformer",
  description: "Converts prompt to uppercase",
  version: "1.0.0",
  transform: (prompt) => {
    return prompt.toUpperCase();
  },
  register: (context) => {
    context.addTransform("uppercase", (text) => text.toUpperCase());
    context.addCommand("log", () => console.log("Extension loaded!"));
  }
};`;

  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent side="right" className="w-full sm:w-[700px] sm:max-w-[700px]">
        <SheetHeader className="mb-6">
          <SheetTitle className="flex items-center gap-2">
            <PuzzlePiece className="h-5 w-5 text-accent" />
            Extension Manager
          </SheetTitle>
        </SheetHeader>

        <ScrollArea className="h-[calc(100vh-120px)]">
          <div className="space-y-6 pr-4">
            <Alert>
              <AlertDescription>
                Extensions allow you to add custom transformations and functionality to prompts.
                They must export a module with name, description, version, and optionally transform/register functions.
                <strong className="block mt-1 text-destructive">
                  Extension code runs as unrestricted JavaScript with full access to this app and
                  your data. Only load code you trust.
                </strong>
              </AlertDescription>
            </Alert>

            {!showAddForm ? (
              <Button onClick={() => setShowAddForm(true)} className="w-full">
                <Plus className="h-4 w-4 mr-2" />
                Add New Extension
              </Button>
            ) : (
              <Card className="p-4 space-y-4">
                <div className="space-y-2">
                  <Label>Extension Code</Label>
                  <Textarea
                    value={extensionCode}
                    onChange={(e) => setExtensionCode(e.target.value)}
                    placeholder={exampleExtension}
                    className="font-mono text-xs min-h-[300px]"
                  />
                </div>
                <div className="flex gap-2">
                  <Button onClick={handleAddExtension} className="flex-1">
                    Load Extension
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setShowAddForm(false);
                      setExtensionCode('');
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </Card>
            )}

            <div className="space-y-3">
              <h3 className="text-sm font-semibold">Loaded Extensions ({extensions.length})</h3>
              
              {extensions.length === 0 ? (
                <Card className="p-8">
                  <div className="text-center text-sm text-muted-foreground">
                    <PuzzlePiece className="h-12 w-12 mx-auto mb-3 opacity-50" />
                    <p>No extensions loaded yet.</p>
                    <p className="mt-1">Click "Add New Extension" to get started.</p>
                  </div>
                </Card>
              ) : (
                extensions.map((extension) => (
                  <Card key={extension.id} className="p-4">
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <h4 className="font-medium truncate">{extension.name}</h4>
                          <Badge variant="outline" className="text-xs">
                            v{extension.version}
                          </Badge>
                        </div>
                        {extension.description && (
                          <p className="text-xs text-muted-foreground">
                            {extension.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 mt-3 pt-3 border-t">
                      <div className="flex items-center gap-2 flex-1">
                        <Switch
                          checked={extension.enabled}
                          onCheckedChange={(enabled) => handleToggleExtension(extension.id, enabled)}
                        />
                        <Label className="text-xs cursor-pointer">
                          {extension.enabled ? 'Enabled' : 'Disabled'}
                        </Label>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-destructive"
                        onClick={() => handleDeleteExtension(extension.id)}
                      >
                        <Trash className="h-3 w-3 mr-1" />
                        Remove
                      </Button>
                    </div>

                    {extension.transform && (
                      <div className="mt-2 text-xs text-muted-foreground">
                        ✓ Has transform function
                      </div>
                    )}
                    {extension.register && (
                      <div className="text-xs text-muted-foreground">
                        ✓ Has register function
                      </div>
                    )}
                  </Card>
                ))
              )}
            </div>

            <Card className="p-4 bg-muted/50">
              <h4 className="text-sm font-semibold mb-2">Example Extension</h4>
              <pre className="font-mono text-xs leading-relaxed overflow-x-auto">
                {exampleExtension}
              </pre>
            </Card>
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}

import { useState, useEffect } from 'react';
import { APIEndpoint } from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Plus, Trash, Check, Eye, EyeSlash } from '@phosphor-icons/react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';

interface APIConfigProps {
  open: boolean;
  onClose: () => void;
  endpoints: APIEndpoint[];
  onSave: (endpoints: APIEndpoint[]) => void;
}

export function APIConfig({ open, onClose, endpoints, onSave }: APIConfigProps) {
  const [localEndpoints, setLocalEndpoints] = useState<APIEndpoint[]>(endpoints);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [headerKey, setHeaderKey] = useState('');
  const [headerValue, setHeaderValue] = useState('');
  const [headers, setHeaders] = useState<Record<string, string>>({});
  const [revealedHeaders, setRevealedHeaders] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setLocalEndpoints(endpoints);
  }, [endpoints, open]);

  const isValidEndpointUrl = (value: string) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  };

  const handleAddEndpoint = () => {
    if (!name.trim() || !url.trim()) {
      toast.error('Name and URL are required');
      return;
    }
    if (!isValidEndpointUrl(url.trim())) {
      toast.error('Enter a valid http(s) URL');
      return;
    }

    const newEndpoint: APIEndpoint = {
      id: crypto.randomUUID(),
      name: name.trim(),
      url: url.trim(),
      headers,
      isActive: localEndpoints.length === 0,
    };

    setLocalEndpoints([...localEndpoints, newEndpoint]);
    resetForm();
    toast.success('Endpoint added');
  };

  const handleUpdateEndpoint = () => {
    if (!editingId || !name.trim() || !url.trim()) {
      toast.error('Name and URL are required');
      return;
    }
    if (!isValidEndpointUrl(url.trim())) {
      toast.error('Enter a valid http(s) URL');
      return;
    }

    setLocalEndpoints(
      localEndpoints.map((ep) =>
        ep.id === editingId
          ? { ...ep, name: name.trim(), url: url.trim(), headers }
          : ep
      )
    );
    resetForm();
    toast.success('Endpoint updated');
  };

  const handleEditEndpoint = (endpoint: APIEndpoint) => {
    setEditingId(endpoint.id);
    setName(endpoint.name);
    setUrl(endpoint.url);
    setHeaders(endpoint.headers);
  };

  const handleDeleteEndpoint = (id: string) => {
    if (editingId === id) resetForm();
    const remaining = localEndpoints.filter((ep) => ep.id !== id);
    // Keep exactly one active endpoint whenever any remain, so prompt
    // testing and chat always have a usable default.
    if (!remaining.some((ep) => ep.isActive) && remaining.length > 0) {
      remaining[0] = { ...remaining[0], isActive: true };
    }
    setLocalEndpoints(remaining);
    toast.success('Endpoint deleted');
  };

  const handleSetActive = (id: string) => {
    setLocalEndpoints(
      localEndpoints.map((ep) => ({ ...ep, isActive: ep.id === id }))
    );
  };

  const handleAddHeader = () => {
    if (headerKey.trim() && headerValue.trim()) {
      setHeaders({ ...headers, [headerKey.trim()]: headerValue.trim() });
      setHeaderKey('');
      setHeaderValue('');
    }
  };

  const handleRemoveHeader = (key: string) => {
    const newHeaders = { ...headers };
    delete newHeaders[key];
    setHeaders(newHeaders);
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setUrl('');
    setHeaders({});
    setHeaderKey('');
    setHeaderValue('');
  };

  const handleSave = () => {
    onSave(localEndpoints);
    onClose();
    toast.success('API configuration saved');
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>API Endpoint Configuration</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 py-4">
          <div className="space-y-4">
            <h3 className="text-sm font-semibold">
              {editingId ? 'Edit Endpoint' : 'Add New Endpoint'}
            </h3>
            
            <div className="space-y-2">
              <Label htmlFor="endpoint-name">Name</Label>
              <Input
                id="endpoint-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="OpenAI GPT-4"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="endpoint-url">URL</Label>
              <Input
                id="endpoint-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://api.openai.com/v1/chat/completions"
              />
            </div>

            <div className="space-y-2">
              <Label>Headers</Label>
              <p className="text-xs text-muted-foreground">
                Header values are hidden by default and stored unencrypted in this
                browser's local storage — avoid using secrets on shared machines.
              </p>
              <div className="flex gap-2">
                <Input
                  value={headerKey}
                  onChange={(e) => setHeaderKey(e.target.value)}
                  placeholder="Key"
                  className="flex-1"
                />
                <Input
                  value={headerValue}
                  onChange={(e) => setHeaderValue(e.target.value)}
                  placeholder="Value"
                  type="password"
                  autoComplete="off"
                  className="flex-1"
                />
                <Button
                  type="button"
                  size="icon"
                  onClick={handleAddHeader}
                  disabled={!headerKey.trim() || !headerValue.trim()}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              {Object.entries(headers).length > 0 && (
                <div className="space-y-1 mt-2">
                  {Object.entries(headers).map(([key, value]) => (
                    <div
                      key={key}
                      className="flex items-center justify-between p-2 bg-muted rounded text-xs"
                    >
                      <span className="font-mono truncate">
                        {key}: {revealedHeaders[key]
                          ? (value.length > 30 ? value.substring(0, 30) + '...' : value)
                          : '••••••••'}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          aria-label={revealedHeaders[key] ? `Hide ${key} value` : `Show ${key} value`}
                          onClick={() =>
                            setRevealedHeaders((r) => ({ ...r, [key]: !r[key] }))
                          }
                        >
                          {revealedHeaders[key] ? (
                            <EyeSlash className="h-3 w-3" />
                          ) : (
                            <Eye className="h-3 w-3" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          aria-label={`Remove ${key} header`}
                          onClick={() => handleRemoveHeader(key)}
                        >
                          <Trash className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-2">
              {editingId ? (
                <>
                  <Button onClick={handleUpdateEndpoint} className="flex-1">
                    Update Endpoint
                  </Button>
                  <Button variant="outline" onClick={resetForm}>
                    Cancel
                  </Button>
                </>
              ) : (
                <Button onClick={handleAddEndpoint} className="w-full">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Endpoint
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-sm font-semibold">Configured Endpoints</h3>
            <ScrollArea className="h-[500px] pr-4">
              <div className="space-y-2">
                {localEndpoints.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    No endpoints configured yet
                  </p>
                ) : (
                  localEndpoints.map((endpoint) => (
                    <Card key={endpoint.id} className="p-4">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex-1 min-w-0">
                          <h4 className="font-medium truncate">{endpoint.name}</h4>
                          <p className="text-xs text-muted-foreground truncate">
                            {endpoint.url}
                          </p>
                        </div>
                        {endpoint.isActive && (
                          <Badge variant="default" className="shrink-0">
                            <Check className="h-3 w-3 mr-1" />
                            Active
                          </Badge>
                        )}
                      </div>
                      <div className="flex gap-1 mt-3">
                        {!endpoint.isActive && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => handleSetActive(endpoint.id)}
                          >
                            Set Active
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => handleEditEndpoint(endpoint)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs text-destructive"
                          onClick={() => handleDeleteEndpoint(endpoint.id)}
                        >
                          Delete
                        </Button>
                      </div>
                    </Card>
                  ))
                )}
              </div>
            </ScrollArea>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave}>Save Configuration</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

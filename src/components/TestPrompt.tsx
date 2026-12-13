import { useEffect, useRef, useState } from 'react';
import { Prompt, APIEndpoint } from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Play, ArrowsClockwise } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface TestPromptProps {
  prompt: Prompt | null;
  open: boolean;
  onClose: () => void;
  endpoints: APIEndpoint[];
}

export function TestPrompt({ prompt, open, onClose, endpoints }: TestPromptProps) {
  const [selectedEndpoint, setSelectedEndpoint] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [response, setResponse] = useState<string>('');
  const [error, setError] = useState<string>('');
  const abortRef = useRef<AbortController | null>(null);

  const activeEndpoints = endpoints.filter(ep => ep.isActive);
  const currentEndpoint = activeEndpoints.length > 0 ? activeEndpoints[0]?.id : '';

  // Cancel an in-flight request when the dialog closes so isLoading can
  // never get stuck on a hung request, and always cancel on unmount.
  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      setIsLoading(false);
    }
  }, [open]);

  useEffect(() => () => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const handleTest = async () => {
    if (!prompt) return;

    // Fall back to the active (then first) endpoint if the selection is
    // empty or points at an endpoint that no longer exists.
    const endpoint = endpoints.find(ep => ep.id === selectedEndpoint) ?? activeEndpoints[0] ?? endpoints[0];
    if (!endpoint) {
      toast.error('Please select an API endpoint');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const timeout = setTimeout(() => controller.abort(), 30000);

    setIsLoading(true);
    setError('');
    setResponse('');

    try {
      const res = await fetch(endpoint.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...endpoint.headers,
        },
        body: JSON.stringify({
          prompt: prompt.content,
          model: 'gpt-4',
        }),
        signal: controller.signal,
      });

      // Read as text first so non-JSON endpoints (plain-text completions)
      // show their raw response instead of failing on a JSON parse error.
      const body = await res.text();
      if (!res.ok) {
        const detail = body.trim().slice(0, 200);
        throw new Error(`API returned ${res.status}: ${res.statusText}${detail ? ` — ${detail}` : ''}`);
      }

      try {
        setResponse(JSON.stringify(JSON.parse(body), null, 2));
      } catch {
        setResponse(body);
      }
      toast.success('Prompt tested successfully');
    } catch (err) {
      const errorMessage = controller.signal.aborted
        ? 'Request timed out or was cancelled'
        : err instanceof Error ? err.message : 'Unknown error occurred';
      setError(errorMessage);
      if (!controller.signal.aborted) toast.error('Failed to test prompt');
    } finally {
      clearTimeout(timeout);
      setIsLoading(false);
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const handleReset = () => {
    setResponse('');
    setError('');
  };

  if (!prompt) return null;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-5xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>Test Prompt: {prompt.title}</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Prompt Content</Label>
              <ScrollArea className="h-[400px] border rounded-md p-4 bg-muted/30">
                <pre className="font-mono text-[13px] leading-relaxed whitespace-pre-wrap">
                  {prompt.content}
                </pre>
              </ScrollArea>
            </div>

            <div className="space-y-2">
              <Label>API Endpoint</Label>
              {endpoints.length === 0 ? (
                <Alert>
                  <AlertDescription>
                    No API endpoints configured. Please configure an endpoint in settings.
                  </AlertDescription>
                </Alert>
              ) : (
                <Select
                  value={endpoints.some(ep => ep.id === selectedEndpoint) ? selectedEndpoint : (currentEndpoint || endpoints[0]?.id || '')}
                  onValueChange={setSelectedEndpoint}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select endpoint" />
                  </SelectTrigger>
                  <SelectContent>
                    {endpoints.map((endpoint) => (
                      <SelectItem key={endpoint.id} value={endpoint.id}>
                        {endpoint.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="flex gap-2">
              <Button
                onClick={handleTest}
                disabled={isLoading || endpoints.length === 0}
                className="flex-1"
              >
                {isLoading ? (
                  <>
                    <ArrowsClockwise className="h-4 w-4 mr-2 animate-spin" />
                    Testing...
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 mr-2" />
                    Test Prompt
                  </>
                )}
              </Button>
              {(response || error) && (
                <Button variant="outline" onClick={handleReset}>
                  Clear
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Response</Label>
            <ScrollArea className="h-[500px] border rounded-md p-4 bg-card">
              {error ? (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              ) : response ? (
                <pre className="font-mono text-[13px] leading-relaxed whitespace-pre-wrap">
                  {response}
                </pre>
              ) : (
                <div className="text-sm text-muted-foreground text-center py-16">
                  Click "Test Prompt" to see the API response here
                </div>
              )}
            </ScrollArea>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

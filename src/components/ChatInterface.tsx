import { useState, useRef, useEffect, useMemo } from 'react';
import { useKV } from '@github/spark/hooks';
import { ChatMessage } from '@/lib/types';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { PaperPlaneRight, Sparkle } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';

interface ChatInterfaceProps {
  open: boolean;
  onClose: () => void;
  onSavePrompt?: (content: string) => void;
}

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    "Hello! I'm here to help you develop and refine your prompts. Describe what you're trying to accomplish, and I'll help you craft the perfect prompt.",
  timestamp: Date.now(),
};

export function ChatInterface({ open, onClose, onSavePrompt }: ChatInterfaceProps) {
  const [storedMessages, setMessages] = useKV<ChatMessage[]>('chat-messages', [WELCOME_MESSAGE]);
  const messages = useMemo(() => storedMessages || [], [storedMessages]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewport = scrollRef.current?.querySelector<HTMLElement>(
      '[data-radix-scroll-area-viewport]'
    );
    if (viewport) {
      viewport.scrollTop = viewport.scrollHeight;
    }
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: input.trim(),
      timestamp: Date.now(),
    };

    const conversation = [...messages, userMessage];
    setMessages(conversation);
    setInput('');
    setIsLoading(true);

    try {
      // Include recent conversation history so the assistant keeps context across turns.
      const transcript = conversation
        .slice(-12)
        .map((msg) => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}`)
        .join('\n\n');

      const promptText = `You are an expert prompt engineer helping users develop high-quality prompts for AI systems.

Conversation so far:
${transcript}

Respond to the latest user message as the assistant. Help them by:
1. Understanding their goal
2. Suggesting improvements to clarity, specificity, and structure
3. Providing concrete prompt examples
4. Explaining why certain techniques work

Be concise but helpful. If they describe a use case, provide a complete prompt they can use.`;

      const response = await window.spark.llm(promptText, 'gpt-4o-mini');

      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: response,
        timestamp: Date.now(),
      };

      setMessages((current) => [...(current || []), assistantMessage]);
    } catch {
      const errorMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'Sorry, I encountered an error. Please try again.',
        timestamp: Date.now(),
      };
      setMessages((current) => [...(current || []), errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSaveLastPrompt = () => {
    // Never save the welcome greeting or an error reply as if it were a
    // generated prompt (the welcome message is also the latest assistant
    // message while the first reply is still in flight).
    const lastAssistantMessage = [...messages]
      .reverse()
      .find((msg) => msg.role === 'assistant'
        && msg.id !== WELCOME_MESSAGE.id
        && !msg.content.startsWith('Sorry, I encountered an error'));
    if (lastAssistantMessage && onSavePrompt) {
      onSavePrompt(lastAssistantMessage.content);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent side="right" className="w-full sm:w-[600px] sm:max-w-[600px] p-0 flex flex-col">
        <SheetHeader className="p-6 pb-4 border-b">
          <SheetTitle className="flex items-center gap-2">
            <Sparkle className="h-5 w-5 text-accent" weight="fill" />
            AI Prompt Assistant
          </SheetTitle>
        </SheetHeader>

        <ScrollArea className="flex-1 p-6" ref={scrollRef}>
          <div className="space-y-4">
            {messages.map((message) => (
              <div
                key={message.id}
                className={cn(
                  'flex gap-3',
                  message.role === 'user' ? 'justify-end' : 'justify-start'
                )}
              >
                <div
                  className={cn(
                    'max-w-[85%] rounded-lg p-4',
                    message.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-card border'
                  )}
                >
                  <div className="text-sm leading-relaxed whitespace-pre-wrap">
                    {message.content}
                  </div>
                  <div className="text-xs opacity-60 mt-2">
                    {new Date(message.timestamp).toLocaleTimeString()}
                  </div>
                </div>
              </div>
            ))}
            {isLoading && (
              <div className="flex gap-3 justify-start">
                <div className="max-w-[85%] rounded-lg p-4 bg-card border">
                  <div className="flex gap-1">
                    <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                    <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                    <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce"></div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>

        <div className="p-6 pt-4 border-t space-y-2">
          {onSavePrompt && messages.length > 1 && (
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={handleSaveLastPrompt}
            >
              Save Last Response as Prompt
            </Button>
          )}
          <div className="flex gap-2">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Describe what you need help with..."
              className="min-h-[60px] resize-none"
              disabled={isLoading}
            />
            <Button
              size="icon"
              onClick={handleSend}
              disabled={!input.trim() || isLoading}
              className="shrink-0 h-[60px] w-[60px]"
            >
              <PaperPlaneRight className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

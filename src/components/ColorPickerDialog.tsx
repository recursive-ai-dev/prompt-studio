import { useState, useEffect } from 'react';
import { FOLDER_COLORS } from '@/lib/folder-utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { motion } from 'framer-motion';
import { Check, Palette } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';

interface ColorPickerDialogProps {
  currentColor?: string;
  open: boolean;
  onClose: () => void;
  onSelectColor: (color: string) => void;
}

export function ColorPickerDialog({
  currentColor,
  open,
  onClose,
  onSelectColor,
}: ColorPickerDialogProps) {
  const [selectedColor, setSelectedColor] = useState(
    currentColor || FOLDER_COLORS[0].value
  );

  useEffect(() => {
    if (currentColor) {
      setSelectedColor(currentColor);
    }
  }, [currentColor, open]);

  const handleSave = () => {
    onSelectColor(selectedColor);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Palette className="w-5 h-5" />
            Choose Folder Color
          </DialogTitle>
          <DialogDescription>
            Select a color to help identify this folder
          </DialogDescription>
        </DialogHeader>

        <div className="py-6">
          <div className="grid grid-cols-5 gap-4">
            {FOLDER_COLORS.map((color) => (
              <motion.button
                key={color.value}
                className={cn(
                  'relative flex flex-col items-center gap-2 p-3 rounded-lg transition-all cursor-pointer',
                  'hover:bg-muted/50',
                  selectedColor === color.value && 'bg-muted'
                )}
                onClick={() => setSelectedColor(color.value)}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <div
                  className={cn(
                    'w-12 h-12 rounded-full shadow-md transition-all',
                    selectedColor === color.value &&
                      'ring-4 ring-offset-2 ring-offset-background scale-110'
                  )}
                  style={{
                    backgroundColor: color.value,
                  }}
                >
                  {selectedColor === color.value && (
                    <motion.div
                      initial={{ scale: 0, rotate: -180 }}
                      animate={{ scale: 1, rotate: 0 }}
                      className="absolute inset-0 flex items-center justify-center"
                    >
                      <Check
                        className="w-6 h-6 text-white drop-shadow-lg"
                        weight="bold"
                      />
                    </motion.div>
                  )}
                </div>
                <span className="text-xs text-muted-foreground font-medium">
                  {color.name}
                </span>
              </motion.button>
            ))}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave}>Apply Color</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

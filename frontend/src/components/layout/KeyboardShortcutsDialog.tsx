import { useEffect, useState } from 'react';
import { Dialog } from '../ui';

interface ShortcutEntry {
  keys: string[];
  description: string;
}

const SHORTCUTS: ShortcutEntry[] = [
  { keys: ['?'], description: 'Open this keyboard shortcuts guide' },
  { keys: ['Ctrl', 'K'], description: 'Open quick search (Cmd + K on macOS)' },
  { keys: ['Esc'], description: 'Close the active dialog, drawer, or menu' },
  { keys: ['Tab'], description: 'Move focus forward between interactive controls' },
  { keys: ['Shift', 'Tab'], description: 'Move focus backward between interactive controls' },
];

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function KeyboardShortcutsDialog() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      if (event.key === '?') {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };

    const onOpenEvent = () => setOpen(true);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ats:open-shortcuts', onOpenEvent);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ats:open-shortcuts', onOpenEvent);
    };
  }, []);

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="Keyboard shortcuts"
      description="Available keyboard navigation and workspace shortcuts."
    >
      <div className="space-y-3">
        <ul className="divide-y divide-[var(--color-border)] rounded-[12px] border border-[var(--color-border)]">
          {SHORTCUTS.map((item) => (
            <li
              key={item.description}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]"
            >
              <span className="text-[var(--color-text)]">{item.description}</span>
              <span className="inline-flex items-center gap-1">
                {item.keys.map((keyLabel) => (
                  <kbd
                    key={keyLabel}
                    className="inline-flex min-w-[26px] items-center justify-center rounded-[6px] border border-[var(--color-border)] bg-[var(--color-sunken)] px-2 py-0.5 font-mono text-[12px] font-medium text-[var(--color-text)]"
                  >
                    {keyLabel}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}

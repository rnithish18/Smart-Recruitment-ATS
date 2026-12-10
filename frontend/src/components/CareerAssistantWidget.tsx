import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const CareerAssistantDrawer = lazy(() => import('./CareerAssistantDrawer'));

function FloatingRobotSvg() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2.8v2.8" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="2.3" r="1.2" fill="#93C5FD" />
      <rect
        x="4"
        y="6.2"
        width="16"
        height="13.2"
        rx="4.2"
        stroke="#FFFFFF"
        strokeWidth="1.8"
      />
      <circle cx="9.2" cy="12.2" r="1.45" fill="#93C5FD" />
      <circle cx="14.8" cy="12.2" r="1.45" fill="#93C5FD" />
      <path d="M9.4 16.1h5.2" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Candidate-only floating Career assistant button, session-dismissible bubble, and lazy chat drawer.
 */
export function CareerAssistantWidget() {
  const { user } = useAuth();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const bubbleKey = `ats:assistant-bubble:${user?.id ?? 'anon'}`;

  const [open, setOpen] = useState(false);
  const [bubbleDismissed, setBubbleDismissed] = useState(() => {
    try {
      return window.sessionStorage.getItem(bubbleKey) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onOpenEvent = () => {
      setOpen(true);
      setBubbleDismissed(true);
      try {
        window.sessionStorage.setItem(bubbleKey, '1');
      } catch {
        // Storage unavailable
      }
    };
    window.addEventListener('ats:open-assistant', onOpenEvent);
    return () => window.removeEventListener('ats:open-assistant', onOpenEvent);
  }, [bubbleKey]);

  const dismissBubble = () => {
    setBubbleDismissed(true);
    try {
      window.sessionStorage.setItem(bubbleKey, '1');
    } catch {
      // Storage unavailable
    }
  };

  const handleCloseDrawer = () => {
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  if (!user || user.role !== 'CANDIDATE') {
    return null;
  }

  return (
    <>
      {open && (
        <Suspense fallback={null}>
          <CareerAssistantDrawer onClose={handleCloseDrawer} />
        </Suspense>
      )}

      <div className="fixed bottom-4 right-4 z-40 flex items-end gap-2.5 sm:bottom-6 sm:right-6">
        {!open && !bubbleDismissed && (
          <div
            data-testid="assistant-speech-bubble"
            className="hidden sm:flex items-center gap-2 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-[12px] font-medium text-[var(--color-text)]"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <button
              type="button"
              onClick={() => {
                dismissBubble();
                setOpen(true);
              }}
              className="text-left hover:text-[var(--color-primary)] cursor-pointer"
            >
              Need help finding your next role?
            </button>
            <button
              type="button"
              onClick={dismissBubble}
              aria-label="Dismiss assistant tip"
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-[var(--color-sunken)] hover:text-[var(--color-text)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <button
          ref={triggerRef}
          type="button"
          onClick={() => {
            dismissBubble();
            setOpen((v) => !v);
          }}
          aria-label={open ? 'Close Career assistant' : 'Open Career assistant'}
          aria-expanded={open}
          aria-controls="career-assistant-drawer"
          className="ats-assistant-trigger flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-white/25 text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
          style={{
            background: 'linear-gradient(135deg, #0F1B3D 0%, #2457D6 55%, #5B3FD0 100%)',
          }}
        >
          <FloatingRobotSvg />
        </button>
      </div>
    </>
  );
}

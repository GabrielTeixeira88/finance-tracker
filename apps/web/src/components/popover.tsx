import {
  type ComponentProps,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

/** Room between the panel and its button, and between the panel and the window's edges. */
const GAP = 6;
const EDGE = 8;

interface PopoverProps
  extends Omit<ComponentProps<'button'>, 'children' | 'ref' | 'type' | 'onClick'> {
  /** What the button shows. */
  trigger: ReactNode;
  /** Names the panel for screen readers. */
  label: string;
  /** Which edge of the button the panel lines up with. */
  align?: 'start' | 'end';
  /** The panel's content. `close` closes it and returns the focus to the button. */
  children: (close: () => void) => ReactNode;
}

/**
 * A button that opens a small panel next to it. The panel closes with Escape, by pressing
 * anywhere else, or by moving the focus out of it. It is placed over the page, so a table that
 * cuts off its corners does not cut it off too.
 */
export function Popover({ trigger, label, align = 'start', children, ...props }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    button.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open || !button.current || !panel.current) return;
    const [from, to] = [button.current, panel.current];
    const update = () => place(to, from, align);
    update();
    to.querySelector<HTMLElement>('input, button:not(:disabled)')?.focus({ preventScroll: true });
    // Follows its button when the page scrolls under it.
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') close();
    }
    function onLeave(event: Event) {
      if (event.target instanceof Node && !box.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onLeave);
    document.addEventListener('focusin', onLeave);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onLeave);
      document.removeEventListener('focusin', onLeave);
    };
  }, [open, close]);

  return (
    <div ref={box} className="inline-flex min-w-0 max-w-full align-middle">
      <button
        {...props}
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {trigger}
      </button>
      {open && (
        <div
          ref={panel}
          role="dialog"
          aria-label={label}
          className="fixed z-30 max-w-[calc(100vw-1rem)] overflow-hidden rounded-xl border border-line-strong bg-page text-ink shadow-lg"
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}

/** Puts `panel` below `button`, or above it when it only fits there, inside the window. */
function place(panel: HTMLElement, button: HTMLElement, align: 'start' | 'end') {
  const from = button.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = panel;
  const left = align === 'end' ? from.right - width : from.left;
  panel.style.left = `${Math.max(EDGE, Math.min(left, window.innerWidth - width - EDGE))}px`;
  const above =
    from.bottom + GAP + height > window.innerHeight - EDGE && from.top - GAP - height >= EDGE;
  // Held by the edge next to the button, so it stays there when its content gets shorter.
  panel.style.top = above ? 'auto' : `${from.bottom + GAP}px`;
  panel.style.bottom = above ? `${window.innerHeight - from.top + GAP}px` : 'auto';
}

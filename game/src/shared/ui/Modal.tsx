import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

const focusable =
  ':is(button:not(:disabled), select:not(:disabled), input:not(:disabled), summary, [tabindex="0"])';

const overlays: { element: HTMLDivElement; close: () => void }[] = [];

export function closeNestedModal() {
  if (overlays.length < 2) return false;
  overlays.at(-1)?.close();
  return true;
}

function focusClose(overlay?: HTMLDivElement) {
  overlay?.querySelector<HTMLElement>('.dialog-x')?.focus({ preventScroll: true });
}

export function Modal({
  label,
  onClose,
  className,
  header,
  footer,
  children,
}: {
  label: string;
  onClose: () => void;
  className?: string;
  header?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const overlay = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useLayoutEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useLayoutEffect(() => {
    const current = overlay.current!;
    const entry = { element: current, close: () => close.current() };
    const previous = document.activeElement;
    const app = document.querySelector<HTMLElement>('#app');
    const covered = overlays.at(-1)?.element;
    if (covered) covered.hidden = true;
    overlays.push(entry);
    if (app) app.inert = true;
    document.body.classList.add('modal-open');
    focusClose(current);
    return () => {
      const wasTop = overlays.at(-1) === entry;
      overlays.splice(overlays.indexOf(entry), 1);
      if (!wasTop) return;
      const top = overlays.at(-1)?.element;
      if (top) top.hidden = false;
      else {
        if (app) app.inert = false;
        document.body.classList.remove('modal-open');
      }
      if (previous instanceof HTMLElement && previous.isConnected && (!top || top.contains(previous)))
        previous.focus({ preventScroll: true });
      else focusClose(top);
    };
  }, []);

  return createPortal(
    <div
      className="modal-overlay"
      ref={overlay}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const items = [...event.currentTarget.querySelectorAll<HTMLElement>(focusable)].filter(
          (el) => !el.closest('[hidden], details:not([open]) > :not(summary)'),
        );
        const first = items[0],
          last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        }
        if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
    >
      <section
        className={className ? 'dialog ' + className : 'dialog'}
        role="dialog"
        aria-modal="true"
        aria-label={label}
      >
        <div className="dialog-head">
          <button
            type="button"
            className="dialog-x icon-btn"
            data-action="close"
            aria-label="Закрыть"
            onClick={onClose}
          >
            <Icon name="close" size={18} />
          </button>
          {header ?? <h2 className="dialog-title">{label}</h2>}
        </div>
        <div className="dialog-body" tabIndex={0}>
          {children}
        </div>
        {footer && <div className="dialog-foot">{footer}</div>}
      </section>
    </div>,
    document.getElementById('overlay-host') ?? document.body,
  );
}

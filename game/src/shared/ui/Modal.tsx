import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

const focusable =
  ':is(button:not(:disabled), select:not(:disabled), input:not(:disabled), summary, [tabindex="0"])';

export function Modal({
  label,
  onClose,
  className,
  header,
  children,
}: {
  label: string;
  onClose: () => void;
  className?: string;
  header?: ReactNode;
  children: ReactNode;
}) {
  const overlay = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const previous = document.activeElement;
    const app = document.querySelector<HTMLElement>('#app');
    if (app) app.inert = true;
    document.body.classList.add('modal-open');
    overlay.current?.querySelector<HTMLElement>('.dialog-x')?.focus({ preventScroll: true });
    const current = overlay.current;
    return () => {
      const other = [...document.querySelectorAll('.modal-overlay')].some(
        (node) => node !== current && node.isConnected,
      );
      if (!other) {
        if (app) app.inert = false;
        document.body.classList.remove('modal-open');
      }
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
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
          (el) => !el.closest('[hidden]'),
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
      </section>
    </div>,
    document.getElementById('overlay-host') ?? document.body,
  );
}

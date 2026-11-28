import { Icon } from './Icon';

export function BackButton({ onClick, autoFocus }: { onClick: () => void; autoFocus?: boolean }) {
  return (
    <button type="button" className="btn secondary page-back" autoFocus={autoFocus} onClick={onClick}>
      <Icon name="chevronLeft" size={16} /> Назад
    </button>
  );
}

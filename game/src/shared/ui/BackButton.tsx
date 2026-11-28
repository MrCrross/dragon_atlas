import { Icon } from './Icon';

export function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="btn secondary page-back" onClick={onClick}>
      <Icon name="chevronLeft" size={16} /> Назад
    </button>
  );
}

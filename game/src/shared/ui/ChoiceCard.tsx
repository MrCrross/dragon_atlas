import type { ReactNode } from 'react';
import { Icon } from './Icon';

interface ChoiceCardProps {
  name: string;
  image: ReactNode;
  detail?: ReactNode;
  end?: ReactNode;
  selected?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export function ChoiceCard({ name, image, detail, end, selected, disabled, onClick }: ChoiceCardProps) {
  return (
    <button
      type="button"
      className="choice-card"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
    >
      {image}
      <span className="choice-copy">
        <strong>{name}</strong>
        {detail && <small>{detail}</small>}
      </span>
      {end}
      {selected && <Icon name="check" size={16} />}
    </button>
  );
}

export function ChoiceFilter({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string; icon?: ReactNode }[];
  onChange: (value: string) => void;
}) {
  return (
    <fieldset className="choice-filter">
      <legend>{label}</legend>
      <div>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className="btn secondary"
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
          >
            {option.icon}
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

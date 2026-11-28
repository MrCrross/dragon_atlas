import { useId } from 'react';
import { FoodStockItem, type StockedFood } from './FoodStockItem';

type FoodPickerProps = {
  foods: readonly StockedFood[];
  selectedId: string;
  onSelect: (id: string) => void;
};

export function FoodPicker({ foods, selectedId, onSelect }: FoodPickerProps) {
  const group = useId();
  if (!foods.length) return null;

  return (
    <fieldset className="food-picker">
      <legend>Корм для дракона</legend>
      <div className="food-picker-options">
        {foods.map((food) => (
          <label className="food-picker-option" key={food.id}>
            <input
              type="radio"
              name={group}
              value={food.id}
              checked={food.id === selectedId}
              onChange={() => onSelect(food.id)}
            />
            <FoodStockItem food={food} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

import type { ReactNode } from 'react';

export type StockedFood = { id: string; name: string; amount: number; element: string | null };

const number = new Intl.NumberFormat('ru-RU');

export function FoodIcon({ id }: { id: string }) {
  return <img className="food-stock-icon" src={`assets/food/${id}.webp`} alt="" width={44} height={44} />;
}

export function FoodStockItem({ food, children }: { food: StockedFood; children?: ReactNode }) {
  return (
    <span className="food-stock">
      <FoodIcon id={food.id} />
      <span className="food-stock-copy">
        <strong className="food-stock-name">{food.name}</strong>{' '}
        <span className="food-stock-amount">
          {food.element ?? 'Общий корм'} · На складе {number.format(food.amount)}
        </span>
        {children}
      </span>
    </span>
  );
}

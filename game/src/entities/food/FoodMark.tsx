import type { CSSProperties } from 'react';
import { Icon } from '../../shared/ui/Icon';

const markings: Record<string, [string, string]> = {
  Огонь: ['flame', '#9a4528'],
  Вода: ['water', '#286878'],
  Зелень: ['leaf', '#496732'],
  Земля: ['map', '#796039'],
  Ветер: ['speed', '#35746c'],
  Металл: ['shield', '#566575'],
  Энергия: ['speed', '#71528c'],
  Пустота: ['compass', '#57476c'],
  Свет: ['sun', '#866120'],
  Тень: ['spark', '#635075'],
  Легенда: ['book', '#835f32'],
  Божество: ['sun', '#896130'],
  Древ: ['leaf', '#795034'],
  Первород: ['egg', '#74693b'],
  Тиран: ['swords', '#8a4035'],
  Клан: ['flag', '#41635d'],
  Пар: ['water', '#5e6887'],
  Цветение: ['leaf', '#875776'],
  Янтарь: ['crystal', '#845822'],
  Сияние: ['spark', '#795287'],
};
export function FoodMark({ element }: { element?: string | null }) {
  const [icon, color] = markings[element ?? ''] ?? ['food', '#836332'];
  return (
    <span className="food-mark" aria-hidden style={{ '--food-color': color } as CSSProperties}>
      <Icon name={icon} size={15} />
    </span>
  );
}

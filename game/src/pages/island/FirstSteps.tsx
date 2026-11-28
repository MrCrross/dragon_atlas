import type { TutorialStep } from '../../entities/game';
import { Icon } from '../../shared/ui/Icon';

export type GuideAction = 'hatchery' | 'fire' | 'water' | 'farm' | 'atlas' | 'nursery' | 'signal' | 'port';
type Hint = { title: string; text: string } & ({ button: string; action: GuideAction } | { action?: never });
const hints: Record<TutorialStep, Hint> = {
  'build-hatchery': {
    title: 'Постройте инкубатор',
    text: 'Нажмите «Строить», выберите инкубатор и укажите место на траве.',
  },
  'buy-ember': {
    title: 'Купите первое яйцо',
    text: 'Откройте инкубатор и купите яйцо Искрика за золото.',
    button: 'В инкубатор',
    action: 'hatchery',
  },
  'hatch-ember': {
    title: 'Выведите Искрика',
    text: 'Дождитесь окончания инкубации и помогите Искрику вылупиться.',
    button: 'В инкубатор',
    action: 'hatchery',
  },
  'build-fire': {
    title: 'Постройте огненное жилище',
    text: 'Искрику нужен дом его стихии. Нажмите «Строить» и выберите место на траве.',
  },
  'settle-ember': {
    title: 'Заселите Искрика',
    text: 'Откройте огненное жилище и нажмите «Заселить».',
    button: 'К жилищу',
    action: 'fire',
  },
  'collect-gold': {
    title: 'Соберите первое золото',
    text: 'Драконы накапливают золото в жилищах. В доме Искрика уже есть монеты.',
    button: 'К жилищу',
    action: 'fire',
  },
  'open-atlas': {
    title: 'Откройте Атлас',
    text: 'Нажмите на атлас у дорожного указателя, чтобы посмотреть виды драконов.',
    button: 'К указателю',
    action: 'atlas',
  },
  'build-farm': {
    title: 'Постройте луговую ферму',
    text: 'Выберите луговую ферму в строительстве. На ней можно вырастить корм для детёнышей.',
  },
  'plant-crop': {
    title: 'Посейте златозёрку',
    text: 'Откройте ферму и выберите семена златозёрки.',
    button: 'К ферме',
    action: 'farm',
  },
  'harvest-crop': {
    title: 'Соберите урожай',
    text: 'Когда златозёрка созреет, соберите её на ферме. Из неё получится корм.',
    button: 'К ферме',
    action: 'farm',
  },
  'buy-tide': {
    title: 'Купите яйцо Приливника',
    text: 'В инкубаторе теперь можно купить яйцо второго дракона.',
    button: 'В инкубатор',
    action: 'hatchery',
  },
  'hatch-tide': {
    title: 'Выведите Приливника',
    text: 'Дождитесь окончания инкубации и помогите Приливнику вылупиться.',
    button: 'В инкубатор',
    action: 'hatchery',
  },
  'build-water': {
    title: 'Постройте водное жилище',
    text: 'Нажмите «Строить» и выберите жилище стихии Воды для Приливника.',
  },
  'settle-tide': {
    title: 'Заселите Приливника',
    text: 'Откройте водное жилище и нажмите «Заселить».',
    button: 'К жилищу',
    action: 'water',
  },
  'build-den': {
    title: 'Постройте логово разведения',
    text: 'Нажмите «Строить», выберите логово и найдите для него место на острове.',
  },
  'open-nursery': {
    title: 'Откройте питомник',
    text: 'На острове теперь два дракона. В логове разведения можно подобрать первую пару.',
    button: 'В питомник',
    action: 'nursery',
  },
  'call-ship': {
    title: 'Подайте сигнал кораблю',
    text: 'Корабль откроет экспедиции. Покормите обоих драконов до 6-го уровня, чтобы получить бесплатное Логово.',
    button: 'Подать сигнал',
    action: 'signal',
  },
  'open-expeditions': {
    title: 'Корабль пришвартовался',
    text: 'Нажмите на корабль у причала, чтобы открыть карту экспедиций.',
    button: 'К причалу',
    action: 'port',
  },
};

export function FirstSteps({
  step,
  sailing,
  onAction,
}: {
  step: TutorialStep;
  sailing: boolean;
  onAction: (action: GuideAction) => void;
}) {
  const hint =
    step === 'open-expeditions' && sailing
      ? { ...hints[step], title: 'Корабль в пути', text: 'Дождитесь, пока он подойдёт к причалу.' }
      : hints[step];
  const action = hint.action;
  return (
    <aside className="first-steps" aria-label="Первые шаги" data-step={step}>
      <div aria-live="polite">
        <h2>{hint.title}</h2>
        <p>{hint.text}</p>
      </div>
      {action && (
        <button className="first-steps-action" onClick={() => onAction(action)}>
          {hint.button} <Icon name="compass" size={15} />
        </button>
      )}
    </aside>
  );
}

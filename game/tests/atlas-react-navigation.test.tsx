import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { createGameStore } from '../src/features/game-session/store';
import { establishedSave } from './established-island';

it('сохраняет выдачу атласа при переходах и возвращает фокус в прежнюю карточку после Android Back', () => {
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  try {
    const store = createGameStore({ getItem: () => JSON.stringify(establishedSave()), setItem() {} });
    render(
      <>
        <div id="app">
          <App store={store} />
        </div>
        <div id="overlay-host" />
      </>,
    );
    const nav = within(screen.getByRole('navigation', { name: 'Разделы игры' }));
    fireEvent.click(nav.getByRole('button', { name: 'Атлас' }));
    const search = screen.getByRole('searchbox') as HTMLInputElement;
    fireEvent.change(search, { target: { value: 'Искрик' } });
    fireEvent.click(screen.getByRole('button', { name: 'На острове' }));
    const card = screen.getByRole('button', { name: /Искрик/ });
    card.focus();
    fireEvent.click(card);
    let detail = within(screen.getByRole('dialog', { name: 'Искрик' }));
    expect(document.activeElement).toBe(detail.getByRole('button', { name: 'Закрыть' }));
    fireEvent.click(detail.getByRole('button', { name: /Покормить/ }));
    expect(store.getState().world.dragons[0].level).toBe(2);
    act(() => {
      expect(window.atlasBack?.()).toBe(true);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(card);
    expect(card.textContent).toMatch(/Ур. 2/);
    fireEvent.click(card);
    detail = within(screen.getByRole('dialog'));
    fireEvent.click(detail.getByRole('button', { name: /В логово разведения/ }));
    expect(screen.getByRole('heading', { name: 'Логово разведения' })).toBeTruthy();
    expect(screen.queryByRole('searchbox')).toBeNull();
    fireEvent.click(nav.getByRole('button', { name: 'Атлас' }));
    expect(screen.getByRole('searchbox')).toBe(search);
    expect(search.value).toBe('Искрик');
    expect(screen.getByRole('button', { name: 'На острове' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /Искрик/ })).toBe(card);
  } finally {
    scroll.mockRestore();
  }
});

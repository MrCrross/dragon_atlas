import { useEffect, useState } from 'react';

// Only the component displaying a deadline subscribes to the clock.
export function useClock(enabled: boolean, interval = 1000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!enabled) return;
    const update = () => setNow(Date.now());
    const visible = () => {
      if (!document.hidden) update();
    };
    const timer = window.setInterval(visible, interval);
    document.addEventListener('visibilitychange', visible);
    update();
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [enabled, interval]);
  return now;
}

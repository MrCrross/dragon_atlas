export function remaining(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  const minutes = Math.ceil(seconds / 60);
  if (seconds < 60) return seconds + ' с';
  if (minutes < 60) return minutes + ' мин';
  return Math.floor(minutes / 60) + ' ч' + (minutes % 60 ? ' ' + (minutes % 60) + ' мин' : '');
}

export function Brand({ home }: { home: () => void }) {
  return (
    <button className="brand" data-go="home" aria-label="Драконий атлас, домой" onClick={home}>
      <svg className="brand-seal" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path d="M32 2 58 16v31L32 62 6 47V16Z" stroke="currentColor" strokeWidth="1.4" />
        <path d="M32 6 54.5 18.5v26L32 57.5 9.5 44.5v-26Z" stroke="currentColor" opacity=".55" />
        <path
          d="m15 43 7-11-1-8 5 4-1-12 7 8 6-13-1 11 10-5-4 8 6 1-2 5 5 5-7 4-6-3-5 1-4 7 1 7-6-5-8 1 5-5Z"
          fill="currentColor"
        />
        <path
          d="m29 31 7-6 5 1m-7 10 8-3 5 2m-20 2-5 6"
          stroke="#193e34"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="41" cy="28.5" r="1.45" fill="#193e34" />
      </svg>
      <span className="brand-name">Драконий атлас</span>
      <span className="island-seal" aria-hidden="true">
        <img src="assets/settlement/ember.webp" alt="" />
      </span>
      <span className="island-heading">
        <small>Архипелаг Аурелии</small>
        <strong>Остров Рассвета</strong>
      </span>
    </button>
  );
}

// Гостевые макеты не читают камеры, записи, профиль или настройки: только статический пример.
import type { ComponentChildren } from "preact";
import "./guest-preview.css";

export type PreviewSection = "start" | "setup" | "source" | "video" | "plan" | "live" | "analytics" | "compare" | "records" | "sites" | "demo";

function Actions(p: { labels: string[] }) {
  return <div class="guest-actions">{p.labels.map((label) => <button type="button" class="btn" key={label} disabled>{label}</button>)}</div>;
}

function Panel(p: { title: string; children: ComponentChildren }) {
  return <section class="guest-panel"><h2>{p.title}</h2>{p.children}</section>;
}

function PlanExample() {
  return (
    <svg class="guest-diagram" viewBox="0 0 480 180" role="img" aria-label="Пример плана магазина с витриной и траекторией посетителя">
      <rect x="28" y="24" width="424" height="132" rx="8" fill="none" stroke="currentColor" strokeOpacity=".28" />
      <rect x="66" y="47" width="138" height="30" rx="5" fill="currentColor" fillOpacity=".13" />
      <rect x="298" y="54" width="106" height="65" rx="5" fill="currentColor" fillOpacity=".09" />
      <path d="M52 133 H110 Q153 133 187 107 T255 100 H289" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="5 5" />
      <circle cx="289" cy="100" r="7" fill="currentColor" />
      <circle cx="116" cy="117" r="5" fill="currentColor" fillOpacity=".55" />
    </svg>
  );
}

const METRICS = [["Прошли мимо", 320], ["Заинтересовались", 86], ["Посмотрели", 48], ["Зашли", 19]] as const;

function Funnel() {
  return <dl class="guest-funnel">{METRICS.map(([label, count]) => (
    <div key={label}><dt>{label}</dt><dd>{count}</dd><div class="guest-bar" aria-hidden="true"><i style={{ width: `${count / 3.2}%` }} /></div></div>
  ))}</dl>;
}

function WindowExample(p: { title: string }) {
  return <div class="guest-frame" role="img" aria-label={p.title}><span>{p.title}</span><div class="guest-frame-zone" /><div class="guest-frame-line" /></div>;
}

const CONTENT: Record<PreviewSection, { title: string; lead: string }> = {
  start: { title: "Как начать работать", lead: "Посмотрите, как Mantis настраивает камеры, считает посетителей и показывает результаты." },
  setup: { title: "Настройка камеры", lead: "Подключите камеру и отметьте на кадре витрину, вход и линию прохода." },
  source: { title: "Источник", lead: "Выберите, откуда Mantis будет получать изображение для подсчёта." },
  video: { title: "Проверка на видеофайле", lead: "Выберите готовый ролик, разметьте кадр и посмотрите результаты анализа. Доступно на тарифах «Витрина» и «Сеть» при положительном балансе." },
  plan: { title: "План точки", lead: "Нанесите на план витрину, входы и зоны, чтобы видеть движение посетителей." },
  live: { title: "Live", lead: "Следите за подсчётом в реальном времени: смотрите кадры с камеры, траектории на плане и счётчики за сегодня." },
  analytics: { title: "Аналитика", lead: "Смотрите воронку, посещаемость по часам и дням и готовьте отчёты за выбранный период." },
  compare: { title: "Дополнительная аналитика", lead: "Сравнивайте два периода, две записи или разные варианты оформления витрины." },
  records: { title: "Записи", lead: "Пересматривайте сохранённые фрагменты с траекториями посетителей на плане." },
  sites: { title: "Точки", lead: "Следите за камерами и счётчиками разных магазинов в одном месте." },
  demo: { title: "Демо", lead: "Пример того, как движение посетителей отображается на плане магазина." },
};

function PreviewContent(p: { section: PreviewSection }) {
  switch (p.section) {
    case "start": return <div class="guest-grid">
      <Panel title="1. Настройте камеру"><WindowExample title="Разметка кадра" /><Actions labels={["Добавить камеру"]} /></Panel>
      <Panel title="2. Запустите подсчёт"><PlanExample /><Actions labels={["Запустить подсчёт"]} /></Panel>
      <Panel title="3. Смотрите аналитику"><Funnel /><Actions labels={["Отчёт PDF"]} /></Panel>
    </div>;
    case "setup": return <div class="guest-grid">
      <Panel title="Камера 1 · Витрина"><WindowExample title="Разметка кадра" /><Actions labels={["Добавить камеру", "Настроить", "На план"]} /></Panel>
      <Panel title="План точки"><PlanExample /><Actions labels={["Открыть план точки", "Проверить на видеофайле"]} /></Panel>
    </div>;
    case "source": return <Panel title="Тип источника"><Actions labels={["Камера компьютера или USB", "IP-камера", "Видеофайл", "Далее"]} /></Panel>;
    case "video": return <Panel title="Видео → Разметка → Анализ → Итоги"><WindowExample title="Кадр из видеофайла" /><Actions labels={["Выбрать видео", "Запустить анализ", "Выгрузить CSV", "Выгрузить JSON"]} /></Panel>;
    case "plan": return <Panel title="Схема магазина"><PlanExample /><Actions labels={["Загрузить план", "Добавить зону", "Сохранить"]} /></Panel>;
    case "live": return <div class="guest-grid">
      <Panel title="План точки"><Actions labels={["Реалистичное видео", "Схематичное видео"]} /><PlanExample /><Actions labels={["Настроить камеру", "Запустить подсчёт", "Записать фрагмент", "На весь экран"]} /></Panel>
      <Panel title="Счётчики за сегодня"><Funnel /></Panel>
    </div>;
    case "analytics": return <>
      <Actions labels={["Сегодня", "7 дней", "30 дней", "Выбрать период", "Оформления витрины", "Отчёт PDF"]} />
      <div class="guest-grid">
        <Panel title="Воронка посетителей"><Funnel /></Panel>
        <Panel title="Посещаемость по часам"><div class="guest-columns" role="img" aria-label="Пример графика посещаемости по часам">{[18, 30, 42, 63, 48, 73, 91, 77, 52, 33].map((h) => <i key={h} style={{ height: `${h}%` }} />)}</div><p>10:00 — 19:00</p></Panel>
      </div>
    </>;
    case "compare": return <>
      <Actions labels={["Сохранённые записи", "Периоды", "Выбрать A", "Выбрать B", "Сохранить", "Отчёт для клиента"]} />
      <Panel title="A/B-тестирование"><table class="guest-table"><thead><tr><th scope="col">Показатель</th><th scope="col">A</th><th scope="col">B</th></tr></thead><tbody><tr><th scope="row">Посмотрели на витрину</th><td>12%</td><td>15%</td></tr><tr><th scope="row">Зашли</th><td>4%</td><td>6%</td></tr></tbody></table></Panel>
    </>;
    case "records": return <Panel title="Пример записи · У витрины"><PlanExample /><input type="range" aria-label="Перемотка записи" value={20} disabled /><Actions labels={["Воспроизвести", "Записать новый фрагмент", "Переименовать", "Удалить"]} /></Panel>;
    case "sites": return <Panel title="Магазин · Центральная улица"><PlanExample /><Actions labels={["Выбрать точку", "Открыть план"]} /></Panel>;
    case "demo": return <Panel title="Пример подсчёта"><PlanExample /><Actions labels={["Запустить демо", "Сохранить запись"]} /></Panel>;
  }
}

export function GuestPreview(p: { section: PreviewSection; onLogin: () => void; title?: string; className?: string }) {
  const content = CONTENT[p.section];
  return (
    <main class={`guest-preview${p.className ? ` ${p.className}` : ""}`} aria-labelledby="guest-title">
      <header class="guest-head"><h1 id="guest-title">{p.title ?? content.title}</h1><p>{content.lead}</p></header>
      <aside class="guest-notice" aria-label="Гостевой просмотр">
        <div><b>Гостевой просмотр</b><p>На экране демонстрационные данные. Войдите или зарегистрируйтесь, чтобы пользоваться функциями.</p></div>
        <button type="button" class="btn primary" onClick={p.onLogin}>Войти или зарегистрироваться</button>
      </aside>
      <PreviewContent section={p.section} />
    </main>
  );
}

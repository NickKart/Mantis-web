// Тарифы Mantis и расчёт списаний. Общий код для сервера (api/*) и интерфейса (src/app).
// Цены – с https://rcmit.ru/mantis/: за одну камеру в месяц, в копейках.
// Без зависимостей от Node и браузера, чтобы считать одинаково везде и проверять тестами.

export type PlanId = "start" | "vitrina" | "set";
export type Period = "month" | "year";

export interface Tariff {
  id: PlanId;
  name: string;
  /** Цена за камеру в месяц, копейки. */
  month: number;
  /** Цена за камеру в месяц при оплате за год, копейки; null – годовой оплаты нет. */
  year: number | null;
  minCameras: number;
  maxCameras: number;
  trial: boolean;
  equipment: string;
  features: string[];
}

export const TARIFFS: Record<PlanId, Tariff> = {
  start: {
    id: "start", name: "Старт", month: 0, year: null, minCameras: 1, maxCameras: 1, trial: false,
    equipment: "Телефон, встроенная или USB-камера компьютера",
    features: ["Аналитика", "Отчёт в PDF с меткой «Сделано в Мантис»"],
  },
  vitrina: {
    id: "vitrina", name: "Витрина", month: 450_00, year: 400_00, minCameras: 2, maxCameras: 4, trial: true,
    equipment: "Телефон, встроенная, USB- или IP-камера",
    features: ["Аналитика", "Расширенная аналитика", "Отчёт в PDF без метки"],
  },
  set: {
    id: "set", name: "Сеть", month: 500_00, year: 450_00, minCameras: 5, maxCameras: 100, trial: false,
    equipment: "Компьютер с USB- или IP-камерой",
    features: ["Аналитика", "Расширенная аналитика", "Сравнение точек", "Конверсия по чекам", "Интеграция с 1С и кассами", "API"],
  },
};

export const PLAN_IDS: PlanId[] = ["start", "vitrina", "set"];
export const MAX_CAMERAS = 100;
export const TRIAL_DAYS = 7;
/** Если подписка закончилась не позже этого срока, следующий месяц идёт встык, без разрыва. */
const GRACE_MS = 3 * 24 * 3600_000;

export const isPlan = (x: unknown): x is PlanId => typeof x === "string" && x in TARIFFS;

/** Тариф по числу камер: 1 – Старт, 2–4 – Витрина, от 5 – Сеть. */
export function planForCameras(cameras: number): PlanId {
  if (cameras <= 1) return "start";
  if (cameras <= 4) return "vitrina";
  return "set";
}

/** Месячное списание за все камеры, копейки. annual – действует оплата за год. */
export function monthlyCharge(plan: PlanId, cameras: number, annual: boolean): number {
  const t = TARIFFS[plan];
  return (annual && t.year != null ? t.year : t.month) * cameras;
}

export interface Selection {
  plan: PlanId;
  cameras: number;
  period: Period;
}

/** Проверить выбор пользователя. Возвращает текст ошибки или null. */
export function checkSelection(s: Partial<Selection>): string | null {
  if (!isPlan(s.plan)) return "Неизвестный тариф";
  const n = s.cameras;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > MAX_CAMERAS) return "Число камер – от 1 до 100";
  const t = TARIFFS[s.plan];
  if (n < t.minCameras || n > t.maxCameras) return `Тариф «${t.name}» – для ${rangeText(t)}`;
  if (s.period !== "month" && s.period !== "year") return "Неизвестный период оплаты";
  if (s.period === "year" && t.year == null) return `У тарифа «${t.name}» нет оплаты за год`;
  return null;
}

/** Сумма платежа за выбранный тариф: месяц или 12 месяцев по годовой цене, копейки. */
export function paymentAmount(s: Selection): number {
  return s.period === "year" ? monthlyCharge(s.plan, s.cameras, true) * 12 : monthlyCharge(s.plan, s.cameras, false);
}

export function rangeText(t: Tariff): string {
  if (t.minCameras === t.maxCameras) return `${t.minCameras} ${plural(t.minCameras, "камера", "камеры", "камер")}`;
  if (t.maxCameras >= MAX_CAMERAS) return `${t.minCameras} и более камер`;
  return `${t.minCameras}–${t.maxCameras} камер`;
}

export function describeSelection(s: Selection): string {
  const t = TARIFFS[s.plan];
  return `Mantis, тариф «${t.name}», ${s.cameras} ${plural(s.cameras, "камера", "камеры", "камер")}, ${s.period === "year" ? "12 мес." : "1 мес."}`;
}

export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

/** Прибавить месяцы к дате (мс), 31 января + 1 месяц = 28/29 февраля. */
export function addMonths(ms: number, months: number): number {
  const d = new Date(ms);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.getTime();
}

// ---------------------------------------------------------------- состояние счёта

export type Status = "none" | "trial" | "active" | "expired";

/** Сохранённая в ЮKassa карта для автоплатежей. */
export interface Card {
  id: string;
  title: string;
}

/** Счёт пользователя. Деньги – копейки, даты – мс. */
export interface Account {
  balance: number;
  plan: PlanId | null;
  cameras: number;
  /** До какого момента месячные списания идут по годовой цене (оплачен год). */
  annualUntil: number | null;
  /** До какого момента подписка оплачена (или идёт пробный период). */
  paidUntil: number | null;
  status: Status;
  trialUsed: boolean;
  autoRenew: boolean;
  /** Карта для автоплатежей: если на балансе не хватает на месяц, недостающее списывается с неё. */
  card: Card | null;
  /** Последняя неудачная попытка автоплатежа (текст для пользователя). */
  autopayError: string | null;
}

export const emptyAccount = (): Account => ({
  balance: 0, plan: null, cameras: 1, annualUntil: null, paidUntil: null, status: "none", trialUsed: false, autoRenew: true,
  card: null, autopayError: null,
});

export interface Entry {
  type: "topup" | "charge" | "trial";
  /** + зачисление, − списание, копейки. */
  amount: number;
  balanceAfter: number;
  at: number;
  plan: PlanId | null;
  cameras: number;
  from?: number;
  to?: number;
  annual?: boolean;
  paymentId?: string;
  note: string;
}

/**
 * Списать с баланса за месяцы, срок которых наступил. Чистая функция: возвращает новое состояние и записи журнала.
 * Месяц списывается, если подписка закончилась, автопродление включено и денег хватает на месяц целиком;
 * иначе подписка помечается закончившейся и ждёт пополнения.
 */
export function applyCharges(acc: Account, now: number): { account: Account; entries: Entry[] } {
  const a = { ...acc };
  const entries: Entry[] = [];
  if (a.plan && TARIFFS[a.plan].month === 0) return { account: a, entries };
  for (let i = 0; i < 24; i++) {
    if (a.paidUntil != null && a.paidUntil > now) break;
    if (!a.plan) {
      a.status = "none";
      break;
    }
    if (!a.autoRenew) {
      a.status = a.paidUntil == null ? "none" : "expired";
      break;
    }
    const from = a.paidUntil != null && now - a.paidUntil <= GRACE_MS ? a.paidUntil : now;
    const annual = a.annualUntil != null && from < a.annualUntil;
    const cost = monthlyCharge(a.plan, a.cameras, annual);
    if (a.balance < cost) {
      a.status = a.paidUntil == null ? "none" : "expired";
      break;
    }
    const to = addMonths(from, 1);
    a.balance -= cost;
    a.paidUntil = to;
    a.status = "active";
    entries.push({
      type: "charge", amount: -cost, balanceAfter: a.balance, at: now, plan: a.plan, cameras: a.cameras,
      from, to, annual, note: `Подписка «${TARIFFS[a.plan].name}», ${a.cameras} ${plural(a.cameras, "камера", "камеры", "камер")}${annual ? ", по годовой цене" : ""}`,
    });
  }
  if (a.paidUntil != null && a.paidUntil > now && a.status !== "trial") a.status = "active";
  return { account: a, entries };
}

/** Зачислить оплату: деньги на баланс, выбранный тариф – в счёт; при оплате за год – 12 месяцев по годовой цене. */
export function applyTopup(
  acc: Account, sel: Selection, amount: number, paymentId: string, now: number, auto = false,
): { account: Account; entries: Entry[] } {
  const a = { ...acc, balance: acc.balance + amount, plan: sel.plan, cameras: sel.cameras, autoRenew: true, autopayError: null };
  if (sel.period === "year") {
    const start = a.annualUntil != null && a.annualUntil > now ? a.annualUntil
      : a.paidUntil != null && a.paidUntil > now ? a.paidUntil : now;
    a.annualUntil = addMonths(start, 12);
  }
  const top: Entry = {
    type: "topup", amount, balanceAfter: a.balance, at: now, plan: sel.plan, cameras: sel.cameras, paymentId,
    note: auto
      ? `Автоплатёж с карты${acc.card ? ` ${acc.card.title}` : ""}: продление «${TARIFFS[sel.plan].name}»`
      : `Оплата через ЮKassa: ${describeSelection(sel).replace(/^Mantis, /, "")}`,
  };
  const r = applyCharges(a, now);
  return { account: r.account, entries: [top, ...r.entries] };
}

/** Начать пробный период: 7 дней без списания, один раз на аккаунт, только «Витрина». */
export function startTrial(acc: Account, plan: PlanId, cameras: number, now: number): { account: Account; entry: Entry } | string {
  if (acc.trialUsed) return "Пробный период уже был";
  if (!TARIFFS[plan].trial) return `У тарифа «${TARIFFS[plan].name}» нет пробного периода`;
  if (acc.plan && TARIFFS[acc.plan].month > 0 && acc.paidUntil != null && acc.paidUntil > now) return "Подписка уже действует";
  const err = checkSelection({ plan, cameras, period: "month" });
  if (err) return err;
  const to = now + TRIAL_DAYS * 24 * 3600_000;
  const account: Account = { ...acc, plan, cameras, paidUntil: to, status: "trial", trialUsed: true, autoRenew: true };
  return {
    account,
    entry: { type: "trial", amount: 0, balanceAfter: acc.balance, at: now, plan, cameras, from: now, to, note: `Пробный период ${TRIAL_DAYS} дней, тариф «${TARIFFS[plan].name}»` },
  };
}

/**
 * Перейти на бесплатный тариф без оплаты и карты: срок и годовая цена сбрасываются,
 * баланс, карта и история остаются. Платные тарифы подключаются только оплатой.
 */
export function chooseFree(acc: Account, plan: PlanId): { account: Account; entries: Entry[] } {
  const t = TARIFFS[plan];
  if (t.month !== 0) throw new Error(`Тариф «${t.name}» подключается оплатой`);
  if (acc.plan === plan && acc.cameras === t.maxCameras && acc.paidUntil == null && acc.annualUntil == null) {
    return { account: acc, entries: [] };
  }
  return {
    account: { ...acc, plan, cameras: t.maxCameras, annualUntil: null, paidUntil: null, status: "active", autopayError: null },
    entries: [],
  };
}

/** Следующее списание: когда, сколько, хватает ли баланса и сколько возьмём с карты. */
export function nextCharge(acc: Account, now: number): { at: number; amount: number; enough: boolean; fromCard: number } | null {
  if (!acc.plan || TARIFFS[acc.plan].month === 0 || !acc.autoRenew) return null;
  const at = acc.paidUntil != null && acc.paidUntil > now ? acc.paidUntil : now;
  const amount = monthlyCharge(acc.plan, acc.cameras, acc.annualUntil != null && at < acc.annualUntil);
  const enough = acc.balance >= amount;
  // после 3 дней неудачных попыток с карты больше не списываем – только ручная оплата
  const cardOk = !!acc.card && (acc.paidUntil == null || acc.paidUntil > now || now - acc.paidUntil <= GRACE_MS);
  return { at, amount, enough, fromCard: !enough && cardOk ? Math.max(100, amount - acc.balance) : 0 };
}

/**
 * Сколько списать с карты автоплатежом, чтобы продлить подписку (копейки), или null – не нужно.
 * Только если срок закончился не больше 3 дней назад: дальше попытки прекращаются, пока пользователь
 * не оплатит сам. Минимум 1 ₽ – меньше ЮKassa не принимает.
 */
export function autopayAmount(acc: Account, now: number): number | null {
  if (!acc.card || !acc.plan || TARIFFS[acc.plan].month === 0 || !acc.autoRenew || acc.paidUntil == null) return null;
  if (acc.paidUntil > now || now - acc.paidUntil > GRACE_MS) return null;
  const cost = monthlyCharge(acc.plan, acc.cameras, acc.annualUntil != null && acc.paidUntil < acc.annualUntil);
  if (acc.balance >= cost) return null;
  return Math.max(100, cost - acc.balance);
}

/** Номер попытки автоплатежа для этого срока: 0 в первые сутки после окончания, 1 во вторые… */
export function autopayAttempt(acc: Account, now: number): number {
  return acc.paidUntil == null ? 0 : Math.floor((now - acc.paidUntil) / (24 * 3600_000));
}

/** Рубли из копеек: «1 350 ₽», «190,50 ₽». */
export function rub(kop: number): string {
  const r = kop / 100;
  return `${r < 0 ? "−" : ""}${Math.abs(r).toLocaleString("ru-RU", { minimumFractionDigits: Number.isInteger(r) ? 0 : 2, maximumFractionDigits: 2 })} ₽`;
}

// POST /api/billing/choose {plan} – перейти на бесплатный тариф («Старт») без оплаты и карты.
import { HttpError, body, caller, handler, json } from "../_lib/server.js";
import { setFreePlan } from "../_lib/store.js";
import { TARIFFS, isPlan } from "../_lib/tariffs.js";

export default handler(["POST"], async (req) => {
  const me = await caller(req);
  const b = await body<{ plan?: string }>(req);
  if (!isPlan(b.plan)) throw new HttpError(400, "Неизвестный тариф");
  const t = TARIFFS[b.plan];
  if (t.month !== 0) throw new HttpError(400, `Тариф «${t.name}» подключается оплатой`);
  return json(req, { account: await setFreePlan(me.uid, b.plan) });
});

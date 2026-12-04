// Проверка доступа без продления подписки, списаний или синхронизации платежей.
import { caller, handler, json } from "../_lib/server.js";
import { getAccount } from "../_lib/store.js";

export default handler(["GET"], async (req) => {
  const { uid } = await caller(req);
  const { account } = await getAccount(uid);
  const allowed = account.balance > 0 && (account.plan === "vitrina" || account.plan === "set");
  return json(req, { allowed });
});

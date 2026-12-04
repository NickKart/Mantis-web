import { expect, it, vi } from "vitest";
import pay from "../api/billing/pay";
import { savePayment } from "../api/_lib/store";
import { createPayment } from "../api/_lib/yookassa";

vi.mock("../api/_lib/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("../api/_lib/server")>(),
  caller: async () => ({ uid: "test-user", email: null }),
}));
vi.mock("../api/_lib/store", () => ({ savePayment: vi.fn() }));
vi.mock("../api/_lib/yookassa", () => ({ autopayEnabled: () => false, createPayment: vi.fn() }));

it("не отправляет оплату бесплатного «Старта» в ЮKassa и не создаёт запись платежа", async () => {
  const res = await pay.fetch(new Request("https://mantis-web-snowy.vercel.app/api/billing/pay", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ plan: "start", cameras: 1, period: "month" }),
  }));
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: "Тариф «Старт» бесплатный и не требует оплаты" });
  expect(createPayment).not.toHaveBeenCalled();
  expect(savePayment).not.toHaveBeenCalled();
});

import { expect, it, vi } from "vitest";
import choose from "../api/billing/choose";
import { setFreePlan } from "../api/_lib/store";
import { emptyAccount } from "../api/_lib/tariffs";

vi.mock("../api/_lib/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("../api/_lib/server")>(),
  caller: async () => ({ uid: "test-user", email: null }),
}));
vi.mock("../api/_lib/store", () => ({ setFreePlan: vi.fn() }));

const post = (payload: unknown) => choose.fetch(new Request("https://mantis-web-snowy.vercel.app/api/billing/choose", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(payload),
}));

it("подключает бесплатный «Старт» без оплаты", async () => {
  const account = { ...emptyAccount(), plan: "start" as const, status: "active" as const };
  vi.mocked(setFreePlan).mockResolvedValue(account);
  const res = await post({ plan: "start" });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ account });
  expect(setFreePlan).toHaveBeenCalledExactlyOnceWith("test-user", "start");
});

it.each([{ plan: "vitrina" }, { plan: "set" }])("платный тариф $plan не подключается кнопкой", async ({ plan }) => {
  const res = await post({ plan });
  expect(res.status).toBe(400);
  expect((await res.json()).error).toMatch(/подключается оплатой/);
  expect(setFreePlan).not.toHaveBeenCalled();
});

it("неизвестный тариф отклоняется", async () => {
  const res = await post({ plan: "free" });
  expect(res.status).toBe(400);
  expect((await res.json()).error).toBe("Неизвестный тариф");
  expect(setFreePlan).not.toHaveBeenCalled();
});

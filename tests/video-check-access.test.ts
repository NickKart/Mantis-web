import { beforeEach, describe, expect, it, vi } from "vitest";
import videoCheckAccess from "../api/billing/video-check-access";
import { getAccount } from "../api/_lib/store";
import { type Account, emptyAccount } from "../api/_lib/tariffs";

vi.mock("../api/_lib/store", () => ({ getAccount: vi.fn() }));
vi.mock("../api/_lib/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/_lib/server")>();
  return {
    ...actual,
    caller: (req: Request) => req.headers.get("authorization") === "Bearer test-session"
      ? Promise.resolve({ uid: "signed-in-uid", email: null })
      : actual.caller(req),
  };
});

const req = (authenticated = true) => new Request("https://mantis-web-snowy.vercel.app/api/billing/video-check-access?uid=other-user", {
  headers: authenticated ? { authorization: "Bearer test-session" } : {},
});

beforeEach(() => vi.resetAllMocks());

describe("доступ к проверке на видеофайле", () => {
  it.each<{ plan: Account["plan"]; balance: number; allowed: boolean }>([
    { plan: "vitrina", balance: 1, allowed: true },
    { plan: "set", balance: 1, allowed: true },
    { plan: "start", balance: 90000, allowed: false },
    { plan: null, balance: 90000, allowed: false },
    { plan: "vitrina", balance: 0, allowed: false },
    { plan: "set", balance: 0, allowed: false },
    { plan: "set", balance: -1, allowed: false },
  ])("тариф $plan, баланс $balance → $allowed", async ({ plan, balance, allowed }) => {
    vi.mocked(getAccount).mockResolvedValue({ account: { ...emptyAccount(), plan, balance }, email: null });
    const response = await videoCheckAccess.fetch(req());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ allowed });
    expect(getAccount).toHaveBeenCalledExactlyOnceWith("signed-in-uid");
  });

  it("без сессии не читает счёт", async () => {
    expect((await videoCheckAccess.fetch(req(false))).status).toBe(401);
    expect(getAccount).not.toHaveBeenCalled();
  });
});

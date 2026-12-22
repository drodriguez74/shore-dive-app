// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { researchDiveSitesNear } from "@/lib/site-discovery/area-research";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/site-discovery/area-research", () => ({ researchDiveSitesNear: vi.fn() }));

const research = vi.mocked(researchDiveSitesNear);

function useClients(insertResult: { data: unknown; error: unknown }) {
  const builder = {
    insert: () => builder,
    select: () => builder,
    single: () => Promise.resolve(insertResult),
  };
  vi.mocked(createClient).mockResolvedValue({
    auth: { getUser: () => Promise.resolve({ data: { user: { id: "user-1" } }, error: null }) },
    from: () => builder,
  } as unknown as Awaited<ReturnType<typeof createClient>>);

  const update = vi.fn(() => ({ eq: () => Promise.resolve({ error: null }) }));
  vi.mocked(createAdminClient).mockReturnValue({
    from: () => ({ select: () => ({ gte: () => Promise.resolve({ count: 0, error: null }) }), update }),
  } as unknown as ReturnType<typeof createAdminClient>);
  return { update };
}

const request = () =>
  new NextRequest("http://localhost/api/sites/research-area", {
    method: "POST",
    body: JSON.stringify({ latitude: 26.7, longitude: -80 }),
  });

describe("POST /api/sites/research-area", () => {
  beforeEach(() => {
    research.mockResolvedValue({ candidates: [], error: null });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
  });
  afterEach(() => vi.clearAllMocks());

  it("searches once the call is logged, then records the result count", async () => {
    const { update } = useClients({ data: { id: "log-1" }, error: null });

    expect((await POST(request())).status).toBe(200);
    expect(research).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({ candidate_count: 0 });
  });

  it.each([
    ["Rate limit exceeded: you can submit at most 5 row(s)", 429],
    ["connection reset", 503],
  ])("spends nothing when the reservation fails (%s)", async (message, status) => {
    useClients({ data: null, error: { message } });

    expect((await POST(request())).status).toBe(status);
    expect(research).not.toHaveBeenCalled();
  });
});

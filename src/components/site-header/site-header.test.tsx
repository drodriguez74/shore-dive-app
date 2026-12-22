// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { SiteHeader } from "./site-header";
import { createClient } from "@/lib/supabase/client";

vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

function useSession(session: unknown) {
  vi.mocked(createClient).mockReturnValue({
    auth: {
      onAuthStateChange: (callback: (event: string, session: unknown) => void) => {
        queueMicrotask(() => callback("INITIAL_SESSION", session));
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
  } as unknown as ReturnType<typeof createClient>);
}

describe("SiteHeader", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows the account once the stored session is read", async () => {
    useSession({ user: { email: "diver@example.com" } });
    render(<SiteHeader />);
    expect(await screen.findByText("diver@example.com")).toBeTruthy();
    expect(screen.queryByText("Sign in")).toBeNull();
  });

  it("offers sign-in when there is no session", async () => {
    useSession(null);
    render(<SiteHeader />);
    expect(await screen.findByText("Sign in")).toBeTruthy();
  });

  it("still renders, signed out, without Supabase configured", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(createClient).mockImplementation(() => {
      throw new Error("Missing env vars");
    });
    render(<SiteHeader />);
    expect(screen.getByText("Safe-Return")).toBeTruthy();
    expect(await screen.findByText("Sign in")).toBeTruthy();
  });
});

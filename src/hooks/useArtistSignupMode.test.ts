import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabaseClient", () => ({
  supabase: {
    rpc: vi.fn(),
  },
}));

import { supabase } from "@/lib/supabaseClient";
import { createArtistAccount, fetchArtistSignupMode } from "./useArtistSignupMode";

const rpcMock = supabase.rpc as ReturnType<typeof vi.fn>;

describe("artist signup mode", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns open when direct signup is enabled", async () => {
    rpcMock.mockResolvedValue({ data: "open", error: null });

    await expect(fetchArtistSignupMode()).resolves.toBe("open");
    expect(rpcMock).toHaveBeenCalledWith("get_artist_signup_mode");
  });

  it("fails closed to application mode for other values", async () => {
    rpcMock.mockResolvedValue({ data: "unexpected", error: null });

    await expect(fetchArtistSignupMode()).resolves.toBe("application");
  });

  it("throws when the server mode cannot be read", async () => {
    rpcMock.mockResolvedValue({ data: null, error: new Error("Unavailable") });

    await expect(fetchArtistSignupMode()).rejects.toThrow("Unavailable");
  });

  it("requests account creation without accepting a client-supplied user id", async () => {
    rpcMock.mockResolvedValue({ error: null });

    await expect(createArtistAccount()).resolves.toBeUndefined();
    expect(rpcMock).toHaveBeenCalledWith("create_artist_account");
  });

  it("surfaces server-side account creation errors", async () => {
    rpcMock.mockResolvedValue({ error: new Error("Direct artist signup is closed") });

    await expect(createArtistAccount()).rejects.toThrow("Direct artist signup is closed");
  });
});
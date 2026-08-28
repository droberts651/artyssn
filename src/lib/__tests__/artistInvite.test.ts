// @vitest-environment jsdom
// (environmentMatchGlobs didn't reliably apply per-file in this vitest
// version — this docblock directive is vitest's documented, guaranteed
// per-file override, needed here for the real `sessionStorage` global.)
import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock supabase before importing the module under test
vi.mock("@/lib/supabaseClient", () => ({
  supabase: {
    rpc: vi.fn(),
  },
}));

import { supabase } from "@/lib/supabaseClient";
import {
  getPendingInviteCode,
  clearPendingInvite,
  upgradeProfileToArtist,
  applyPendingArtistInvite,
} from "../artistInvite";

const setPendingInvite = (code: string, id = "invite-id-1") => {
  sessionStorage.setItem("artyssn_invite_code", code);
  sessionStorage.setItem("artyssn_invite_id", id);
};

describe("artistInvite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  describe("getPendingInviteCode / clearPendingInvite", () => {
    it("reads back a code that was stored", () => {
      setPendingInvite("WELCOME2026");
      expect(getPendingInviteCode()).toBe("WELCOME2026");
    });

    it("returns null when nothing is pending", () => {
      expect(getPendingInviteCode()).toBeNull();
    });

    it("clears both the code and the id", () => {
      setPendingInvite("WELCOME2026");
      clearPendingInvite();
      expect(sessionStorage.getItem("artyssn_invite_code")).toBeNull();
      expect(sessionStorage.getItem("artyssn_invite_id")).toBeNull();
    });
  });

  describe("upgradeProfileToArtist", () => {
    it("calls convert_to_artist with the code and clears the pending invite on success", async () => {
      (supabase.rpc as ReturnType<typeof vi.fn>).mockResolvedValue({ error: null });
      setPendingInvite("WELCOME2026");

      await upgradeProfileToArtist("WELCOME2026");

      expect(supabase.rpc).toHaveBeenCalledWith("convert_to_artist", { invite_code_input: "WELCOME2026" });
      expect(getPendingInviteCode()).toBeNull();
    });

    it("throws and leaves the pending invite untouched when the RPC errors", async () => {
      (supabase.rpc as ReturnType<typeof vi.fn>).mockResolvedValue({
        error: { message: "This invite code has expired" },
      });
      setPendingInvite("EXPIRED123");

      await expect(upgradeProfileToArtist("EXPIRED123")).rejects.toMatchObject({
        message: "This invite code has expired",
      });
      // Not cleared — stays retryable
      expect(getPendingInviteCode()).toBe("EXPIRED123");
    });
  });

  describe("applyPendingArtistInvite", () => {
    it("does nothing when there's no pending invite code", async () => {
      const result = await applyPendingArtistInvite("customer");

      expect(result).toEqual({ applied: false, attempted: false });
      expect(supabase.rpc).not.toHaveBeenCalled();
    });

    it("does nothing when a code is pending but the profile isn't a customer", async () => {
      setPendingInvite("WELCOME2026");

      const result = await applyPendingArtistInvite("artist");

      expect(result).toEqual({ applied: false, attempted: false });
      expect(supabase.rpc).not.toHaveBeenCalled();
      // Left alone for a case that genuinely needs it later — not our call to burn it
      expect(getPendingInviteCode()).toBe("WELCOME2026");
    });

    it("upgrades a customer with a valid pending invite code", async () => {
      (supabase.rpc as ReturnType<typeof vi.fn>).mockResolvedValue({ error: null });
      setPendingInvite("WELCOME2026");

      const result = await applyPendingArtistInvite("customer");

      expect(result).toEqual({ applied: true, attempted: true });
      expect(supabase.rpc).toHaveBeenCalledWith("convert_to_artist", { invite_code_input: "WELCOME2026" });
      expect(getPendingInviteCode()).toBeNull();
    });

    it("reports a clear error and leaves the invite code consumable on failure", async () => {
      (supabase.rpc as ReturnType<typeof vi.fn>).mockResolvedValue({
        error: { message: "This invite code has already been used the maximum number of times" },
      });
      setPendingInvite("USEDUP1");

      const result = await applyPendingArtistInvite("customer");

      expect(result.applied).toBe(false);
      expect(result.attempted).toBe(true);
      expect(result.error).toBe("This invite code has already been used the maximum number of times");
      // Not consumed — the code is still sitting there for a retry, not burned on a failed attempt
      expect(getPendingInviteCode()).toBe("USEDUP1");
    });

    it("falls back to a generic message for an unrecognized error shape (e.g. a network failure)", async () => {
      (supabase.rpc as ReturnType<typeof vi.fn>).mockRejectedValue(new TypeError("Failed to fetch"));
      setPendingInvite("WELCOME2026");

      const result = await applyPendingArtistInvite("customer");

      expect(result.applied).toBe(false);
      expect(result.attempted).toBe(true);
      expect(result.error).toBe("Network error. Please check your connection and try again.");
      expect(getPendingInviteCode()).toBe("WELCOME2026");
    });
  });
});

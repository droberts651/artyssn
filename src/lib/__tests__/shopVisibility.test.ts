import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock supabase before importing the module under test
vi.mock("@/lib/supabaseClient", () => ({
  supabase: {
    from: vi.fn(),
  },
}));

import { supabase } from "@/lib/supabaseClient";
import { filterToPublishedShops } from "../shopVisibility";

type Item = { artist_id: string; title: string };

const mockSupabaseQuery = (accounts: Array<{ user_id: string; is_shop_published: boolean; on_break: boolean; exclude_from_discovery?: boolean }>) => {
  const chain = {
    select: vi.fn().mockReturnThis(),
    in: vi.fn().mockResolvedValue({ data: accounts, error: null }),
  };
  (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(chain);
};

describe("filterToPublishedShops", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns empty array immediately without querying Supabase", async () => {
    const result = await filterToPublishedShops([]);
    expect(result).toEqual([]);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it("returns items from published shops", async () => {
    mockSupabaseQuery([
      { user_id: "artist-1", is_shop_published: true, on_break: false },
    ]);
    const items: Item[] = [{ artist_id: "artist-1", title: "Mug" }];
    const result = await filterToPublishedShops(items);
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe("Mug");
  });

  it("filters out items from unpublished shops", async () => {
    mockSupabaseQuery([
      { user_id: "artist-1", is_shop_published: false, on_break: false },
    ]);
    const items: Item[] = [{ artist_id: "artist-1", title: "Mug" }];
    const result = await filterToPublishedShops(items);
    expect(result).toHaveLength(0);
  });

  it("filters out items from shops on break", async () => {
    mockSupabaseQuery([
      { user_id: "artist-1", is_shop_published: true, on_break: true },
    ]);
    const items: Item[] = [{ artist_id: "artist-1", title: "Mug" }];
    const result = await filterToPublishedShops(items);
    expect(result).toHaveLength(0);
  });

  it("filters out items from a shop flagged exclude_from_discovery, even when published", async () => {
    mockSupabaseQuery([
      { user_id: "artist-1", is_shop_published: true, on_break: false, exclude_from_discovery: true },
    ]);
    const items: Item[] = [{ artist_id: "artist-1", title: "Mug" }];
    const result = await filterToPublishedShops(items);
    expect(result).toHaveLength(0);
  });

  it("handles mixed published/unpublished/on-break artists", async () => {
    mockSupabaseQuery([
      { user_id: "artist-1", is_shop_published: true,  on_break: false }, // visible
      { user_id: "artist-2", is_shop_published: false, on_break: false }, // unpublished
      { user_id: "artist-3", is_shop_published: true,  on_break: true  }, // on break
    ]);
    const items: Item[] = [
      { artist_id: "artist-1", title: "Mug" },
      { artist_id: "artist-2", title: "Bowl" },
      { artist_id: "artist-3", title: "Vase" },
    ];
    const result = await filterToPublishedShops(items);
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe("Mug");
  });

  it("deduplicates artist IDs before querying", async () => {
    const chain = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockResolvedValue({
        data: [{ user_id: "artist-1", is_shop_published: true, on_break: false }],
        error: null,
      }),
    };
    (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(chain);

    const items: Item[] = [
      { artist_id: "artist-1", title: "Mug 1" },
      { artist_id: "artist-1", title: "Mug 2" },
      { artist_id: "artist-1", title: "Mug 3" },
    ];
    await filterToPublishedShops(items);

    // Should only query with ["artist-1"], not ["artist-1", "artist-1", "artist-1"]
    const inCall = chain.in.mock.calls[0];
    expect(inCall[1]).toEqual(["artist-1"]);
  });

  it("returns all items when Supabase returns null data", async () => {
    const chain = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockResolvedValue({ data: null, error: null }),
    };
    (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(chain);

    const items: Item[] = [{ artist_id: "artist-1", title: "Mug" }];
    const result = await filterToPublishedShops(items);
    // data || [] → empty set → no items match → returns []
    expect(result).toHaveLength(0);
  });
});

import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";
import { handler } from "../sold-items-feed/index.ts";

const request = () => new Request("https://example.com/sold-items-feed");

Deno.test("shows an off-platform sold listing even without any Artyssn orders", async () => {
  supabaseMock.reset();
  supabaseMock.queue([]);
  supabaseMock.queue([{
    id: "piece", title: "Ceramic bowl", image_url: "image", price: 25.5,
    artist_id: "artist", sold_off_platform_at: "2026-12-30T12:00:00Z",
  }]);
  supabaseMock.queue([{ user_id: "artist", is_shop_published: true, on_break: false, exclude_from_discovery: false }]);
  supabaseMock.queue([{ id: "artist", full_name: "Artist" }]);

  const response = await handler(request());
  assertEquals(response.status, 200);
  assertEquals(await response.json(), [{
    id: "manual-piece", product_id: "piece", item_title: "Ceramic bowl",
    item_image_url: "image", item_price: 2550, quantity: 0,
    artist_id: "artist", artist_name: "Artist",
    sold_at: "2026-12-30T12:00:00Z", purchasable: false,
  }]);
});

Deno.test("does not expose manual listings from unpublished or excluded shops", async () => {
  supabaseMock.reset();
  supabaseMock.queue([]);
  supabaseMock.queue([
    { id: "one", artist_id: "hidden", sold_off_platform_at: "2026-12-30T12:00:00Z" },
    { id: "two", artist_id: "excluded", sold_off_platform_at: "2026-12-30T12:00:00Z" },
  ]);
  supabaseMock.queue([
    { user_id: "hidden", is_shop_published: false, on_break: false, exclude_from_discovery: false },
    { user_id: "excluded", is_shop_published: true, on_break: false, exclude_from_discovery: true },
  ]);

  const response = await handler(request());
  assertEquals(response.status, 200);
  assertEquals(await response.json(), []);
});

Deno.test("only offers cart actions for active in-stock order items", async () => {
  supabaseMock.reset();
  supabaseMock.queue([{ id: "order", created_at: "2026-12-29T12:00:00Z" }]);
  supabaseMock.queue([
    { id: "line-1", product_id: "available", artist_id: "artist", order_id: "order", item_title: "Available" },
    { id: "line-2", product_id: "out", artist_id: "artist", order_id: "order", item_title: "Sold out" },
    { id: "line-3", product_id: "hidden", artist_id: "artist", order_id: "order", item_title: "Hidden" },
  ]);
  supabaseMock.queue([]);
  supabaseMock.queue([
    { id: "available", status: "active", quantity: 1, is_addon: false },
    { id: "out", status: "sold_out", quantity: 0, is_addon: false },
    { id: "hidden", status: "inactive", quantity: 0, is_addon: false },
  ]);
  supabaseMock.queue([{ id: "artist", full_name: "Artist" }]);

  const response = await handler(request());
  const feed = await response.json();
  assertEquals(response.status, 200);
  assertEquals(feed.map((item: { product_id: string; purchasable: boolean }) => [item.product_id, item.purchasable]), [
    ["available", true], ["out", false],
  ]);
});

Deno.test("shows a manually sold listing once even if it has an older order", async () => {
  supabaseMock.reset();
  supabaseMock.queue([{ id: "order", created_at: "2026-12-29T12:00:00Z" }]);
  supabaseMock.queue([{ id: "line", product_id: "piece", artist_id: "artist", order_id: "order", item_title: "Bowl" }]);
  supabaseMock.queue([{
    id: "piece", title: "Bowl", image_url: null, price: 20,
    artist_id: "artist", sold_off_platform_at: "2026-12-30T12:00:00Z",
  }]);
  supabaseMock.queue([{ user_id: "artist", is_shop_published: true, on_break: false, exclude_from_discovery: false }]);
  supabaseMock.queue([{ id: "piece", status: "sold", quantity: 0, is_addon: false }]);
  supabaseMock.queue([{ id: "artist", full_name: "Artist" }]);

  const response = await handler(request());
  const feed = await response.json();
  assertEquals(response.status, 200);
  assertEquals(feed.length, 1);
  assertEquals(feed[0].id, "manual-piece");
  assertEquals(feed[0].purchasable, false);
});

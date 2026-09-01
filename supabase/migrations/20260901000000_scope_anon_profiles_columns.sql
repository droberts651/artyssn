-- The earlier fix (20260827000000_grant_anon_select_profiles.sql) granted
-- anon SELECT on the whole profiles table to fix logged-out visitors
-- hitting "permission denied" on public artist bio pages. That was correct
-- for access, but too broad: profiles also carries sensitive/internal
-- columns — username (holds the user's auth EMAIL, set by handle_new_user),
-- terms_agreed_at / terms_version / terms_reagreement_notified_at, and the
-- forum moderation fields (forum_banned, forum_ban_reason, forum_banned_by,
-- forum_banned_at) — none of which any anonymous-facing page needs or
-- should be able to read.
--
-- Column list below is the exact union of every profiles column referenced
-- (in a select() OR a filter clause — Postgres requires column-level SELECT
-- for both) by every page reachable while logged out: ArtistBioPage,
-- ArtistsPage, ArtistShopPage, ArtistReviewsPage, ProductDetailsPage,
-- StoryPage, SearchResultsPage/SearchModal, BrowsePage, NewArrivalsPage,
-- RecentItems, FeaturedArtists, CategoryPage, and the AuthPage hero panel.
revoke select on public.profiles from anon;

grant select (
  id,
  role,               -- filtered on (.eq("role","artist")) even where not returned
  full_name,
  avatar_url,
  bio,
  bio_blocks,
  is_bio_published,
  location,
  accepts_custom_orders
) on public.profiles to anon;

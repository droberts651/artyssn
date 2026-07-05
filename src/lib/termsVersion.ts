// Increment this when the artist agreement changes materially.
// Current changes requiring re-agreement:
//   v1 — original agreement
//   v2 — added Content Use clause covering hero images and self-serve opt-out
//
// When incrementing:
//   1. Update CURRENT_TERMS_VERSION below
//   2. Add a comment describing what changed and why re-agreement is needed
//   3. Update the re-agreement banner copy in ArtistDashboard.tsx to summarise the change
//   4. Consider sending an email to all artists notifying them of the update

export const CURRENT_TERMS_VERSION = 2;

export const TERMS_CHANGE_SUMMARY: Record<number, string> = {
  2: "We've updated our Artist Agreement to clarify how your images may be used on the Artyssn platform, including on the homepage and login page. We've also added a self-serve toggle so you can control this at any time from your dashboard.",
};

// Days after an artist is first shown the re-agreement banner before admin can
// fairly consider it "enough time has passed" to manually suspend the shop.
// This is informational only — nothing is auto-enforced at this threshold.
// See AdminArtistsTab.tsx for where this drives the admin-facing signal.
export const TERMS_REAGREEMENT_GRACE_DAYS = 14;

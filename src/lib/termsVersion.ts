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

export type TermsChange = {
  section: string;         // which section of the agreement changed
  type: "added" | "modified" | "removed";
  description: string;     // plain English — what changed and why, written for artists
};

export const TERMS_CHANGES: Record<number, TermsChange[]> = {
  2: [
    {
      section: "Content Use (new section)",
      type: "added",
      description: "We added a Content Use section explaining that your listing images, bio photos, and story images may appear on Artyssn discovery surfaces including the homepage and login page. These appearances always link back to your shop. You have a self-serve toggle in your dashboard to opt out of this at any time — no email required.",
    },
  ],
  // Future versions go here:
  // 3: [
  //   { section: "Fees", type: "modified", description: "..." },
  // ],
};

// Days after an artist is first shown the re-agreement banner before admin can
// fairly consider it "enough time has passed" to manually suspend the shop.
// This is informational only — nothing is auto-enforced at this threshold.
// See AdminArtistsTab.tsx for where this drives the admin-facing signal.
export const TERMS_REAGREEMENT_GRACE_DAYS = 14;

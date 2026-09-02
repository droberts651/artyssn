// Increment this when the artist agreement changes materially.
// Current changes requiring re-agreement:
//   v1 — original agreement
//   v2 — added Content Use clause covering hero images and self-serve opt-out
//   v3 — added Chargebacks section explaining Stripe dispute liability and
//        Artyssn's right to deduct a lost-dispute amount from payouts when the
//        loss is due to the artist's conduct
//
// When incrementing:
//   1. Update CURRENT_TERMS_VERSION below
//   2. Add a migration bumping public.current_terms_version()'s hardcoded
//      return value to match — record_terms_agreement() reads from that
//      function server-side, deliberately not from a client-supplied
//      version number (see 20260901000005), so this constant and the DB
//      function have to be bumped together or artists silently keep
//      re-agreeing to the old version.
//   3. Add a comment describing what changed and why re-agreement is needed
//   4. Update the re-agreement banner copy in ArtistDashboard.tsx to summarise the change
//   5. Consider sending an email to all artists notifying them of the update

export const CURRENT_TERMS_VERSION = 3;

export const TERMS_CHANGE_SUMMARY: Record<number, string> = {
  2: "We've updated our Artist Agreement to clarify how your images may be used on the Artyssn platform, including on the homepage and login page. We've also added a self-serve toggle so you can control this at any time from your dashboard.",
  3: "We've added a Chargebacks section explaining how Stripe disputes work, what happens if a customer disputes a charge with their bank, and the limited circumstances under which a lost dispute resulting from your conduct may be deducted from your payout.",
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
  3: [
    {
      section: "Chargebacks (new section)",
      type: "added",
      description: "We added a Chargebacks section explaining that a chargeback (a dispute filed with a customer's bank, separate from Artyssn's own returns process) makes Artyssn directly liable to Stripe and the card networks. If a chargeback is lost and it's determined the loss resulted from your conduct — for example the item was never shipped, or was materially not as described — Artyssn may deduct the disputed amount from your current or future payouts, and will notify you before any deduction is applied. Any such hold or adjustment is reviewed individually by our admin team, not automatic.",
    },
  ],
  // Future versions go here:
  // 4: [
  //   { section: "Fees", type: "modified", description: "..." },
  // ],
};

// Days after an artist is first shown the re-agreement banner before admin can
// fairly consider it "enough time has passed" to manually suspend the shop.
// This is informational only — nothing is auto-enforced at this threshold.
// See AdminArtistsTab.tsx for where this drives the admin-facing signal.
export const TERMS_REAGREEMENT_GRACE_DAYS = 14;

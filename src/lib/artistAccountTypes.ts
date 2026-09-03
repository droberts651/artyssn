// Shapes for artist_accounts' two JSONB columns. Both are stored loosely
// (Json in the generated Supabase types) but the app always reads/writes
// them as these specific flat string-keyed shapes — mirrors the fields the
// shipping edge functions (get-shipping-rates, calculate-shipping) expect
// from ship_from_address.
export type ShipFromAddress = {
  name?: string;
  street1?: string;
  city?: string;
  state?: string;
  zip?: string;
  phone?: string;
  email?: string;
};

export type SocialLinks = {
  instagram?: string;
  pinterest?: string;
  facebook?: string;
  tiktok?: string;
  youtube?: string;
};

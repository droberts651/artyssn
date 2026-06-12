export const STARTER_CATEGORIES = [
  "Ceramics & Pottery", "Functional Ware", "Ceramic Sculpture", "Ceramic Tiles", "Vessels", "Tableware",
  "Woodworking", "Wood Furniture", "Wood Carving", "Wood Utensils", "Turnery", "Cabinetry",
  "Textiles & Fiber Arts", "Weaving", "Knitting", "Crochet", "Quilting", "Felting", "Embroidery",
  "Leatherworking", "Leather Bags", "Belts", "Wallets", "Saddlery", "Leather Cases",
  "Jewelry & Metalsmithing", "Rings", "Necklaces", "Silverwork", "Brasswork", "Hand-Forged Adornment",
  "Blacksmithing & Ironwork", "Hand-Forged Tools", "Decorative Ironwork", "Knives", "Gates",
  "Glasswork", "Blown Glass", "Stained Glass", "Fused Glass", "Glass Beads",
  "Paper Goods & Book Arts", "Handmade Paper", "Journals", "Prints", "Cards",
  "Painting & Illustration", "Original Paintings", "Drawings", "Hand-Rendered Art",
  "Printmaking", "Screen Printing", "Linocut", "Etching", "Letterpress",
  "Sculpture & Carving", "Stone Sculpture", "Mixed Media Sculpture",
  "Soap, Candle & Fragrance Making", "Soaps", "Candles", "Incense", "Perfumes",
  "Fashion & Apparel", "Handmade Clothing", "Handmade Hats", "Scarves", "Bespoke Garments",
  "Home Décor", "Wall Hangings", "Baskets", "Pillows", "Decorative Objects",
  "Musical Instrument Making",
  "Toy & Doll Making", "Wooden Toys", "Plush Toys", "Collectible Dolls",
  "Natural Crafts", "Basketry", "Florals & Wreaths", "Bark Work",
  "Stationery & Calligraphy", "Hand Lettering", "Invitations", "Custom Paper Sets",
  "Mixed Media & Contemporary Craft", "Assemblage", "Experimental Design",
];

export const STORY_TYPE_LABELS: Record<string, string> = {
  source:     "Source story",
  material:   "Material source",
  care:       "Care instructions",
  display:    "Display suggestions",
  process:    "⚙️ Process notes",
  collection: "Collection notes",
  other:      "Other",
};

export const STORY_TYPE_COLORS: Record<string, string> = {
  source:     "bg-teal-50 text-teal-800",
  material:   "bg-amber-50 text-amber-800",
  care:       "bg-blue-50 text-blue-800",
  display:    "bg-green-50 text-green-800",
  process:    "bg-purple-50 text-purple-800",
  collection: "bg-pink-50 text-pink-800",
  other:      "bg-gray-50 text-gray-700",
};

export type ArtistStory = {
  id: string;
  title: string;
  summary: string | null;
  story_type: string;
  is_published: boolean;
};

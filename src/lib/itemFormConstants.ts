export const STARTER_CATEGORIES = [
  "Ceramics", "Ceramics & Pottery", "Functional Ware", "Ceramic Sculpture", "Ceramic Tiles", "Vessels", "Tableware",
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
  "Toy & Doll Making", "Wooden Toys", "Plush Toys", "Collectible Dolls",
  "Natural Crafts", "Basketry", "Florals & Wreaths", "Bark Work",
  "Stationery & Calligraphy", "Hand Lettering", "Invitations", "Custom Paper Sets",
  "Mixed Media & Contemporary Craft", "Assemblage", "Experimental Design", "Musical Instrument Making",
];


export type ArtistStory = {
  id: string;
  title: string;
  summary: string | null;
  story_type: string | null;
  is_published: boolean | null;
};

export type AddonItemSummary = {
  id: string;
  title: string;
  price: number;
  image_url: string | null;
  quantity: number;
};

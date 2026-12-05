// Site configuration — edit these values to suit the business.
window.SITE_CONFIG = {
  businessName: "Nina's Mishti Corner",
  ownerName: "Nina Choraria",

  // WhatsApp number orders are sent to (country code + number, digits only).
  whatsappNumber: "919841045010",
  whatsappDisplay: "98410-45010",

  // Google Pay number shown at checkout.
  gpayNumber: "98190 45012",

  instagramHandle: "ninas_mishti_corner",
  instagramUrl: "https://www.instagram.com/ninas_mishti_corner",

  // Minimum number of pieces/shots per order (from the price list).
  minPieces: 6,

  // How many days in advance an order must be placed (0 = same day allowed).
  leadDays: 1,

  // Show "Only N left" when stock falls to this number or below.
  lowStockThreshold: 6,

  // ---- Optional backend (Supabase) -------------------------------------
  // Leave these blank to run without a backend: the menu shows the default
  // availability from menu-data.js and orders are sent over WhatsApp only.
  // Fill them in (see README.md) to get live stock, saved orders and the
  // admin page.
  supabaseUrl: "",
  supabaseAnonKey: "",
};

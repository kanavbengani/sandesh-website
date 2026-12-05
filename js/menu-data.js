// The menu. Names, descriptions and prices come from the price list PDF.
//
// unit:      what the price is for. "piece" and "shot" count toward the
//            minimum order quantity.
// available: default availability when no backend is connected. With the
//            backend connected, availability/stock/price come from the
//            admin page instead.
// tint:      colour used for the illustrated tile when there's no photo.

window.MENU_CATEGORIES = [
  { id: "sandesh", name: "Sandesh", blurb: "Priced per piece" },
  { id: "cheesecakes", name: "Cottage Cheesecakes", blurb: "250 g each" },
  { id: "seasonal", name: "Seasonal", blurb: "Available while the season lasts" },
  { id: "specials", name: "Platters, Cakes & More", blurb: "" },
];

window.MENU_ITEMS = [
  // ---- Sandesh (per piece) ----
  { id: "orange", category: "sandesh", name: "Orange Sandesh", price: 40, unit: "piece",
    desc: "Soft sandesh with a bright, fresh orange flavour.",
    image: "images/mango-orange.jpg", tint: "#f2a541", available: true },
  { id: "choco-nutella", category: "sandesh", name: "Choco Nutella Sandesh", price: 45, unit: "piece",
    desc: "Creamy sandesh swirled with chocolate and Nutella.",
    tint: "#6b3e26", available: true },
  { id: "choco-vanilla", category: "sandesh", name: "Choco Vanilla Sandesh", price: 40, unit: "piece",
    desc: "Chocolate and vanilla sandesh.",
    tint: "#8a5a3c", available: true },
  { id: "kesar", category: "sandesh", name: "Kesar Sandesh", price: 45, unit: "piece",
    desc: "Saffron-scented sandesh topped with pista.",
    image: "images/kesar.jpg", tint: "#e8b923", available: true },
  { id: "pineapple-slice", category: "sandesh", name: "Pineapple Slice Sandesh", price: 40, unit: "piece",
    desc: "Pineapple slice topped with sandesh and garnished with almond and pista.",
    image: "images/pineapple-slice.jpg", tint: "#f5d04c", available: true },
  { id: "paan", category: "sandesh", name: "Paan Sandesh", price: 45, unit: "piece",
    desc: "Sandesh flavoured with paan, rose petals and pista.",
    image: "images/paan.jpg", tint: "#6a9a4b", available: true },
  { id: "mocha", category: "sandesh", name: "Mocha Sandesh", price: 40, unit: "piece",
    desc: "Coffee and chocolate sandesh.",
    tint: "#7b5236", available: true },
  { id: "pinwheel", category: "sandesh", name: "Pinwheel Sandesh", price: 45, unit: "piece", chefSpecial: true,
    desc: "Layers of vanilla sandesh and crushed bourbon biscuit.",
    image: "images/pinwheel.jpg", tint: "#4a2c22", available: true },
  { id: "rose-almond", category: "sandesh", name: "Rose Almond Sandesh", price: 50, unit: "piece", chefSpecial: true,
    desc: "Rose flavoured sandesh blended with almond paste, topped with crushed almonds.",
    image: "images/rose-almond.jpg", tint: "#e58fa8", available: true },
  { id: "kesar-almond", category: "sandesh", name: "Kesar Almond Sandesh", price: 55, unit: "piece",
    desc: "Kesar flavoured sandesh blended with almond paste, topped with crushed almonds.",
    tint: "#e0a43a", available: true },
  { id: "nolen-gud", category: "sandesh", name: "Kolkata's Nolen Gud Sandesh", price: 50, unit: "piece", chefSpecial: true,
    desc: "Classic Kolkata sandesh made with nolen gur (date palm jaggery).",
    image: "images/gur-mango.jpg", tint: "#a0663a", available: true },
  { id: "tricolour", category: "sandesh", name: "Tricolour Sandesh", price: 50, unit: "piece",
    desc: "Layers of pista, orange and kewra flavoured sandesh.",
    image: "images/tricolour.jpg", tint: "#7fb069", available: true },
  { id: "apple-sweet-lime", category: "sandesh", name: "Apple Sweet Lime Sandesh", price: 50, unit: "piece",
    desc: "Creamy sandesh topped with grated apple cooked in sweet lime juice with a hint of cinnamon, on a base of desiccated coconut.",
    image: "images/apple-sweet-lime.jpg", tint: "#e9c46a", available: true },
  { id: "almond-praline-fruit", category: "sandesh", name: "Almond Praline Fruit Sandesh", price: 50, unit: "piece", chefSpecial: true,
    desc: "Crushed almond praline base topped with creamy sandesh and seasonal fresh fruits.",
    image: "images/almond-praline-fruit.jpg", tint: "#d9534f", available: true },
  { id: "thandai", category: "sandesh", name: "Thandai Sandesh", price: 50, unit: "piece",
    desc: "Sandesh flavoured with thandai spices and nuts.",
    tint: "#c9a227", available: true },

  // ---- Cheesecakes (250 g) ----
  { id: "blueberry-cheesecake", category: "cheesecakes", name: "Blueberry Cottage Cheesecake", price: 325, unit: "250 g", chefSpecial: true,
    desc: "Cottage cheesecake with a blueberry topping.",
    tint: "#5b5ea6", available: true },
  { id: "lemon-cheesecake", category: "cheesecakes", name: "Lemon Cottage Cheesecake", price: 325, unit: "250 g",
    desc: "Light, tangy lemon cottage cheesecake.",
    tint: "#e9d758", available: true },
  { id: "salted-caramel-cheesecake", category: "cheesecakes", name: "Salted Caramel Cheesecake", price: 325, unit: "250 g",
    desc: "Cottage cheesecake with salted caramel.",
    tint: "#b5651d", available: true },
  { id: "mango-cheesecake", category: "cheesecakes", name: "Mango Cheesecake", price: 325, unit: "250 g",
    desc: "Cottage cheesecake with mango.",
    tint: "#f4a259", available: true },
  { id: "strawberry-cheesecake", category: "cheesecakes", name: "Strawberry Cheesecake", price: 325, unit: "250 g",
    desc: "Cottage cheesecake with strawberry.",
    tint: "#e05a6d", available: true },

  // ---- Seasonal ----
  { id: "mango", category: "seasonal", name: "Mango Sandesh", price: 60, unit: "piece",
    desc: "Made with fresh mangoes in season.",
    tint: "#f4a259", available: false },
  { id: "litchi", category: "seasonal", name: "Litchi Sandesh", price: 60, unit: "piece",
    desc: "Made with fresh litchis in season.",
    tint: "#f1c0c8", available: false },
  { id: "strawberry-shot", category: "seasonal", name: "Strawberry Sandesh Shot", price: 65, unit: "shot",
    desc: "Sandesh blended with homemade strawberry crush.",
    image: "images/strawberry-shot.jpg", tint: "#e05a6d", available: true },

  // ---- Other items ----
  { id: "platter", category: "specials", name: "Sandesh Platter", price: 600, unit: "platter of 10",
    desc: "10 pieces of sandesh. Pick any 5 varieties (2 of each).",
    image: "images/platter.jpg", tint: "#c08552", available: true, choose: 5 },
  { id: "baked-pineapple", category: "specials", name: "Baked Pineapple Sandesh", price: 325, unit: "250 g", chefSpecial: true,
    desc: "Sandesh blended with cream and pieces of pineapple, topped with a thin layer of rabdi and nuts, baked to perfection.",
    image: "images/baked-pineapple.jpg", tint: "#e9c46a", available: true },
  { id: "kalakand-rabri", category: "specials", name: "Kalakand Rabri", price: 300, unit: "250 g",
    desc: "Kalakand with rich, slow-cooked rabri.",
    tint: "#e6d3a3", available: true },
  { id: "mini-cakes", category: "specials", name: "Mini Sandesh Cake", price: 200, unit: "150 g",
    desc: "A small sandesh cake, decorated with nuts, rose petals and fruit.",
    image: "images/mini-cakes.jpg", tint: "#d4a5a5", available: true },
  { id: "shots", category: "specials", name: "Sandesh Shot", price: 65, unit: "shot",
    desc: "Sandesh shots, different varieties available. Mention your flavour in the order notes.",
    tint: "#cf8e9a", available: true },
];

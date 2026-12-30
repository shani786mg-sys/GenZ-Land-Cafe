/**
 * The approved menu, used only to fill the database. The site itself reads the
 * database. Source of truth: the approved Midnight Crave menu PDF. Names, prices
 * (whole rupees), sizes and piece counts are transcribed exactly. The menu lists
 * no add-ons and no deals, so none are defined.
 */
export interface MenuProduct {
  slug: string;
  name: string;
  category: string;
  type: "FIXED" | "SIZE" | "QUANTITY";
  serving?: string;
  description?: string;
  featured?: boolean;
  /** Whole rupees. Absent when the variants carry the price. */
  price?: number;
  variantLabel?: string;
  variants: { code: string; name: string; detail: string; price: number }[];
}

type Item = Pick<MenuProduct, "slug" | "name" | "serving" | "description" | "featured">;

const fixed = (category: string, items: (Item & { price: number })[]): MenuProduct[] =>
  items.map((item) => ({ ...item, category, type: "FIXED", variants: [] }));

const pizzas = (
  category: string,
  items: (Item & { prices: [small: number, medium: number, large: number] })[],
): MenuProduct[] =>
  items.map(({ prices: [small, medium, large], ...item }) => ({
    ...item,
    category,
    type: "SIZE",
    variantLabel: "Size",
    variants: [
      { code: "small", name: "Small", detail: '7"', price: small },
      { code: "medium", name: "Medium", detail: '10"', price: medium },
      { code: "large", name: "Large", detail: '13"', price: large },
    ],
  }));

// Items with their own photo lead; the rest follow the printed order.
const starters = fixed("starters", [
  {
    slug: "cheese-loaded-fries",
    name: "Cheese Loaded Fries",
    price: 399,
    featured: true,
  },
  {
    slug: "saucy-wings",
    name: "Saucy Wings",
    serving: "6 pcs",
    price: 499,
  },
  { slug: "plain-fries", name: "Plain Fries", price: 199 },
  { slug: "chicky-sticks", name: "Chicky Sticks", serving: "5 pcs", price: 449 },
  { slug: "crispy-wings", name: "Crispy Wings", serving: "6 pcs", price: 449 },
  { slug: "chicken-nuggets", name: "Chicken Nuggets", serving: "6 pcs", price: 349 },
  { slug: "arabic-nuggets", name: "Arabic Nuggets", serving: "6 pcs", price: 399 },
  { slug: "classic-bihari-roll", name: "Classic Bihari Roll", price: 299 },
  { slug: "special-bihari-roll", name: "Special Bihari Roll", price: 349 },
  { slug: "bihari-roll-platter", name: "Bihari Roll Platter", price: 599 },
]);

const burgers = fixed("burgers", [
  { slug: "zinger-burger", name: "Zinger Burger", price: 349 },
  { slug: "blaze-burger", name: "Blaze Burger", price: 449 },
  { slug: "fillet-burger", name: "Fillet Burger", price: 499 },
  {
    slug: "gz-signature-burger",
    name: "GZ Signature Burger",
    price: 599,
  },
]);

const wrapProducts = fixed("wraps", [
  { slug: "crispy-wrap", name: "Crispy Wrap", price: 349 },
  { slug: "nugget-wrap", name: "Nugget Wrap", price: 399 },
]);

const sandoProducts = fixed("sandos", [
  { slug: "chipotle-sando", name: "Chipotle Sando", price: 449 },
  { slug: "mushroom-jalapeno", name: "Mushroom Jalapeño", price: 499 },
  { slug: "smoked-chicken", name: "Smoked Chicken", price: 549 },
]);

const pastas = fixed("pastas", [
  {
    slug: "cheese-pasta",
    name: "Cheese Pasta",
    price: 499,
    featured: true,
  },
  {
    slug: "crunchy-chicken-pasta",
    name: "Crunchy Chicken Pasta",
    price: 599,
  },
]);

const broastVariants = [
  { id: "quarter", name: "Quarter", detail: "2 pcs", price: 649 },
  { id: "half", name: "Half", detail: "4 pcs", price: 1199 },
  { id: "full", name: "Full", detail: "8 pcs", price: 2199 },
];

const broastProducts: MenuProduct[] = [
  {
    slug: "broast",
    name: "Broast",
    category: "broast",
    description: "Served with fries, sauce and bun.",
    featured: true,
    type: "QUANTITY",
    variantLabel: "Portion",
    variants: broastVariants.map(({ id, ...v }) => ({ code: id, ...v })),
  },
];

const classicPizzas = pizzas("classic-pizzas", [
  { slug: "creamy-tikka", name: "Creamy Tikka", prices: [499, 899, 1399] },
  { slug: "chicken-fajita", name: "Chicken Fajita", prices: [499, 899, 1399] },
  { slug: "bbq-chicken", name: "BBQ Chicken", prices: [499, 899, 1399] },
  { slug: "chicken-mexicana", name: "Chicken Mexicana", prices: [499, 899, 1399] },
  { slug: "garden-pizza", name: "Garden Pizza", prices: [449, 849, 1299] },
  { slug: "cheese-pizza", name: "Cheese Pizza", prices: [449, 849, 1299] },
]);

const premiumPizzas = pizzas("premium-pizzas", [
  { slug: "chicken-supreme", name: "Chicken Supreme", prices: [599, 1099, 1699] },
  { slug: "ranch-style", name: "Ranch Style", prices: [599, 1099, 1699] },
  { slug: "lasagna-pizza", name: "Lasagna Pizza", prices: [649, 1199, 1799] },
  { slug: "malai-boti", name: "Malai Boti", prices: [599, 1099, 1699] },
  { slug: "peri-peri", name: "Peri Peri", prices: [599, 1099, 1699] },
  { slug: "crown-crust", name: "Crown Crust", prices: [699, 1299, 1899] },
  { slug: "kebab-stuffer", name: "Kebab Stuffer", prices: [699, 1299, 1899] },
  { slug: "bihari-pizza", name: "Bihari Pizza", prices: [599, 1099, 1699] },
  {
    slug: "chicken-cheese-stuffer",
    name: "Chicken Cheese Stuffer",
    prices: [699, 1299, 1899],
  },
]);

const chillers = fixed("chillers", [
  {
    slug: "ocean-chiller",
    name: "Ocean",
    price: 249,
  },
  { slug: "peach-chiller", name: "Peach", price: 249 },
  { slug: "strawberry-chiller", name: "Strawberry", price: 249 },
]);

const iceShakes = fixed("ice-shakes", [
  { slug: "vanilla-shake", name: "Vanilla", price: 349 },
  {
    slug: "strawberry-shake",
    name: "Strawberry",
    price: 399,
  },
  { slug: "black-and-white-shake", name: "Black & White", price: 449 },
  {
    slug: "cookies-and-cream-shake",
    name: "Cookies & Cream",
    price: 449,
    featured: true,
  },
  { slug: "chocolate-strawberry-shake", name: "Chocolate Strawberry", price: 449 },
]);

export const menuProducts: MenuProduct[] = [
  ...starters,
  ...burgers,
  ...wrapProducts,
  ...sandoProducts,
  ...pastas,
  ...broastProducts,
  ...classicPizzas,
  ...premiumPizzas,
  ...chillers,
  ...iceShakes,
];

export const menuCategories = [
  {
    slug: "starters",
    name: "Starters",
    itemLabel: "Starter",
    imageAlt: "Cheese-loaded fries and saucy chicken wings in a black tray",
  },
  {
    slug: "burgers",
    name: "Burgers",
    itemLabel: "Burger",
    imageAlt: "Crispy chicken burger with lettuce and sauce in a sesame bun",
  },
  {
    slug: "wraps",
    name: "Wraps",
    itemLabel: "Wrap",
    imageAlt: "Two toasted wraps filled with crispy chicken and lettuce",
  },
  {
    slug: "sandos",
    name: "Sandos",
    itemLabel: "Sando",
    imageAlt: "Toasted chicken sando cut into triangles",
  },
  {
    slug: "pastas",
    name: "Pastas",
    itemLabel: "Pasta",
    imageAlt: "Baked cheese penne in a black bowl",
  },
  {
    slug: "broast",
    name: "Broast",
    itemLabel: "Broast",
    imageAlt: "Two pieces of golden, crisp chicken broast",
  },
  {
    slug: "classic-pizzas",
    name: "Classic Pizzas",
    itemLabel: "Classic pizza",
    imageAlt: "Chicken pizza with green peppers and red onion",
  },
  {
    slug: "premium-pizzas",
    name: "Premium Pizzas",
    itemLabel: "Premium pizza",
    imageAlt: "Cheese-stuffed crust pizza with a slice being pulled away",
  },
  {
    slug: "chillers",
    name: "Chillers",
    itemLabel: "Chiller",
    imageAlt: "Iced blue chiller with lime and mint",
  },
  {
    slug: "ice-shakes",
    name: "Ice Shakes",
    itemLabel: "Ice shake",
    imageAlt: "Cookies and cream shake topped with whipped cream and a cookie",
  },
];

/**
 * Approved photos of the exact item, by product slug. Files live in
 * public/menu/products/<slug>.webp. Everything else shows the placeholder.
 */
export const productPhotos: Record<string, string> = {
  "cheese-loaded-fries": "Fries covered in melted cheese sauce, in a black tray",
  "saucy-wings": "Six chicken wings in glossy red sauce, in a black tray",
  "cheese-pasta": "Baked cheese penne in a black bowl",
  "broast": "Two pieces of golden, crisp chicken broast",
  "ocean-chiller": "Iced blue chiller with lime and mint",
  "strawberry-shake": "Strawberry shake with whipped cream and fresh strawberries",
  "cookies-and-cream-shake": "Cookies and cream shake topped with whipped cream and a cookie",
};

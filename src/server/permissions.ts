/** The single definition of who may do what. The seed copies it to the database. */
export const permissions = {
  "orders.read": "See orders",
  "orders.amounts": "See order totals and payments",
  "customers.read": "See customer names, numbers and addresses",
  "orders.accept": "Accept or reject new orders",
  "orders.prepare": "Mark orders as preparing or ready",
  "orders.dispatch": "Send orders out for delivery",
  "orders.complete": "Mark orders as completed",
  "orders.cancel": "Cancel accepted orders",
  "payments.update": "Record payments and refunds",
  "menu.availability": "Mark items sold out or available",
  "menu.manage": "Edit names, prices, photos, categories, deals and promo codes",
  "ordering.manage": "Turn online ordering on or off",
  "settings.manage": "Edit hours, delivery areas and policies",
  "reports.read": "See sales and reports",
  "staff.manage": "Manage staff accounts",
} as const;

export type PermissionKey = keyof typeof permissions;

const all = Object.keys(permissions) as PermissionKey[];

export const roles = {
  SUPER_ADMIN: { name: "Super Admin", permissions: all },
  RESTAURANT_MANAGER: {
    name: "Restaurant Manager",
    permissions: all.filter((p) => p !== "staff.manage"),
  },
  ORDER_MANAGER: {
    name: "Order Manager",
    permissions: [
      "orders.read",
      "orders.amounts",
      "customers.read",
      "orders.accept",
      "orders.prepare",
      "orders.dispatch",
      "orders.complete",
      "orders.cancel",
      "payments.update",
      "menu.availability",
    ],
  },
  KITCHEN_STAFF: {
    name: "Kitchen Staff",
    permissions: ["orders.read", "orders.prepare", "menu.availability"],
  },
  DELIVERY_MANAGER: {
    name: "Delivery Manager",
    permissions: ["orders.read", "orders.amounts", "customers.read", "orders.dispatch", "orders.complete"],
  },
} satisfies Record<string, { name: string; permissions: PermissionKey[] }>;

export type RoleKey = keyof typeof roles;

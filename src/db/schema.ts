import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";

export interface InvoiceItem {
  sku: string;
  name: string;
  size: string;
  qty: number;
  uom: string;
  price: number;
  discountType?: "percent" | "offer_price";
  discPrc: number;
  offerPrice?: number;
  taxPrc: number;
  total: number;
}

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: text("role").$type<"admin" | "staff">().notNull().default("staff"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const settings = pgTable("settings", {
  id: serial("id").primaryKey(),
  storeName: text("store_name").notNull().default("Toko Kemeja Alisan"),
  address: text("address").notNull().default(""),
  contact: text("contact").notNull().default(""),
  email: text("email").notNull().default(""),
  logoUrl: text("logo_url").notNull().default(""),
  brandColor: text("brand_color").notNull().default("#2A2B2D"),
  paymentInfo: text("payment_info").notNull().default(""),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  sku: text("sku").notNull(),
  warehouseCode: text("warehouse_code").notNull().default(""),
  name: text("name").notNull(),
  sleeveType: text("sleeve_type").notNull().default("Lengan Panjang"),
  fitType: text("fit_type").notNull().default("Reguler"),
  uom: text("uom").notNull().default("Pcs"),
  price: integer("price").notNull().default(0),
  purchasePrice: integer("purchase_price").notNull().default(0),
  jumboPrice: integer("jumbo_price").notNull().default(0),
  jumboPurchasePrice: integer("jumbo_purchase_price").notNull().default(0),
  minStock: integer("min_stock").notNull().default(5),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const productStocks = pgTable("product_stocks", {
  id: serial("id").primaryKey(),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  sizeLabel: text("size_label").notNull(),
  qty: integer("qty").notNull().default(0),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const stockMutations = pgTable("stock_mutations", {
  id: serial("id").primaryKey(),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  sizeLabel: text("size_label").notNull(),
  type: text("type").$type<"in" | "out" | "opname">().notNull(),
  qtyChange: integer("qty_change").notNull(),
  qtyBefore: integer("qty_before").notNull(),
  qtyAfter: integer("qty_after").notNull(),
  note: text("note").notNull().default(""),
  createdBy: text("created_by").notNull().default("Admin"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  invoiceNo: text("invoice_no").notNull().unique(),
  date: text("date").notNull(),
  customerName: text("customer_name").notNull(),
  customerPhone: text("customer_phone").notNull().default(""),
  customerAddress: text("customer_address").notNull().default(""),
  itemsJson: jsonb("items_json").$type<InvoiceItem[]>().notNull(),
  subtotal: integer("subtotal").notNull().default(0),
  discountTotal: integer("discount_total").notNull().default(0),
  taxTotal: integer("tax_total").notNull().default(0),
  globalDiscount: integer("global_discount").notNull().default(0),
  shippingMethod: text("shipping_method").notNull().default(""),
  shippingCost: integer("shipping_cost").notNull().default(0),
  insuranceFee: integer("insurance_fee").notNull().default(0),
  customFeeLabel: text("custom_fee_label").notNull().default(""),
  customFeeAmount: integer("custom_fee_amount").notNull().default(0),
  grandTotal: integer("grand_total").notNull().default(0),
  dp: integer("dp").notNull().default(0),
  cashback: integer("cashback").notNull().default(0),
  sisa: integer("sisa").notNull().default(0),
  status: text("status")
    .$type<"Baru" | "DP" | "Lunas" | "Dikirim" | "Batal">()
    .notNull()
    .default("Baru"),
  createdBy: text("created_by").notNull().default("Admin"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const cashflowTransactions = pgTable("cashflow_transactions", {
  id: serial("id").primaryKey(),
  date: text("date").notNull(),
  type: text("type").$type<"income" | "expense">().notNull(),
  category: text("category").notNull(),
  description: text("description").notNull().default(""),
  amount: integer("amount").notNull().default(0),
  paymentMethod: text("payment_method").notNull().default("Transfer BCA"),
  createdBy: text("created_by").notNull().default("Admin"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export interface SupplierDebtItem {
  productId?: number;
  warehouseCode: string;
  productName: string;
  size: string;
  qty: number;
  purchasePrice: number;
  subtotal: number;
}

export interface SupplierAdditionalFee {
  label: string;
  amount: number;
}

export const supplierDebts = pgTable("supplier_debts", {
  id: serial("id").primaryKey(),
  date: text("date").notNull(),
  dueDate: text("due_date").notNull().default(""),
  supplierName: text("supplier_name").notNull(),
  itemsJson: jsonb("items_json").$type<SupplierDebtItem[]>().notNull(),
  additionalFeesJson: jsonb("additional_fees_json")
    .$type<SupplierAdditionalFee[]>()
    .notNull()
    .default([]),
  totalAmount: integer("total_amount").notNull().default(0),
  paidAmount: integer("paid_amount").notNull().default(0),
  remainingDebt: integer("remaining_debt").notNull().default(0),
  status: text("status")
    .$type<"Belum Lunas" | "Cicilan" | "Lunas">()
    .notNull()
    .default("Belum Lunas"),
  note: text("note").notNull().default(""),
  createdBy: text("created_by").notNull().default("Admin"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

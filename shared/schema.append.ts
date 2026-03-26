
// Inventory Transactions table for batch scanning and daily tracking
export const inventoryTransactions = pgTable("inventory_transactions", {
  id: uuid("id").primaryKey().defaultRandom(),
  pharmacyId: uuid("pharmacy_id").notNull().references(() => pharmacyDetails.id, { onDelete: "cascade" }),
  date: text("date").notNull(),
  transactionType: text("transaction_type").notNull().$type<"SCAN" | "MANUAL_RECEIPT" | "MANUAL_SALE">(),
  gtin: text("gtin").notNull(),
  medicineName: text("medicine_name").notNull(),
  batchNumber: text("batch_number").notNull(),
  expiryDate: text("expiry_date"),
  tabletsPerStrip: integer("tablets_per_strip").default(10),
  tabletsReceived: integer("tablets_received").default(0),
  tabletsSold: integer("tablets_sold").default(0),
  tabletsScanned: integer("tablets_scanned").default(0),
  reconciliationStatus: text("reconciliation_status").$type<"PENDING" | "RECONCILED" | "VARIANCE_FLAGGED">().default("PENDING"),
  status: text("status").$type<"pending" | "submitted" | "reconciled">().default("pending"),
  notes: text("notes"),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const inventoryVariances = pgTable("inventory_variances", {
  id: uuid("id").primaryKey().defaultRandom(),
  pharmacyId: uuid("pharmacy_id").notNull().references(() => pharmacyDetails.id, { onDelete: "cascade" }),
  date: text("date").notNull(),
  medicineId: text("medicine_id").notNull(),
  medicineName: text("medicine_name").notNull(),
  manualCount: integer("manual_count").notNull(),
  scannedCount: integer("scanned_count").notNull(),
  variance: integer("variance").notNull(),
  variancePercent: decimal("variance_percent", { precision: 5, scale: 2 }).notNull(),
  status: text("status").$type<"flagged" | "approved">().default("flagged"),
  reviewedAt: timestamp("reviewed_at"),
  reviewedBy: uuid("reviewed_by").references(() => profiles.id),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const pharmacyStockVisibility = pgTable("pharmacy_stock_visibility", {
  id: uuid("id").primaryKey().defaultRandom(),
  pharmacyId: uuid("pharmacy_id").notNull().references(() => pharmacyDetails.id, { onDelete: "cascade" }),
  gtin: text("gtin").notNull(),
  medicineName: text("medicine_name").notNull(),
  batchNumber: text("batch_number").notNull(),
  quantityAvailable: integer("quantity_available").notNull(),
  tabletsPerStrip: integer("tablets_per_strip").default(10),
  unitPrice: decimal("unit_price", { precision: 8, scale: 2 }).notNull(),
  isPromotional: boolean("is_promotional").default(false),
  promotionDiscount: integer("promotion_discount"),
  promotionEndDate: timestamp("promotion_end_date"),
  expiryDate: text("expiry_date"),
  confidenceLevel: text("confidence_level").$type<"REAL_TIME" | "CACHED" | "OUTDATED">().default("REAL_TIME"),
  updatedAt: timestamp("updated_at").defaultNow(),
  syncedFromPharmacy: uuid("synced_from_pharmacy").references(() => pharmacyDetails.id),
});

export const insertInventoryTransactionSchema = createInsertSchema(inventoryTransactions).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertInventoryVarianceSchema = createInsertSchema(inventoryVariances).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertPharmacyStockVisibilitySchema = createInsertSchema(pharmacyStockVisibility).omit({
  id: true,
  updatedAt: true,
});

export type InventoryTransaction = typeof inventoryTransactions.$inferSelect;
export type InsertInventoryTransaction = z.infer<typeof insertInventoryTransactionSchema>;

export type InventoryVariance = typeof inventoryVariances.$inferSelect;
export type InsertInventoryVariance = z.infer<typeof insertInventoryVarianceSchema>;

export type PharmacyStockVisibility = typeof pharmacyStockVisibility.$inferSelect;
export type InsertPharmacyStockVisibility = z.infer<typeof insertPharmacyStockVisibilitySchema>;

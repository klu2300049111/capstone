import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const category = v.union(
  v.literal("Groceries"),
  v.literal("Beverages"),
  v.literal("Dairy Products"),
  v.literal("Snacks"),
  v.literal("Personal Care"),
  v.literal("Household Products"),
);
const rackStatus = v.union(
  v.literal("Normal"),
  v.literal("Low Stock"),
  v.literal("Critical"),
  v.literal("Empty"),
  v.literal("Sensor Offline"),
);

export default defineSchema({
  settings: defineTable({
    storeName: v.string(),
    location: v.string(),
    currency: v.string(),
    simulationSpeed: v.number(),
    pollInterval: v.number(),
    lowThreshold: v.number(),
    criticalThreshold: v.number(),
    notifyAlerts: v.boolean(),
    notifySensors: v.boolean(),
  }),
  suppliers: defineTable({
    name: v.string(),
    leadDays: v.number(),
    contact: v.optional(v.string()),
  }),
  products: defineTable({
    productId: v.string(),
    name: v.string(),
    category,
    sku: v.string(),
    unitPrice: v.number(),
    unitWeight: v.number(),
    minimumStock: v.number(),
    supplierId: v.optional(v.id("suppliers")),
  })
    .index("by_product_id", ["productId"])
    .index("by_category", ["category"]),
  racks: defineTable({
    rackId: v.string(),
    name: v.string(),
    section: v.string(),
    productId: v.id("products"),
    sensorId: v.string(),
    sensorType: v.string(),
    capacity: v.number(),
    emptyWeight: v.number(),
    measuredWeight: v.number(),
    quantity: v.number(),
    minPercent: v.number(),
    criticalPercent: v.number(),
    status: rackStatus,
    sensorOnline: v.boolean(),
    battery: v.number(),
    signal: v.number(),
    lastUpdated: v.number(),
  })
    .index("by_rack_id", ["rackId"])
    .index("by_sensor_id", ["sensorId"])
    .index("by_product", ["productId"])
    .index("by_status", ["status"]),
  readings: defineTable({
    rackId: v.id("racks"),
    measuredWeight: v.number(),
    quantity: v.number(),
    timestamp: v.number(),
    successful: v.boolean(),
    simulated: v.boolean(),
    note: v.optional(v.string()),
  }).index("by_timestamp", ["timestamp"]),
  movements: defineTable({
    rackId: v.id("racks"),
    quantityChange: v.number(),
    quantityAfter: v.number(),
    movementType: v.string(),
    timestamp: v.number(),
    simulated: v.boolean(),
  }).index("by_timestamp", ["timestamp"]),
  restocks: defineTable({
    rackId: v.id("racks"),
    productId: v.id("products"),
    quantity: v.number(),
    status: v.union(
      v.literal("Pending"),
      v.literal("Ordered"),
      v.literal("Shipped"),
      v.literal("Received"),
    ),
    supplierId: v.optional(v.id("suppliers")),
    estimatedCost: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_created_at", ["createdAt"])
    .index("by_rack", ["rackId"]),
  alerts: defineTable({
    rackId: v.id("racks"),
    alertType: v.string(),
    severity: v.union(v.literal("Critical"), v.literal("Warning"), v.literal("Info")),
    description: v.string(),
    status: v.union(v.literal("Open"), v.literal("Acknowledged"), v.literal("Resolved")),
    createdAt: v.number(),
  })
    .index("by_status", ["status"])
    .index("by_rack_status", ["rackId", "status"]),
  snapshots: defineTable({
    timestamp: v.number(),
    totalStock: v.number(),
    depletion: v.number(),
    restock: v.number(),
    inventoryValue: v.number(),
    lowCount: v.number(),
    emptyCount: v.number(),
  }).index("by_timestamp", ["timestamp"]),
  simulatorState: defineTable({
    lastTick: v.number(),
    tickCount: v.number(),
    successfulReadings: v.number(),
    failedReadings: v.number(),
    paused: v.boolean(),
  }),
});

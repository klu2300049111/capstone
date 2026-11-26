import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import type { Category, RackStatus, Settings } from "../src/lib/types";

const categories: Category[] = [
  "Groceries",
  "Beverages",
  "Dairy Products",
  "Snacks",
  "Personal Care",
  "Household Products",
];

const defaultSettings: Settings = {
  storeName: "FreshMart Central",
  location: "Indiranagar, Bengaluru",
  currency: "INR",
  simulationSpeed: 8,
  pollInterval: 60,
  lowThreshold: 30,
  criticalThreshold: 10,
  notifyAlerts: true,
  notifySensors: true,
};

const catalog: [string, string, Category, string, number, number, number, number][] = [
  ["PRD-001", "India Gate Basmati Rice", "Groceries", "RIC-5KG", 420, 5, 12, 0],
  ["PRD-002", "Aashirvaad Whole Wheat Atta", "Groceries", "ATT-5KG", 285, 5, 10, 0],
  ["PRD-003", "Parry's Refined Sugar", "Groceries", "SUG-1KG", 58, 1, 20, 0],
  ["PRD-004", "Fortune Sunflower Oil", "Groceries", "OIL-1L", 155, 0.91, 12, 0],
  ["PRD-005", "Tata Salt", "Groceries", "TAT-1KG", 28, 1, 24, 0],
  ["PRD-006", "Toor Dal Premium", "Groceries", "DAL-1KG", 164, 1, 16, 0],
  ["PRD-007", "MDH Garam Masala", "Groceries", "MAS-100G", 86, 0.1, 12, 0],
  ["PRD-008", "Maggi Masala Noodles", "Groceries", "MAG-280G", 56, 0.28, 24, 0],
  ["PRD-009", "Coca-Cola Original", "Beverages", "COL-750", 40, 0.75, 24, 2],
  ["PRD-010", "Bisleri Mineral Water", "Beverages", "WAT-1L", 20, 1, 30, 2],
  ["PRD-011", "Tropicana Orange Juice", "Beverages", "JUC-1L", 115, 1, 12, 2],
  ["PRD-012", "Red Bull Energy Drink", "Beverages", "RED-250", 125, 0.25, 10, 2],
  ["PRD-013", "Tata Tea Gold", "Beverages", "TEA-500", 285, 0.5, 10, 2],
  ["PRD-014", "Bru Instant Coffee", "Beverages", "COF-100", 195, 0.1, 8, 2],
  ["PRD-015", "Amul Gold Milk", "Dairy Products", "MLK-1L", 68, 1.04, 24, 1],
  ["PRD-016", "Amul Salted Butter", "Dairy Products", "BUT-500", 285, 0.5, 10, 1],
  ["PRD-017", "Amul Cheese Slices", "Dairy Products", "CHS-200", 145, 0.2, 8, 1],
  ["PRD-018", "Nandini Curd", "Dairy Products", "CUR-500", 35, 0.5, 16, 1],
  ["PRD-019", "Amul Malai Paneer", "Dairy Products", "PAN-200", 95, 0.2, 8, 1],
  ["PRD-020", "Mother Dairy Ghee", "Dairy Products", "GHE-500", 345, 0.455, 6, 1],
  ["PRD-021", "Britannia Good Day", "Snacks", "BIS-600", 90, 0.6, 16, 2],
  ["PRD-022", "Lay's Classic Salted", "Snacks", "CHP-52", 20, 0.052, 30, 2],
  ["PRD-023", "Parle-G Gold", "Snacks", "PRL-800", 55, 0.8, 20, 2],
  ["PRD-024", "Haldiram Aloo Bhujia", "Snacks", "ALU-200", 60, 0.2, 14, 2],
  ["PRD-025", "Cadbury Dairy Milk Silk", "Snacks", "SLK-150", 180, 0.15, 10, 2],
  ["PRD-026", "Kurkure Masala Munch", "Snacks", "KRK-90", 20, 0.09, 24, 2],
  ["PRD-027", "Dove Beauty Bar", "Personal Care", "SOAP-125", 75, 0.125, 12, 2],
  ["PRD-028", "Colgate Strong Teeth", "Personal Care", "TOO-200", 110, 0.2, 14, 2],
  ["PRD-029", "Sunsilk Smooth Shampoo", "Personal Care", "SHA-340", 210, 0.34, 8, 2],
  ["PRD-030", "Dettol Antiseptic", "Personal Care", "DET-500", 165, 0.55, 8, 3],
  ["PRD-031", "Nivea Soft Cream", "Personal Care", "NIV-200", 199, 0.2, 8, 3],
  ["PRD-032", "Surf Excel Easy Wash", "Household Products", "DETG-1K", 175, 1, 10, 3],
  ["PRD-033", "Vim Dishwash Bar", "Household Products", "VIM-300", 32, 0.3, 16, 3],
  ["PRD-034", "Harpic Bathroom Cleaner", "Household Products", "HAR-500", 99, 0.55, 8, 3],
  ["PRD-035", "Good Knight Refill", "Household Products", "GK-45", 85, 0.045, 10, 3],
  ["PRD-036", "Scotch-Brite Scrub Pad", "Household Products", "SCT-3", 55, 0.09, 12, 3],
];

const stockLevels = [32, 29, 58, 20, 64, 14, 10, 78, 72, 36, 11, 24, 7, 52, 8, 26, 18, 14, 6, 28, 34, 19, 42, 9, 22, 38, 12, 17];

function stockStatus(
  quantity: number,
  capacity: number,
  online: boolean,
  minPercent = 30,
  criticalPercent = 10,
): RackStatus {
  if (!online) return "Sensor Offline";
  if (quantity <= 0) return "Empty";
  const percentage = Math.round((quantity / capacity) * 100);
  if (percentage <= criticalPercent) return "Critical";
  if (percentage <= minPercent) return "Low Stock";
  return "Normal";
}

async function updateRackAlert(ctx: MutationCtx, rack: Doc<"racks">, product: Doc<"products">) {
  const openAlerts = await ctx.db
    .query("alerts")
    .withIndex("by_rack_status", (q) => q.eq("rackId", rack._id).eq("status", "Open"))
    .collect();
  const percentage = rack.capacity ? Math.round((rack.quantity / rack.capacity) * 100) : 0;
  let desired: { alertType: string; severity: "Critical" | "Warning"; description: string } | null = null;
  if (!rack.sensorOnline) {
    desired = {
      alertType: "Sensor Offline",
      severity: "Critical",
      description: `${rack.rackId} has stopped transmitting. Last known stock is ${rack.quantity} units.`,
    };
  } else if (rack.quantity <= 0) {
    desired = {
      alertType: "Out of Stock",
      severity: "Critical",
      description: `${product.name} on ${rack.rackId} is empty.`,
    };
  } else if (percentage <= rack.criticalPercent) {
    desired = {
      alertType: "Critical Stock",
      severity: "Critical",
      description: `${product.name} is at ${percentage}% of rack capacity (${rack.quantity} units).`,
    };
  } else if (percentage <= rack.minPercent || rack.quantity <= product.minimumStock) {
    desired = {
      alertType: percentage > rack.minPercent ? "Restock Required" : "Low Stock",
      severity: "Warning",
      description: `${product.name} on ${rack.rackId} is approaching its reorder level (${rack.quantity} units, ${percentage}%).`,
    };
  }

  if (!desired) {
    for (const alert of openAlerts) {
      if (["Sensor Offline", "Out of Stock", "Critical Stock", "Low Stock", "Restock Required"].includes(alert.alertType)) {
        await ctx.db.patch(alert._id, { status: "Resolved" });
      }
    }
    return;
  }

  const current = openAlerts.find((alert) => alert.alertType === desired.alertType);
  if (current) {
    await ctx.db.patch(current._id, { severity: desired.severity, description: desired.description });
  } else {
    await ctx.db.insert("alerts", {
      rackId: rack._id,
      ...desired,
      status: "Open",
      createdAt: Date.now(),
    });
  }
  for (const alert of openAlerts) {
    if (alert.alertType !== desired.alertType) await ctx.db.patch(alert._id, { status: "Resolved" });
  }
}

export const get = query({
  args: {},
  handler: async (ctx) => {
    const [storedSettings, productDocs, rackDocs, supplierDocs, alertDocs, movementDocs, readingDocs, restockDocs, simulator] =
      await Promise.all([
        ctx.db.query("settings").first(),
        ctx.db.query("products").collect(),
        ctx.db.query("racks").collect(),
        ctx.db.query("suppliers").collect(),
        ctx.db.query("alerts").order("desc").take(150),
        ctx.db.query("movements").withIndex("by_timestamp").order("desc").take(250),
        ctx.db.query("readings").withIndex("by_timestamp").order("desc").take(150),
        ctx.db.query("restocks").withIndex("by_created_at").order("desc").take(100),
        ctx.db.query("simulatorState").first(),
      ]);
    const productsById = new Map(productDocs.map((product) => [product._id, product]));
    const suppliersById = new Map(supplierDocs.map((supplier) => [supplier._id, supplier]));
    const racks = rackDocs.flatMap((rack) => {
      const product = productsById.get(rack.productId);
      if (!product) return [];
      const supplier = product.supplierId ? suppliersById.get(product.supplierId) : undefined;
      return [{
        ...rack,
        productName: product.name,
        category: product.category,
        unitPrice: product.unitPrice,
        unitWeight: product.unitWeight,
        minimumStock: product.minimumStock,
        supplierId: product.supplierId,
        supplierName: supplier?.name ?? "Unassigned",
        stockPercent: rack.capacity ? Math.round((rack.quantity / rack.capacity) * 100) : 0,
        inventoryValue: rack.quantity * product.unitPrice,
      }];
    });
    const rackLookup = new Map(racks.map((rack) => [rack._id, rack]));

    return {
      settings: storedSettings ?? defaultSettings,
      products: productDocs.map((product) => ({
        ...product,
        supplierName: product.supplierId ? suppliersById.get(product.supplierId)?.name ?? "Unassigned" : "Unassigned",
      })),
      racks,
      alerts: alertDocs.flatMap((alert) => {
        const rack = rackLookup.get(alert.rackId);
        return rack ? [{ ...alert, rackName: rack.rackId, productName: rack.productName }] : [];
      }),
      movements: movementDocs.flatMap((movement) => {
        const rack = rackLookup.get(movement.rackId);
        return rack ? [{ ...movement, rackName: rack.rackId, productName: rack.productName }] : [];
      }),
      readings: readingDocs.flatMap((reading) => {
        const rack = rackLookup.get(reading.rackId);
        return rack ? [{ ...reading, rackName: rack.rackId }] : [];
      }),
      restocks: restockDocs.flatMap((restock) => {
        const rack = rackLookup.get(restock.rackId);
        const product = productsById.get(restock.productId);
        if (!rack || !product) return [];
        return [{
          ...restock,
          rackName: rack.rackId,
          productName: product.name,
          supplierName: restock.supplierId ? suppliersById.get(restock.supplierId)?.name ?? "Unassigned" : "Unassigned",
        }];
      }),
      successfulReadings: simulator?.successfulReadings ?? 0,
      failedReadings: simulator?.failedReadings ?? 0,
    };
  },
});

export const seed = mutation({
  args: {},
  handler: async (ctx) => {
    if (await ctx.db.query("products").first()) return false;
    const supplierNames = ["Bharat Foods Co.", "Southern Dairy Supply", "Metro Consumer Goods", "Deccan Home & Care"];
    const suppliers: Id<"suppliers">[] = [];
    for (const [index, name] of supplierNames.entries()) {
      suppliers.push(await ctx.db.insert("suppliers", { name, leadDays: index === 1 ? 1 : index + 1 }));
    }
    const productIds: Id<"products">[] = [];
    for (const [productId, name, category, sku, unitPrice, unitWeight, minimumStock, supplierIndex] of catalog) {
      productIds.push(await ctx.db.insert("products", {
        productId,
        name,
        category,
        sku,
        unitPrice,
        unitWeight,
        minimumStock,
        supplierId: suppliers[supplierIndex],
      }));
    }
    await ctx.db.insert("settings", defaultSettings);

    const now = Date.now();
    const rackIds: Id<"racks">[] = [];
    for (let index = 0; index < stockLevels.length; index += 1) {
      const productIndex = index % productIds.length;
      const product = catalog[productIndex];
      const capacity = 40 + ((index * 17) % 80);
      const quantity = Math.min(capacity, stockLevels[index]);
      const sensorOnline = index !== 12 && index !== 24;
      const emptyWeight = 6 + (index % 6);
      const rackId = `RACK-${String(index + 1).padStart(3, "0")}`;
      const status = stockStatus(quantity, capacity, sensorOnline);
      const id = await ctx.db.insert("racks", {
        rackId,
        name: `Aisle ${String.fromCharCode(65 + (index % 4))} · ${categories.indexOf(product[2]) + 1}`,
        section: `Section ${String.fromCharCode(65 + (index % 4))}${(index % 5) + 1}`,
        productId: productIds[productIndex],
        sensorId: `SNS-${String(index + 1).padStart(3, "0")}`,
        sensorType: "HX711 load cell",
        capacity,
        emptyWeight,
        measuredWeight: Number((emptyWeight + product[5] * quantity).toFixed(3)),
        quantity,
        minPercent: 30,
        criticalPercent: 10,
        status,
        sensorOnline,
        battery: 62 + ((index * 11) % 39),
        signal: sensorOnline ? 54 + ((index * 7) % 46) : 0,
        lastUpdated: now - index * 45_000,
      });
      rackIds.push(id);

      for (let day = 5; day >= 1; day -= 1) {
        const movement = day % 2 === 0 ? 2 : -1 - ((index + day) % 3);
        await ctx.db.insert("movements", {
          rackId: id,
          quantityChange: movement,
          quantityAfter: Math.max(0, quantity - movement * day),
          movementType: movement > 0 ? "Restock" : "Estimated depletion",
          timestamp: now - day * 86_400_000 - index * 120_000,
          simulated: true,
        });
      }
      await ctx.db.insert("readings", {
        rackId: id,
        measuredWeight: Number((emptyWeight + product[5] * quantity).toFixed(3)),
        quantity,
        timestamp: now - index * 45_000,
        successful: sensorOnline,
        simulated: true,
        note: sensorOnline ? "Initial demo reading" : "Sensor offline — no packet received",
      });
      if (status !== "Normal") {
        const alertType = status === "Sensor Offline" ? "Sensor Offline" : status === "Empty" ? "Out of Stock" : status === "Critical" ? "Critical Stock" : "Low Stock";
        await ctx.db.insert("alerts", {
          rackId: id,
          alertType,
          severity: status === "Low Stock" ? "Warning" : "Critical",
          description: `${product[1]} on ${rackId} is ${status.toLowerCase()} (${quantity} units).`,
          status: "Open",
          createdAt: now - index * 60_000,
        });
      }
    }

    for (const rackId of rackIds) {
      const rack = await ctx.db.get(rackId);
      if (!rack || !["Low Stock", "Critical", "Empty"].includes(rack.status)) continue;
      const product = await ctx.db.get(rack.productId);
      if (!product) continue;
      const supplier = product.supplierId;
      await ctx.db.insert("restocks", {
        rackId,
        productId: product._id,
        quantity: Math.max(1, rack.capacity - rack.quantity),
        status: "Pending",
        supplierId: supplier,
        estimatedCost: Math.max(1, rack.capacity - rack.quantity) * product.unitPrice,
        createdAt: now - 60_000,
        updatedAt: now - 60_000,
      });
    }

    await ctx.db.insert("simulatorState", {
      lastTick: now,
      tickCount: 0,
      successfulReadings: rackIds.length - 2,
      failedReadings: 2,
      paused: false,
    });
    return true;
  },
});

async function sampleRack(ctx: MutationCtx, rack: Doc<"racks">) {
  const product = await ctx.db.get(rack.productId);
  if (!product) throw new Error(`Missing product for rack ${rack.rackId}.`);
  const now = Date.now();
  if (!rack.sensorOnline) {
    await ctx.db.insert("readings", {
      rackId: rack._id,
      measuredWeight: rack.measuredWeight,
      quantity: rack.quantity,
      timestamp: now,
      successful: false,
      simulated: true,
      note: "Sensor offline — no packet received",
    });
    await ctx.db.patch(rack._id, { signal: 0, lastUpdated: now, status: "Sensor Offline" });
    const updatedRack = { ...rack, signal: 0, lastUpdated: now, status: "Sensor Offline" as const };
    const state = await ctx.db.query("simulatorState").first();
    if (state) await ctx.db.patch(state._id, { failedReadings: state.failedReadings + 1 });
    await updateRackAlert(ctx, updatedRack, product);
    return false;
  }

  const offset = Math.floor(now / 60_000) % 5;
  const change = [0, -1, 1, -1, 0][offset];
  const quantity = Math.max(0, Math.min(rack.capacity, rack.quantity + change));
  const measuredWeight = Number((rack.emptyWeight + product.unitWeight * quantity).toFixed(3));
  const status = stockStatus(quantity, rack.capacity, true, rack.minPercent, rack.criticalPercent);
  const signal = Math.max(35, Math.min(100, rack.signal + (offset % 2 === 0 ? 1 : -2)));
  const battery = Math.max(8, rack.battery - (offset === 4 ? 1 : 0));
  await ctx.db.patch(rack._id, { quantity, measuredWeight, status, signal, battery, lastUpdated: now });
  await ctx.db.insert("readings", {
    rackId: rack._id,
    measuredWeight,
    quantity,
    timestamp: now,
    successful: true,
    simulated: true,
    note: "Simulated sensor cycle",
  });
  if (quantity !== rack.quantity) {
    await ctx.db.insert("movements", {
      rackId: rack._id,
      quantityChange: quantity - rack.quantity,
      quantityAfter: quantity,
      movementType: quantity < rack.quantity ? "Estimated depletion" : "Stock adjustment",
      timestamp: now,
      simulated: true,
    });
  }
  const state = await ctx.db.query("simulatorState").first();
  if (state) await ctx.db.patch(state._id, { successfulReadings: state.successfulReadings + 1, lastTick: now });
  await updateRackAlert(ctx, { ...rack, quantity, measuredWeight, status, signal, battery, lastUpdated: now }, product);
  return true;
}

export const readSensor = mutation({
  args: { rackId: v.id("racks") },
  handler: async (ctx, { rackId }) => {
    const rack = await ctx.db.get(rackId);
    if (!rack) throw new Error("Rack not found.");
    const ok = await sampleRack(ctx, rack);
    return { ok, message: ok ? "Sensor reading recorded." : "Sensor is offline; a failed reading was recorded." };
  },
});

export const readAll = mutation({
  args: {},
  handler: async (ctx) => {
    const racks = await ctx.db.query("racks").collect();
    let count = 0;
    for (const rack of racks) {
      if (await sampleRack(ctx, rack)) count += 1;
    }
    return count;
  },
});

export const simulationTick = mutation({
  args: {},
  handler: async (ctx) => {
    const [racks, settings, state] = await Promise.all([
      ctx.db.query("racks").collect(),
      ctx.db.query("settings").first(),
      ctx.db.query("simulatorState").first(),
    ]);
    if (!racks.length || state?.paused) return;
    const now = Date.now();
    if (state && settings && now - state.lastTick < settings.pollInterval * 1_000) return;
    const online = racks.filter((rack) => rack.sensorOnline);
    const sampleCount = online.length ? Math.max(1, Math.min(settings?.simulationSpeed ?? 8, 20, online.length)) : 0;
    const start = online.length ? (state?.tickCount ?? 0) % online.length : 0;
    for (let index = 0; index < sampleCount; index += 1) {
      await sampleRack(ctx, online[(start + index) % online.length]);
    }
    for (const rack of racks) {
      if (!rack.sensorOnline) await sampleRack(ctx, rack);
    }
    if (state) await ctx.db.patch(state._id, { lastTick: Date.now(), tickCount: state.tickCount + 1 });
  },
});

export const toggleSensor = mutation({
  args: { rackId: v.id("racks") },
  handler: async (ctx, { rackId }) => {
    const rack = await ctx.db.get(rackId);
    if (!rack) throw new Error("Rack not found.");
    const sensorOnline = !rack.sensorOnline;
    const status = stockStatus(rack.quantity, rack.capacity, sensorOnline, rack.minPercent, rack.criticalPercent);
    const updated = { ...rack, sensorOnline, status, signal: sensorOnline ? Math.max(rack.signal, 55) : 0, lastUpdated: Date.now() };
    await ctx.db.patch(rackId, updated);
    const product = await ctx.db.get(rack.productId);
    if (product) await updateRackAlert(ctx, updated, product);
  },
});

export const restockRack = mutation({
  args: { rackId: v.id("racks") },
  handler: async (ctx, { rackId }) => {
    const rack = await ctx.db.get(rackId);
    if (!rack) throw new Error("Rack not found.");
    const product = await ctx.db.get(rack.productId);
    if (!product) throw new Error("Product not found.");
    const quantityChange = rack.capacity - rack.quantity;
    const quantity = rack.capacity;
    const measuredWeight = Number((rack.emptyWeight + product.unitWeight * quantity).toFixed(3));
    const now = Date.now();
    const updated = { ...rack, quantity, measuredWeight, status: stockStatus(quantity, rack.capacity, rack.sensorOnline, rack.minPercent, rack.criticalPercent), lastUpdated: now };
    await ctx.db.patch(rackId, updated);
    await ctx.db.insert("movements", {
      rackId,
      quantityChange,
      quantityAfter: quantity,
      movementType: "Restock",
      timestamp: now,
      simulated: true,
    });
    await ctx.db.insert("readings", {
      rackId,
      measuredWeight,
      quantity,
      timestamp: now,
      successful: true,
      simulated: true,
      note: "Manual restock",
    });
    const requests = await ctx.db.query("restocks").withIndex("by_rack", (q) => q.eq("rackId", rackId)).collect();
    for (const request of requests) {
      if (request.rackId === rackId && request.status !== "Received") {
        await ctx.db.patch(request._id, { status: "Received", updatedAt: now });
      }
    }
    await updateRackAlert(ctx, updated, product);
    return quantity;
  },
});

export const updateAlert = mutation({
  args: { alertId: v.id("alerts"), status: v.union(v.literal("Open"), v.literal("Acknowledged"), v.literal("Resolved")) },
  handler: async (ctx, { alertId, status }) => {
    const alert = await ctx.db.get(alertId);
    if (!alert) throw new Error("Alert not found.");
    await ctx.db.patch(alertId, { status });
  },
});

export const addRack = mutation({
  args: {
    rackId: v.string(),
    name: v.string(),
    section: v.string(),
    productId: v.id("products"),
    sensorId: v.string(),
    capacity: v.number(),
    emptyWeight: v.number(),
    quantity: v.number(),
  },
  handler: async (ctx, args) => {
    const rackId = args.rackId.trim();
    const sensorId = args.sensorId.trim();
    if (!rackId || !sensorId || !args.name.trim() || !args.section.trim()) {
      throw new Error("Rack ID, sensor ID, name, and section are required.");
    }
    if (args.capacity < 1 || args.quantity < 0 || args.quantity > args.capacity || args.emptyWeight < 0) {
      throw new Error("Capacity, quantity, or empty weight is outside the allowed range.");
    }
    if (await ctx.db.query("racks").withIndex("by_rack_id", (q) => q.eq("rackId", rackId)).first()) {
      throw new Error(`Rack ID ${rackId} already exists.`);
    }
    if (await ctx.db.query("racks").withIndex("by_sensor_id", (q) => q.eq("sensorId", sensorId)).first()) {
      throw new Error(`Sensor ID ${sensorId} is already assigned.`);
    }
    const product = await ctx.db.get(args.productId);
    if (!product) throw new Error("Selected product was not found.");
    const now = Date.now();
    const status = stockStatus(args.quantity, args.capacity, true, 30, 10);
    const measuredWeight = Number((args.emptyWeight + product.unitWeight * args.quantity).toFixed(3));
    const id = await ctx.db.insert("racks", {
      rackId,
      name: args.name.trim(),
      section: args.section.trim(),
      productId: args.productId,
      sensorId,
      sensorType: "HX711 load cell",
      capacity: args.capacity,
      emptyWeight: args.emptyWeight,
      measuredWeight,
      quantity: args.quantity,
      minPercent: 30,
      criticalPercent: 10,
      status,
      sensorOnline: true,
      battery: 100,
      signal: 95,
      lastUpdated: now,
    });
    await ctx.db.insert("readings", {
      rackId: id,
      measuredWeight,
      quantity: args.quantity,
      timestamp: now,
      successful: true,
      simulated: false,
      note: "Rack commissioned",
    });
    const createdRack = await ctx.db.get(id);
    if (createdRack) await updateRackAlert(ctx, createdRack, product);
  },
});

export const updateSettings = mutation({
  args: {
    storeName: v.string(),
    location: v.string(),
    currency: v.string(),
    simulationSpeed: v.number(),
    pollInterval: v.number(),
    lowThreshold: v.number(),
    criticalThreshold: v.number(),
    notifyAlerts: v.boolean(),
    notifySensors: v.boolean(),
  },
  handler: async (ctx, settings) => {
    if (!settings.storeName.trim() || !settings.location.trim()) throw new Error("Store name and location are required.");
    if (settings.simulationSpeed < 1 || settings.simulationSpeed > 20 || settings.pollInterval < 60 || settings.pollInterval > 300 || settings.lowThreshold <= settings.criticalThreshold) {
      throw new Error("Review simulation, polling, and stock threshold values.");
    }
    const current = await ctx.db.query("settings").first();
    if (current) await ctx.db.patch(current._id, settings);
    else await ctx.db.insert("settings", settings);
    const racks = await ctx.db.query("racks").collect();
    for (const rack of racks) {
      const updated = {
        ...rack,
        minPercent: settings.lowThreshold,
        criticalPercent: settings.criticalThreshold,
        status: stockStatus(rack.quantity, rack.capacity, rack.sensorOnline, settings.lowThreshold, settings.criticalThreshold),
      };
      await ctx.db.patch(rack._id, { minPercent: updated.minPercent, criticalPercent: updated.criticalPercent, status: updated.status });
      const product = await ctx.db.get(rack.productId);
      if (product) await updateRackAlert(ctx, updated, product);
    }
  },
});

export const createRestock = mutation({
  args: { rackId: v.id("racks") },
  handler: async (ctx, { rackId }) => {
    const rack = await ctx.db.get(rackId);
    if (!rack) throw new Error("Rack not found.");
    const product = await ctx.db.get(rack.productId);
    if (!product) throw new Error("Product not found.");
    const pending = await ctx.db.query("restocks").withIndex("by_rack", (q) => q.eq("rackId", rackId)).collect();
    if (pending.some((request) => request.rackId === rackId && request.status !== "Received")) {
      throw new Error("An open restock request already exists for this rack.");
    }
    const quantity = Math.max(1, rack.capacity - rack.quantity);
    const now = Date.now();
    await ctx.db.insert("restocks", {
      rackId,
      productId: product._id,
      quantity,
      status: "Pending",
      supplierId: product.supplierId,
      estimatedCost: quantity * product.unitPrice,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const recordSale = mutation({
  args: { rackId: v.id("racks"), quantity: v.number() },
  handler: async (ctx, { rackId, quantity: requested }) => {
    const rack = await ctx.db.get(rackId);
    if (!rack) throw new Error("Rack not found.");
    const quantity = Math.floor(requested);
    if (quantity < 1 || quantity > rack.quantity) throw new Error("Sale quantity must be between 1 and current rack stock.");
    const product = await ctx.db.get(rack.productId);
    if (!product) throw new Error("Product not found.");
    const now = Date.now();
    const nextQuantity = rack.quantity - quantity;
    const measuredWeight = Number((rack.emptyWeight + product.unitWeight * nextQuantity).toFixed(3));
    const updated = { ...rack, quantity: nextQuantity, measuredWeight, status: stockStatus(nextQuantity, rack.capacity, rack.sensorOnline, rack.minPercent, rack.criticalPercent), lastUpdated: now };
    await ctx.db.patch(rackId, updated);
    await ctx.db.insert("movements", {
      rackId,
      quantityChange: -quantity,
      quantityAfter: nextQuantity,
      movementType: "Simulated sale",
      timestamp: now,
      simulated: true,
    });
    await updateRackAlert(ctx, updated, product);
    return nextQuantity;
  },
});

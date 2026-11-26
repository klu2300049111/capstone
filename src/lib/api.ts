import { makeFunctionReference } from "convex/server";
import type { Id } from "../../convex/_generated/dataModel";
import type { AlertStatus, Category, WorkspaceData } from "./types";

export const api = {
  workspace: {
    get: makeFunctionReference<"query", Record<string, never>, WorkspaceData>("workspace:get"),
    seed: makeFunctionReference<"mutation", Record<string, never>, boolean>("workspace:seed"),
    readAll: makeFunctionReference<"mutation", Record<string, never>, number>("workspace:readAll"),
    readSensor: makeFunctionReference<"mutation", { rackId: Id<"racks"> }, { ok: boolean; message: string }>(
      "workspace:readSensor",
    ),
    toggleSensor: makeFunctionReference<"mutation", { rackId: Id<"racks"> }, void>(
      "workspace:toggleSensor",
    ),
    restockRack: makeFunctionReference<"mutation", { rackId: Id<"racks"> }, number>(
      "workspace:restockRack",
    ),
    updateAlert: makeFunctionReference<
      "mutation",
      { alertId: Id<"alerts">; status: AlertStatus },
      void
    >("workspace:updateAlert"),
    addRack: makeFunctionReference<
      "mutation",
      {
        rackId: string;
        name: string;
        section: string;
        productId: Id<"products">;
        sensorId: string;
        capacity: number;
        emptyWeight: number;
        quantity: number;
      },
      void
    >("workspace:addRack"),
    updateSettings: makeFunctionReference<
      "mutation",
      {
        storeName: string;
        location: string;
        currency: string;
        simulationSpeed: number;
        pollInterval: number;
        lowThreshold: number;
        criticalThreshold: number;
        notifyAlerts: boolean;
        notifySensors: boolean;
      },
      void
    >("workspace:updateSettings"),
    createRestock: makeFunctionReference<"mutation", { rackId: Id<"racks"> }, void>(
      "workspace:createRestock",
    ),
    recordSale: makeFunctionReference<
      "mutation",
      { rackId: Id<"racks">; quantity: number },
      number
    >("workspace:recordSale"),
  },
};

export type { Category };

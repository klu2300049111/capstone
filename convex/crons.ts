import { cronJobs, makeFunctionReference } from "convex/server";

const crons = cronJobs();

crons.interval(
  "smartstock simulated sensor cycle",
  { minutes: 1 },
  makeFunctionReference<"mutation", Record<string, never>, void>("workspace:simulationTick"),
  {},
);

export default crons;

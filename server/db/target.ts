import { site } from "../config.js";
// Release maintenance is an explicit operation, never a side effect of startup.
export function maintenanceTarget() {
  if (process.argv[2] !== "--release") {
    if (process.env.APP_ENV && process.env.APP_ENV !== "development")
      throw Error("Local maintenance is development only");
    return "development";
  }
  const { stage } = site();
  if (
    stage === "development" ||
    !process.env.EXPECTED_NEON_BRANCH_ID ||
    process.argv[3] !== process.env.EXPECTED_NEON_BRANCH_ID
  )
    throw Error("Specify the approved branch ID after --release");
  return stage;
}

import { z } from "zod";
export const localOrigin = "http://127.0.0.1:5173";
export function site(env = process.env) {
  const stage = z
    .enum(["development", "staging", "production"])
    .parse(
      env.APP_ENV ??
        (env.NODE_ENV === "production" ? "production" : "development"),
    );
  const local = stage === "development";
  if (local && env.NODE_ENV === "production")
    throw Error("Development cannot run in the production container");

  const origin = local ? localOrigin : env.APP_ORIGIN;
  if (
    !origin ||
    (!local &&
      (!origin.startsWith("https://") || new URL(origin).origin !== origin))
  )
    throw Error("APP_ORIGIN must be a canonical HTTPS origin");
  return {
    stage,
    local,
    origin,
    redirect: origin + "/api/auth/google/callback",
  };
}

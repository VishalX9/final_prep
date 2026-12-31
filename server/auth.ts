import { site } from "./config.js";
import { randomBytes, createHash } from "node:crypto";
import { OAuth2Client, CodeChallengeMethod } from "google-auth-library";

import type { FastifyInstance } from "fastify";
import { and, eq, gt, isNull, lt, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { users, identities, sessions, profiles, audit } from "./db/schema.js";

const random = () => randomBytes(32).toString("base64url");
const hash = (value: string) =>
  createHash("sha256").update(value).digest("base64url");
const issuer = "https://accounts.google.com";
const { origin, redirect, local } = site();
const opts = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/api",
  secure: !local,
};
const lifetime = 7 * 86400;

export function googleProvider() {
  const {
    OAUTH_CLIENT_ID: id,
    OAUTH_CLIENT_SECRET: secret,
    OAUTH_REDIRECT_URI: uri,
  } = process.env;
  if (!id || !secret || uri !== redirect)
    throw Error("Check Google credentials and callback");
  const google = new OAuth2Client(id, secret, redirect);
  return {
    url(verifier: string) {
      const url = new URL(
        google.generateAuthUrl({
          scope: ["openid", "email", "profile"],
          state: hash("state" + verifier),
          code_challenge: hash(verifier),
          code_challenge_method: CodeChallengeMethod.S256,
        }),
      );
      url.searchParams.set("nonce", hash("nonce" + verifier));
      return url.href;
    },
    async exchange(code: string, verifier: string) {
      const { tokens } = await google.getToken({
        code,
        codeVerifier: verifier,
      });
      if (!tokens.id_token) throw Error();
      const ticket = await google.verifyIdToken({
        idToken: tokens.id_token,
        audience: id,
      });
      const claims = ticket.getPayload();
      if (
        !claims?.sub ||
        claims.email_verified !== true ||
        (claims as { nonce?: string }).nonce !== hash("nonce" + verifier)
      )
        throw Error();
      return {
        subject: claims.sub,
        name: claims.name ?? "Student",
        email: claims.email ?? null,
        picture: claims.picture ?? null,
      };
    },
  };
}

export function registerAuth(
  app: FastifyInstance,
  db: NodePgDatabase,
  provider = googleProvider(),
  testAmount?: number,
) {
  app.register(
    async (routes) => {
      routes.addHook("onRequest", async (req, res) => {
        res
          .header("Cache-Control", "no-store")
          .header("Referrer-Policy", "no-referrer");
        if (req.headers.host !== new URL(origin).host)
          return res.code(403).send();
      });
      routes.get(
        "/google",
        { config: { rateLimit: { max: 15, timeWindow: 60000 } } },
        async (req, res) => {
          const verifier = random();
          res.setCookie("prepp_flow", verifier, { ...opts, maxAge: 600 });
          return res.redirect(provider.url(verifier));
        },
      );
      routes.get<{ Querystring: { state?: string; code?: string } }>(
        "/google/callback",
        async (req, res) => {
          const verifier = req.cookies.prepp_flow;
          const { state, code } = req.query;
          res.clearCookie("prepp_flow", opts);
          if (
            !verifier ||
            state !== hash("state" + verifier) ||
            typeof code !== "string" ||
            !code
          )
            return res.redirect("/?login=failed");
          try {
            const { subject, name, email, picture } = await provider.exchange(
              code,
              verifier,
            );
            const sid = random();
            await db.transaction(async (tx) => {
              await tx.execute(
                sql`select pg_advisory_xact_lock(hashtextextended(${subject},0))`,
              );
              const [identity] = await tx
                .select()
                .from(identities)
                .where(
                  and(
                    eq(identities.issuer, issuer),
                    eq(identities.subject, subject),
                  ),
                );
              let uid = identity?.user_id;
              if (!uid) {
                const [created] = await tx
                  .insert(users)
                  .values({ display_name: name })
                  .returning();
                uid = created.id;
                await tx
                  .insert(identities)
                  .values({ issuer, subject, user_id: uid });
              }
              const [profile] = await tx
                .select()
                .from(profiles)
                .where(eq(profiles.user_id, uid));
              if (profile?.disabled_at) throw Error("Account disabled");
              const attrs = { email, picture, last_login: new Date() };
              await tx
                .insert(profiles)
                .values({ user_id: uid, ...attrs })
                .onConflictDoUpdate({ target: profiles.user_id, set: attrs });
              await tx
                .delete(sessions)
                .where(
                  and(
                    eq(sessions.user_id, uid),
                    lt(sessions.expires_at, new Date()),
                  ),
                );
              // Bootstrap once from the verified Google token, never from profile or request data.
              const owner = process.env.PREPP_ADMIN_EMAIL?.trim().toLowerCase();
              if (
                owner &&
                owner.endsWith("@gmail.com") &&
                email?.toLowerCase() === owner
              ) {
                await tx.execute(sql`select pg_advisory_xact_lock(40961)`);
                const [admin] = await tx
                  .select({ id: users.id })
                  .from(users)
                  .where(eq(users.role, "admin"))
                  .limit(1);
                if (!admin) {
                  await tx.delete(sessions).where(eq(sessions.user_id, uid));
                  await tx
                    .update(users)
                    .set({ role: "admin" })
                    .where(eq(users.id, uid));
                  await tx.insert(audit).values({
                    action: "verified-google-bootstrap",
                    target: uid,
                  });
                } else if (admin.id !== uid)
                  throw Error("Owner identity conflict");
              }
              if (req.cookies.prepp_sid)
                await tx
                  .delete(sessions)
                  .where(eq(sessions.digest, hash(req.cookies.prepp_sid)));
              await tx.insert(sessions).values({
                user_id: uid,
                digest: hash(sid),
                expires_at: new Date(Date.now() + lifetime * 1000),
              });
            });
            res.setCookie("prepp_sid", sid, { ...opts, maxAge: lifetime });
            return res.redirect("/#dashboard");
          } catch {
            return res.redirect("/?login=failed");
          }
        },
      );
      routes.get("/session", async (req, res) => {
        const sid = req.cookies.prepp_sid;
        if (!sid) return { user: null };
        const user = await sessionUser(db, sid);
        if (!user) res.clearCookie("prepp_sid", opts);
        return {
          user: user
            ? {
                id: user.id,
                name: user.name,
                role: user.role,
                ...(local && testAmount ? { testAmount } : {}),
              }
            : null,
        };
      });
      routes.post("/logout", async (req, res) => {
        if (req.headers.origin !== origin) return res.code(403).send();
        if (req.cookies.prepp_sid)
          await db
            .delete(sessions)
            .where(eq(sessions.digest, hash(req.cookies.prepp_sid)));
        return res.clearCookie("prepp_sid", opts).send({ user: null });
      });
      routes.setErrorHandler(
        (_err: Error & { statusCode?: number }, _req, res) => {
          if (_err.statusCode === 429)
            return res.code(429).send({ error: "Too many sign-in attempts" });
          res.code(503).send({ error: "Account unavailable" });
        },
      );
    },
    { prefix: "/api/auth" },
  );
}

export async function sessionUser(db: NodePgDatabase, sid?: string) {
  if (!sid) return null;
  const [user] = await db
    .select({
      id: users.id,
      name: users.display_name,
      role: users.role,
      accessUntil: profiles.access_until,
      resume: profiles.resume_lesson,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.user_id))
    .leftJoin(profiles, eq(profiles.user_id, users.id))
    .where(
      and(
        isNull(profiles.disabled_at),
        eq(sessions.digest, hash(sid)),
        gt(sessions.expires_at, new Date()),
      ),
    );
  return user ?? null;
}

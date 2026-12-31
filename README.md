# Prepp

The application runs as a React client and a Fastify API backed by Neon PostgreSQL. Use Node 22.15 or newer in the Node 22 series, npm and a private checkout. Keep .env.local outside source control. The environment checklist in .env.example contains no credentials.

## Local setup

1. Run `npm ci`. Confirm the Neon CLI is on the development branch and the Google development client redirects to http://127.0.0.1:5173/api/auth/google/callback.
2. Run `npm run db:check`. On a fresh development branch apply `npm run db:migrate`, `npm run db:verify` and `npm run db:seed`. The seed reads the private v24 snapshot in this project and skips an already imported v24. Keep the branch and endpoint guard in server/db/connect.ts aligned with the approved development branch.
3. Run `npm run dev`. Open http://127.0.0.1:5173. For the compiled server, stop Vite and use `npm run build` followed by `npm run start:local`. Both use PostgreSQL and Google sessions. The Vite development server alone enables the optional local access file.
4. To test the protected library, sign in with Google. In a separate terminal run `npm run access:dev`, select your own development account and refresh. A local grant lasts seven days. Run `npm run access:revoke` and refresh to remove it. These commands never grant admin rights.
5. For a schema change, edit server/db/schema.ts, generate a migration with `npm run db:generate -- --name change_name`, review the SQL and retain the generated metadata. Never use schema push against a populated environment.

## Verification

- `npm run build`, `npm test`, `npm run test:study` and `npm audit --omit=dev` cover compilation, catalog boundaries, configuration, simulated browser journeys and dependency advisories.
- `npm run test:content` compares the development curriculum with the original import and runs the study suites against database-generated scripts in a temporary folder. Run this baseline on the original seeded curriculum. Intentional editorial changes can produce differences and should be reviewed without reseeding.
- `npm run test:admin` runs navigation checks and a simulated browser against Fastify and development Neon. Temporary users and all editorial changes are rolled back. The test uses one database connection, so run it separately from other admin write tests.
- `npm run test:compiled` temporarily starts the compiled server on loopback using Neon development. It checks access, catalog counts, client assets and request concurrency.
- `npm run test:backend`, `npm run test:learning` and `npm run test:google` run against Neon development in rolled-back transactions. The Google exchange is substituted only in the test. The tests do not require live credentials for individual students.
- [Backend contracts and limitations](docs/backend.md)
- [Release and rollback runbook](docs/release.md)
- [Product requirements](docs/product.md)

## Razorpay development backend
 Use only dashboard Test Mode keys in .env.local. Keep the separate webhook secret blank until a real public test endpoint is approved.

The local API loads Test Mode keys from .env.local at startup. Only the development entrypoint registers these endpoints. No payment UI or public webhook endpoint is deployed. The compiled preview does not grant paid access.

POST JSON from the registered local origin with the session cookie and X-Prepp-User set to the authenticated user ID. The API verifies ownership from the session.

- /api/order accepts {} and returns a server-priced ₹5 INR (500 paise, Test Mode only) order, an existing pass, or HTTP 202 for a pending operation. Use the returned public key and order_id in Checkout. A missing response from order creation can be recovered by retrying after 30 seconds. The backend looks up the original receipt before allowing a replacement.
- /api/verify accepts razorpay_order_id, razorpay_payment_id and razorpay_signature. Only paid=true confirms access. An authorization alone is insufficient.
- /api/check accepts {} to reconcile the latest order with Razorpay after an interrupted checkout or refund. Until webhooks are configured this is needed to detect remote changes.
- /api/razorpay/webhook accepts signed raw JSON with X-Razorpay-Signature and X-Razorpay-Event-Id. It returns 503 without a configured webhook secret. Subscribe to order.paid, payment.authorized, payment.captured, payment.failed, payment.refunded and refund.processed on an approved public test endpoint. Full refunds revoke that order's test pass. Partial refunds retain access pending policy review. Disputes and live payments are outside this development flow.

Sign in locally and select a locked lesson or problem. Choose Unlock Prepp Pro · ₹5. For repeat testing after unlocking, open /#test-checkout and choose Check status. Check status after an interrupted checkout. Reset test pass revokes only the signed-in user's simulated entitlement for this test key. It preserves payment history and does not request a refund or remove admin access. The temporary amount lives in server/payments/razorpay.ts in paise. Hosted runtimes do not register this checkout.

Run npm run test:payments for rollback-only API tests with synthetic gateway responses. npm run test:razorpay explicitly creates one unpaid order in Razorpay Test Mode, checks retrieval and reuse, and rolls back temporary database rows. The sandbox dashboard retains the unpaid order. Neither script completes a browser checkout.

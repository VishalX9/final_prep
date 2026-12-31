import type { Catalog } from "./main";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Timer,
  Layers,
  LockKeyhole,
  CheckCircle2,
} from "lucide-react";
import "./premium.css";
import React, { useState } from "react";

type Checkout = new (options: {
  key: string;
  order_id: string;
  currency: string;
  amount: number;
  name: string;
  description: string;
  handler: (response: Record<string, string>) => void;
  modal: { ondismiss: () => void };
}) => { open: () => void };
declare global {
  interface Window {
    Razorpay?: Checkout;
  }
}

async function loadCheckout() {
  if (!window.Razorpay)
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        reject(new Error("Checkout unavailable"));
      };
      document.head.append(script);
    });
  if (!window.Razorpay) throw Error("Checkout unavailable");
  return window.Razorpay;
}

export function TestCheckout({
  userId,
  amount,
  data,
  page,
  onQuestion,
  refresh,
}: {
  userId?: string;
  amount?: number;
  data: Catalog;
  page: string;
  onQuestion: (
    q: Catalog["topics"][number]["items"][number],
    index: number,
  ) => void;
  refresh: () => Promise<void>;
}) {
  const params = new URLSearchParams(page.split("?")[1]);
  const kind = params.get("kind"),
    id = params.get("id");
  const lesson =
    kind === "lesson"
      ? data.lessons.find((l) => String(l.session) === id)
      : undefined;
  const index = data.topics.findIndex((t) => t.items.some((q) => q.id === id));
  const question =
    kind === "question"
      ? data.topics[index]?.items.find((q) => q.id === id)
      : undefined;
  const title =
    lesson?.title ??
    question?.title ??
    (kind === "tests" ? "Timed tests" : undefined);
  const from = params.get("from") ?? "";
  const back =
    /^#(roadmap|phase[0-9]+|lesson-[0-9]+|practice(-[0-9]+)?|saved|dashboard)$/.test(
      from,
    )
      ? from
      : lesson
        ? "#roadmap"
        : userId
          ? "#dashboard"
          : "#practice";
  const total = data.topics.reduce((sum, t) => sum + t.items.length, 0);
  const [busy, setBusy] = useState(false);
  const [paid, setPaid] = useState<boolean>();
  const [message, tell] = useState("");
  const price = amount ? "₹" + amount / 100 : "";
  const unlocked = paid ?? (data.fullAccess && page !== "#test-checkout");
  async function resume() {
    setBusy(true);
    try {
      await refresh();
      if (question) onQuestion(question, index);
      else if (lesson) location.hash = "lesson-" + lesson.session;
      else if (kind === "tests") location.assign("/api/study/index.html#mocks");
      else location.hash = "dashboard";
    } catch {
      tell("Couldn’t refresh access. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  async function request(path: string, body: object = {}) {
    if (!userId || !amount) throw Error();
    const res = await fetch("/api/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Prepp-User": userId },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) throw Error();
    return res.json();
  }
  async function run(
    action: "order" | "check" | "verify" | "test-pass/reset",
    body: object = {},
  ) {
    if (!amount || !userId) return;
    setBusy(true);
    tell(action === "order" ? "Opening Razorpay…" : "Checking your test pass…");
    try {
      const result = await request(action, body);
      if (result.paid === true) {
        setPaid(true);
        tell("Test pass active. No real money was charged.");
      } else if (action === "order" && !result.pending) {
        if (
          !/^rzp_test_[A-Za-z0-9]+$/.test(result.key) ||
          result.amount !== amount ||
          result.currency !== "INR" ||
          !result.order_id
        )
          throw Error();
        const Razorpay = await loadCheckout();
        let verifying = false;
        new Razorpay({
          key: result.key,
          amount,
          currency: "INR",
          order_id: result.order_id,
          name: "Prepp",
          description: "Placement pass · Test Mode",
          handler: (response) => {
            verifying = true;
            void run("verify", response);
          },
          modal: {
            ondismiss: () => {
              if (!verifying) {
                setBusy(false);
                tell(
                  "Checkout closed. Check status if you submitted a payment.",
                );
              }
            },
          },
        }).open();
        return;
      } else if (action === "test-pass/reset") {
        setPaid(false);
        tell("Test pass reset. You can run another test.");
      } else {
        setPaid(false);
        tell(
          result.pending || action === "verify"
            ? "Awaiting confirmation. Check status before retrying."
            : "No active test pass found.",
        );
      }
    } catch {
      tell("Couldn’t confirm payment. Check status before retrying.");
    }
    setBusy(false);
  }
  return (
    <section className="pro-page">
      <a className="pro-back" href={back}>
        <ArrowLeft size={17} /> Back to{" "}
        {back.startsWith("#lesson")
          ? "lesson"
          : back === "#dashboard"
            ? "dashboard"
            : back === "#saved"
              ? "saved questions"
              : back.startsWith("#practice")
                ? "practice"
                : "roadmap"}
      </a>
      <div className="pro-layout">
        <div className="pro-copy">
          <small>
            <Layers size={21} />
            Prepp Pro
          </small>
          <h1>
            {unlocked ? (
              "You’re ready to continue."
            ) : (
              <>
                Unlock the entire <em>placement roadmap.</em>
              </>
            )}
          </h1>
          {title && (
            <div className="pro-pick">
              {unlocked ? (
                <CheckCircle2 size={19} />
              ) : (
                <LockKeyhole size={18} />
              )}
              <div>
                <small>
                  {lesson?.topic ?? data.topics[index]?.topic ?? "Assessment"} ·{" "}
                  {lesson
                    ? "Lesson"
                    : question
                      ? "Practice problem"
                      : "Mock tests"}
                </small>
                <strong>{title}</strong>
              </div>
            </div>
          )}
          <ul>
            <li>
              <BookOpen />
              <div>
                <b>{data.lessons.length} guided lessons</b>
                <span>
                  Study SQL, Python, machine learning and interview skills with
                  video walkthroughs.
                </span>
              </div>
            </li>
            <li>
              <ClipboardCheck />
              <div>
                <b>{total} practice problems</b>
                <span>
                  Work through all {data.topics.length} aptitude topics with
                  feedback and explained answers.
                </span>
              </div>
            </li>
            <li>
              <Timer />
              <div>
                <b>Timed mock tests</b>
                <span>
                  Practise under time pressure before your next assessment.
                </span>
              </div>
            </li>
          </ul>
        </div>
        <div className="panel pro-plan">
          <div className="pro-label">
            <Layers size={23} />
            Prepp Pro
          </div>
          {unlocked ? (
            <>
              <h2>Pass active</h2>
              <button className="primary" disabled={busy} onClick={resume}>
                {title ? "Continue" : "Go to dashboard"}{" "}
                <ArrowRight size={18} />
              </button>
            </>
          ) : !userId ? (
            <>
              <h2>Placement pass</h2>
              <p>
                Sign in with Google to check your access and continue to
                checkout.
              </p>
              <a
                className="primary"
                href="/api/auth/google"
                onClick={() => {
                  try {
                    sessionStorage.setItem("prepp-pro-return", page);
                  } catch {}
                }}
              >
                Sign in with Google <ArrowRight size={18} />
              </a>
            </>
          ) : !amount ? (
            <p>
              Checkout is currently unavailable. You can keep studying your
              unlocked lessons.
            </p>
          ) : (
            <>
              <div className="pro-price">
                {price}
                <span>One-time payment</span>
              </div>
              <p>
                Every lesson, practice solution and timed test. No automatic
                renewal.
              </p>
              <button
                className="primary"
                disabled={busy}
                onClick={() => void run("order")}
              >
                {busy ? "Please wait…" : "Unlock Prepp Pro · " + price}
                <ArrowRight size={18} />
              </button>
            </>
          )}
          {userId && amount && (
            <>
              <div className="pro-test">
                Razorpay Test Mode · No real charge
              </div>
              {!unlocked && (
                <details>
                  <summary>How to try checkout</summary>
                  <p>
                    Use 9000090000 and choose Netbanking → Yes Bank. Select
                    Success or Failure in the demo window. No PIN is needed.
                  </p>
                </details>
              )}
              <div className="pro-actions">
                <button disabled={busy} onClick={() => void run("check")}>
                  Check status
                </button>
                {paid && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      void run("test-pass/reset", {
                        confirm: "reset-test-pass",
                      })
                    }
                  >
                    Reset test pass
                  </button>
                )}
              </div>
            </>
          )}
          <div role="status">{message}</div>
        </div>
      </div>
    </section>
  );
}

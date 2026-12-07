import React, { useEffect, useRef, useState } from "react";
import { SITE, waLink } from "../config/site";

/* =========================================================
   CHAT ASSISTANT (landing page)
   A lightweight, rule-based assistant for visitors. It answers
   common questions from the knowledge base below and always
   offers a hand-off to a human on WhatsApp. It is NOT an AI
   model: it only knows what is written in KB. To make it
   smarter later, replace `answer()` with a call to your backend.
   Reads the landing page's CSS variables, so it must render
   inside the .doravo-landing wrapper.

   Redesign notes (look stays with Landing.jsx's dv-* styles):
     - keywords now match at the START of a word, so "latest" no longer
       answers about exams ("test"), "feedback" about fees ("fee"), or
       "country" with the demo answer ("try");
     - Escape closes the panel, focus goes to the question box on open and
       back to the round button on close;
     - text "×" glyphs replaced by a drawn close icon (crisper, same size
       everywhere);
     - the panel is a non-modal companion (aria-modal="false"), not a popup
       over the page: there is no backdrop and the page stays usable.
========================================================= */

const KB = [
  {
    keys: ["what is", "doravo", "about", "platform", "software", "system"],
    answer:
      "Doravo Core is a school management system with online exams built in, made by Doravo in Kenya. It covers admissions, records, online and offline exams, report cards, fees with M-Pesa, attendance, boarding and an LMS in one platform.",
  },
  {
    keys: ["exam", "assessment", "e-exam", "test", "marking", "marks"],
    answer:
      "Teachers set timed e-assessments and main exams; each exam token locks to one device. Multiple choice is auto-marked and written answers are shared out to teachers, with optional AI suggestions. With Secure Offline Exams, papers can even be sat with the internet off. See /features/online-exams.",
  },
  {
    keys: ["fee", "fees", "payment", "invoice", "receipt", "wallet", "billing", "credit"],
    answer:
      "Fees follow your own fee structures. Students pay by M-Pesa (STK push or paybill with the admission number), card through Pesapal, or bank (Equity, KCB, Co-op). Each payment is matched to the student and a receipt is issued once it is confirmed. See /features/school-fees.",
  },
  {
    keys: ["attendance", "register"],
    answer:
      "Teachers keep class registers, or students check in by scanning a QR code with a rotating 4-digit passcode. A location check is optional. Everything rolls up into attendance reports.",
  },
  {
    keys: ["gate", "visitor", "meal", "kitchen", "leave", "administration", "operations"],
    answer:
      "Boarding covers leave-out requests and approvals, gate passes scanned out and back in, and single-use daily meal codes checked by the kitchen.",
  },
  {
    keys: ["teacher", "student", "parent", "portal", "role"],
    answer:
      "Administrators, teachers and students each get their own portal. Parents receive notices and results links by SMS, WhatsApp or email, and can follow learning through the LMS guardian view.",
  },
  {
    keys: ["brand", "logo", "campus", "group", "multi"],
    answer:
      "Your logo, colours and report cards appear across your login screen, portals and printed documents. School groups get a dedicated workspace per campus on one platform.",
  },
  {
    keys: ["price", "pricing", "cost", "how much", "quote", "plan", "subscription"],
    answer:
      "There are three plans: Basic, Standard and Premium (see /plans), and modules can be added one at a time. Prices depend on your school, so message us on WhatsApp for a quote.",
  },
  {
    keys: ["demo", "trial", "try", "book", "contact", "talk", "call", "whatsapp", "email", "reach"],
    answer: `The fastest way to get a demo is WhatsApp on ${SITE.whatsappDisplay}. You can also email ${SITE.email}.`,
  },
  {
    keys: ["offline", "internet", "network", "seb", "safe exam"],
    answer:
      "With Secure Offline Exams, papers download over the school Wi-Fi and are sat with the internet off under an invigilator, then synced after the last paper. Safe Exam Browser is supported. See /features/offline-exams.",
  },
  {
    keys: ["report card", "report", "results", "transcript", "grading", "knec"],
    answer:
      "Report cards are generated from the marks on one A4 page, with transcripts and 16 exam reports. Grading starts with KNEC-style bands and can be changed. Results links can be sent by SMS or WhatsApp.",
  },
  {
    keys: ["lms", "course", "lesson", "assignment", "quiz", "learning"],
    answer:
      "The LMS has courses, lessons, assignments, quizzes, a gradebook, planner and announcements, with offline use and a guardian view on higher tiers. See /features/lms.",
  },
  {
    keys: ["mpesa", "m-pesa", "paybill", "stk", "bank"],
    answer:
      "M-Pesa works by STK push from the student portal or paybill with the admission number as the account. Equity, KCB and Co-op Bank notifications and cards through Pesapal are supported too.",
  },
  {
    keys: ["login", "sign in", "log in", "account"],
    answer: "Use the Sign In button at the top of the page to log in to your school's portal.",
  },
];

const FALLBACK =
  "I'm not sure about that one. Our team can answer it directly on WhatsApp, just tap the green button below.";

const SUGGESTIONS = [
  "What is Doravo Core?",
  "How do e-exams work?",
  "How do fees work?",
  "Request a demo",
];

// A keyword counts when it starts a word: "fee" matches "fee", "fees", "fee-structure",
// but not "coffee"; "try" no longer matches "country". A few common words that merely
// START with a keyword are excluded explicitly.
const escapeRe = (k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const NOT = ["feedback", "feed", "testimonial", "testimonials", "planet", "bookmark", "recall", "registry"];
const NOT_RE = new RegExp(`\\b(${NOT.join("|")})\\b`, "gi");
const hasKey = (text, key) => new RegExp(`(^|[^a-z0-9])${escapeRe(key)}`, "i").test(text);

const answer = (q) => {
  const t = q.toLowerCase().replace(NOT_RE, " ");
  let best = null;
  let bestScore = 0;
  for (const item of KB) {
    const score = item.keys.reduce((n, k) => (hasKey(t, k) ? n + 1 : n), 0);
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best ? best.answer : FALLBACK;
};

const CloseIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);

const WaIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.700 6.700 0 0 1-3.300-2.900c-.2-.4.2-.4.7-1.300.1-.2 0-.3 0-.4l-.8-1.800c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.200 5.200 5.200 0 0 0 1.100 2.800 11.900 11.900 0 0 0 4.600 4c1.700.7 2.400.8 3.200.7a2.700 2.700 0 0 0 1.800-1.300 2.200 2.200 0 0 0 .2-1.300c-.1-.1-.3-.2-.5-.3z" />
  </svg>
);

export { WaIcon };

const SR_ONLY = { position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0 };

export default function ChatAssistant() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [msgs, setMsgs] = useState([
    { from: "bot", text: `Hi! I'm the ${SITE.name} assistant. Ask me a question or pick a suggestion.` },
  ]);
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const fabRef = useRef(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, open]);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
      const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
      window.addEventListener("keydown", onKey);
      wasOpen.current = true;
      return () => window.removeEventListener("keydown", onKey);
    }
    if (wasOpen.current) fabRef.current?.focus();
    return undefined;
  }, [open]);

  const send = (text) => {
    const q = (text ?? input).trim();
    if (!q) return;
    setMsgs((m) => [...m, { from: "me", text: q }, { from: "bot", text: answer(q) }]);
    setInput("");
  };

  return (
    <>
      {open && (
        <div className="dv-chat" role="dialog" aria-modal="false" aria-label={`${SITE.name} assistant`}>
          <div className="dv-chat-head">
            <strong>{SITE.name} Assistant</strong>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close chat"><CloseIcon /></button>
          </div>
          <div className="dv-chat-body" aria-live="polite">
            {msgs.map((m, i) => (
              <div key={i} className={`dv-msg ${m.from}`}>
                <span className="sr-only" style={SR_ONLY}>{m.from === "me" ? "You: " : "Assistant: "}</span>
                {m.text}
              </div>
            ))}
            {msgs.length === 1 && (
              <div className="dv-chips">
                {SUGGESTIONS.map((s) => (
                  <button type="button" key={s} onClick={() => send(s)}>{s}</button>
                ))}
              </div>
            )}
            <div ref={endRef} />
          </div>
          <a className="dv-chat-wa" href={waLink()} target="_blank" rel="noopener noreferrer">
            <WaIcon /> Chat with a human on WhatsApp
          </a>
          <form
            className="dv-chat-input"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <input
              ref={inputRef}
              value={input}
              maxLength={300}
              autoComplete="off"
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type your question…"
              aria-label="Your question"
            />
            <button type="submit" disabled={!input.trim()}>Send</button>
          </form>
        </div>
      )}
      <button
        ref={fabRef}
        type="button"
        className="dv-chat-fab"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close assistant" : "Open assistant"}
        aria-expanded={open}
      >
        {open ? (
          <CloseIcon size={22} />
        ) : (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M4 5h16v11H9l-5 4z" />
          </svg>
        )}
      </button>
    </>
  );
}

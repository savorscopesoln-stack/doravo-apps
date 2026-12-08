import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ChatAssistant, { WaIcon } from "../components/ChatAssistant";
import { SITE } from "../config/site";
import Preview from "../components/LandingPreviews";
import { Icon, HeroBackdrop, HeroVisual, Swoosh } from "../components/LandingFx";
import { SiteHeader, SiteFooter, CtaBand, FaqList, SignIn, StatNumber } from "../components/LandingChrome";
import { WA_URL, usePublicPage } from "../components/landingPage";
import {
  PROOF, PROOF_LINE, DEFINITION, FACTS, STATS, FEATURE_INDEX, CORE_ITEMS, SPOT_STEPS, KENYA, COMPARE,
  ROLES, TRUST, HOW, PLANS, PLAN_NOTE, FAQ_GROUPS, TITLE, DESC, buildJsonLd, PHONE_APP,
  APP_DOWNLOADS, APP_VERSION, APPS_INTRO, APPS_NOTE, USER_MANUAL,
} from "../config/landingContent";
import { fetchAppRelease } from "../utils/appUpdate";

/* =========================================================
   LANDING (v4)
   v2/v3 kept: every claim maps to a real module; answer-first copy and
   complete structured data for SEO + AEO (Google AI Overviews, ChatGPT,
   Perplexity, Claude); the Doravo poster look (cream + maroon wave, gold
   swooshes, student cut-out, scroll reveals); motion off for reduced motion.
   v4: section headings phrased as the questions people ask, every module
   links to its own crawlable page (/features/<slug>), Kenya-specific
   section, comparison table, plans, grouped FAQ, shared header/footer
   (LandingChrome.jsx) and a prerendered HTML snapshot for each page.
   Content lives in config/landingContent.js and config/featurePages.js.
========================================================= */

const STEP_ICONS = ["pen", "phoneLock", "wifiOff", "users", "chart"];
const ROLE_ICONS = ["building", "board", "fileCheck", "money", "user"];
const TRUST_ICONS = ["shield", "finger", "phoneLock", "lock", "clock", "save"];
const KENYA_ICONS = ["money", "wallet", "award", "cap", "chat", "wifiOff"];
const HOW_ICONS = ["chat", "play", "rocket"];
const APP_ICONS = ["phoneLock", "wifiOff", "save", "clock", "finger", "shield"];
const TICKER = FEATURE_INDEX.map((f) => f.name).concat(["Phone app", "Report cards", "M-Pesa", "Transcripts", "Invigilation", "QR check-in"]);
const BRAND_SWATCHES = ["#7A1B36", "#1E3A8A", "#0F766E", "#6D28D9"];
const META = { title: TITLE, desc: DESC, path: "/", jsonld: buildJsonLd() };
const slugId = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export default function Landing() {
  const [view, setView] = useState("exam");
  // 1.3.0: the download cards show the versions on GitHub right now (APP_VERSION until it answers, or if it can't)
  const [release, setRelease] = useState(null);
  useEffect(() => {
    let live = true;
    fetchAppRelease().then((r) => { if (live && r) setRelease(r); });
    return () => { live = false; };
  }, []);
  const rootRef = useRef(null);
  usePublicPage(rootRef, META);

  return (
    <div className="doravo-landing" ref={rootRef}>
      <SiteHeader />

      <main id="main">
        {/* ============ HERO ============ */}
        <section className="hero" id="top" aria-labelledby="hero-title">
          <HeroBackdrop />
          <div className="wrap hero-grid">
            <div className="hero-text">
              <p className="eyebrow"><span className="dot" aria-hidden="true" />Made in Kenya · Smart. Secure. Scalable.</p>
              <h1 id="hero-title">School management system <span className="gold">with online exams built in.</span></h1>
              <span className="hero-rule" aria-hidden="true" />
              <p className="lede">
                Doravo Core runs admissions, exams, report cards, fees with M-Pesa, attendance, boarding and
                learning in one platform for Kenyan schools and colleges, so your staff stop juggling
                spreadsheets and paper.
              </p>
              <div className="hero-ctas">
                <a className="btn btn-maroon btn-xl btn-pulse" href={WA_URL} target="_blank" rel="noopener noreferrer"><WaIcon /> Request a demo</a>
                <SignIn className="btn btn-line btn-xl">Sign in to your school</SignIn>
              </div>
              <div className="hero-proof">
                <span>Tried successfully at</span>
                <ul aria-label="Institutions where Doravo Core has been tried">
                  {PROOF.map((n) => (<li key={n}><Icon name="check" size={13} stroke={3} />{n}</li>))}
                </ul>
              </div>
            </div>
            <HeroVisual proof={PROOF} />
          </div>
        </section>

        {/* Module ticker (decorative; the same list is in #modules and JSON-LD) */}
        <div className="ticker" aria-hidden="true">
          <div className="ticker-track">
            {[0, 1].map((k) => (
              <div className="ticker-set" key={k}>
                {TICKER.map((t) => (<span key={`${k}-${t}`}>{t}<i /></span>))}
              </div>
            ))}
          </div>
        </div>

        {/* ============ NUMBERS (all countable facts about the product, no invented usage figures) ============ */}
        <section className="stats-band" aria-label="Doravo Core in numbers">
          <div className="wrap">
            <ul className="stats">
              {STATS.map(([n, label, text], i) => (
                <li key={label} data-reveal="" style={{ "--d": `${i * 0.08}s` }}>
                  <b><StatNumber value={n} /></b>
                  <span>{label}</span>
                  <small>{text}</small>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ============ ANSWER-FIRST OVERVIEW (the passage AI engines and featured snippets lift) ============ */}
        <section id="overview" aria-labelledby="answer-title">
          <div className="wrap answer">
            <div data-reveal="">
              <p className="kicker">Overview</p>
              <h2 id="answer-title">What is Doravo Core?</h2>
              <p className="def" id="answer-def">{DEFINITION}</p>
              <p>It replaces separate tools for records, exams, registers and fee books with one system that every role signs in to, from the principal's office to the student's phone.</p>
            </div>
            <dl className="facts" data-reveal="" style={{ "--d": ".12s" }}>
              {FACTS.map(([k, v], i) => (<div key={k} style={{ "--i": i }}><dt>{k}</dt><dd>{v}</dd></div>))}
            </dl>
          </div>
        </section>

        <section className="dark" id="proof" aria-labelledby="proof-title">
          <Swoosh />
          <div className="wrap proof">
            <div data-reveal="">
              <p className="kicker">Proven</p>
              <h2 id="proof-title">Tried in real colleges, and it <span className="gold">worked.</span></h2>
              <p>{PROOF_LINE}</p>
            </div>
            <ul aria-label="Institutions where Doravo Core has been tried">
              {PROOF.map((n, i) => (
                <li key={n} data-reveal="" style={{ "--d": `${0.1 + i * 0.12}s` }}>
                  <span className="seal" aria-hidden="true"><Icon name="award" size={26} /></span>
                  {n}<small><Icon name="check" size={13} stroke={3} /> Tried successfully</small>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ============ MODULES: each card links to its own page ============ */}
        <section className="alt" id="modules" aria-labelledby="mod-title">
          <div className="wrap">
            <div className="sec-head" data-reveal="">
              <p className="kicker">Features</p>
              <h2 id="mod-title">What can Doravo Core do?</h2>
              <p>Ten modules cover the work of a school or college. Switch on the ones you need; each one has its own page with the details.</p>
            </div>
            <div className="feat-grid">
              {FEATURE_INDEX.map((f, i) => (
                <Link className="feat" key={f.slug} to={`/features/${f.slug}`} data-wide={i === 0 || (i === FEATURE_INDEX.length - 1 && FEATURE_INDEX.length % 3 === 1) ? "" : undefined} data-reveal="" style={{ "--d": `${(i % 3) * 0.08}s` }}>
                  <span className="ico sm" aria-hidden="true"><Icon name={f.icon} size={20} /></span>
                  <h3>{f.name}</h3>
                  <p>{f.short}</p>
                  <ul aria-label={`${f.name} includes`}>{f.chips.map((c) => <li key={c}>{c}</li>)}</ul>
                  <span className="more">Explore {f.name.toLowerCase()} <Icon name="arrow" size={16} stroke={2.2} /></span>
                </Link>
              ))}
            </div>
            <div className="core-strip" data-reveal="">
              <h3>Always included</h3>
              <ul>{CORE_ITEMS.map((c) => <li key={c}><Icon name="check" size={14} stroke={2.6} />{c}</li>)}</ul>
            </div>
          </div>
        </section>

        {/* ============ E-ASSESSMENT SPOTLIGHT ============ */}
        <section id="e-assessments" aria-labelledby="exam-title">
          <div className="wrap">
            <div className="sec-head" data-reveal="">
              <p className="kicker">Online and offline exams</p>
              <h2 id="exam-title">How do online exams work in Doravo Core?</h2>
              <p>Run timed exams online, or offline in the exam room, without losing control of how they are sat or marked.</p>
            </div>
            <div className="spot">
              <ol className="steps" data-reveal="">
                {SPOT_STEPS.map(([t, c], i) => (
                  <li key={t} style={{ "--i": i }}>
                    <span className="n" aria-hidden="true"><Icon name={STEP_ICONS[i] || "check"} size={18} /></span>
                    <div><h3><span className="step-no">Step {i + 1}</span>{t}</h3><p>{c}</p></div>
                  </li>
                ))}
              </ol>
              <div className="spot-preview" data-reveal="" style={{ "--d": ".15s" }}>
                <div className="switch" role="tablist" aria-label="Assessment views">
                  <button type="button" role="tab" aria-selected={view === "exam"} onClick={() => setView("exam")}>Student view</button>
                  <button type="button" role="tab" aria-selected={view === "marking"} onClick={() => setView("marking")}>Marking view</button>
                </div>
                <div className="shell">
                  <div className="shell-bar" aria-hidden="true"><i /><i /><i /><span>doravocore.co.ke</span></div>
                  <Preview name={view} key={view} />
                </div>
                <div className="spot-links">
                  <Link className="btn btn-line btn-sm" to="/features/online-exams">Online exams <Icon name="arrow" size={16} stroke={2.2} /></Link>
                  <Link className="btn btn-line btn-sm" to="/features/offline-exams">Offline exams <Icon name="arrow" size={16} stroke={2.2} /></Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ KENYA ============ */}
        <section className="alt" id="kenya" aria-labelledby="kenya-title">
          <div className="wrap">
            <div className="sec-head" data-reveal="">
              <p className="kicker">Built for Kenya</p>
              <h2 id="kenya-title">Made for how Kenyan schools and colleges work.</h2>
              <p>M-Pesa, Kenyan banks, KNEC-style grading and teaching practice are part of the product, not add-ons bolted on later.</p>
            </div>
            <div className="cards">
              {KENYA.map(([t, c], i) => (
                <article className="card" key={t} data-reveal="" style={{ "--d": `${(i % 3) * 0.08}s` }}>
                  <span className="ico sm" aria-hidden="true"><Icon name={KENYA_ICONS[i] || "check"} size={20} /></span>
                  <h3>{t}</h3><p>{c}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ============ COMPARISON (tables are easy for answer engines to quote) ============ */}
        <section id="compare" aria-labelledby="compare-title">
          <div className="wrap">
            <div className="sec-head" data-reveal="">
              <p className="kicker">Why switch</p>
              <h2 id="compare-title">How is Doravo Core different from paper and spreadsheets?</h2>
              <p>The same school jobs, done once in one system instead of again in every office.</p>
            </div>
            <div className="table-wrap" data-reveal="">
              <table className="compare" data-no-export="">
                <caption className="sr-only">{COMPARE.caption}</caption>
                <thead><tr>{COMPARE.cols.map((c, i) => <th key={c} scope="col" className={i === 2 ? "us" : undefined}>{c}</th>)}</tr></thead>
                <tbody>
                  {COMPARE.rows.map(([task, old, ours]) => (
                    <tr key={task}><th scope="row">{task}</th><td data-label={COMPARE.cols[1]}>{old}</td><td className="us" data-label={COMPARE.cols[2]}><Icon name="check" size={15} stroke={2.6} />{ours}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="alt" id="roles" aria-labelledby="roles-title">
          <div className="wrap">
            <div className="sec-head" data-reveal="">
              <p className="kicker">Who it is for</p>
              <h2 id="roles-title">A portal for each person at your school.</h2>
              <p>The same platform, presented around what each role needs to do.</p>
            </div>
            <div className="cards">
              {ROLES.map(([t, c], i) => (
                <article className="card" key={t} data-reveal="" style={{ "--d": `${i * 0.08}s` }}>
                  <span className="ico sm" aria-hidden="true"><Icon name={ROLE_ICONS[i] || "user"} size={20} /></span>
                  <h3>{t}</h3><p>{c}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ============ PHONE APP (update 8): installable web app for students and teachers ============ */}
        <section id="phone-app" aria-labelledby="app-title">
          <div className="wrap papp">
            <div>
              <div className="sec-head" data-reveal="" style={{ marginBottom: 20 }}>
                <p className="kicker">On every phone</p>
                <h2 id="app-title">Is there a Doravo Core app for students and teachers?</h2>
              </div>
              <p className="def" id="app-def" data-reveal="">{PHONE_APP.answer}</p>
              <ul className="papp-list">
                {PHONE_APP.features.map(([t, c], i) => (
                  <li key={t} data-reveal="" style={{ "--d": `${(i % 2) * 0.08}s` }}>
                    <span className="ico sm" aria-hidden="true"><Icon name={APP_ICONS[i] || "check"} size={20} /></span>
                    <div><h3>{t}</h3><p>{c}</p></div>
                  </li>
                ))}
              </ul>
              <ol className="papp-steps" data-reveal="" aria-label="How to install the Doravo app">
                {PHONE_APP.steps.map(([k, v]) => <li key={k}><b>{k}:</b> {v}</li>)}
              </ol>
            </div>
            <div className="phone-stage" data-reveal="" style={{ "--d": ".12s" }}>
              <div className="phone" role="img" aria-label="Illustration of the Doravo app on a phone with no internet, still showing today's timetable, a notification and the fee balance">
                <div className="phone-screen" aria-hidden="true">
                  <div className="phone-bar"><span>07:42</span><span>No signal</span></div>
                  <div className="phone-off"><Icon name="wifiOff" size={14} /><span><b>You're offline.</b> Showing what was saved on this phone. Last updated today, 06:58.</span></div>
                  <div className="phone-head"><img src="/assets/favicon-192.png" alt="" width="28" height="28" /><strong>Good morning, Mary</strong></div>
                  <div className="phone-card">
                    <h4>Today</h4>
                    <div className="phone-row"><span>Mathematics</span><span>08:00 · Rm 4</span></div>
                    <div className="phone-row"><span>English</span><span>09:20 · Rm 4</span></div>
                    <div className="phone-row"><span>Chemistry</span><span>10:40 · Lab 2</span></div>
                  </div>
                  <div className="phone-card">
                    <h4>Notifications</h4>
                    <div className="phone-row"><span>Term 3 results released</span><span>Yesterday</span></div>
                    <div className="phone-row"><span>Leave approved</span><span><span className="phone-chip">Approved</span></span></div>
                  </div>
                  <div className="phone-card">
                    <h4>Fee balance</h4>
                    <div className="phone-money">KES 8,500</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ DOWNLOAD THE APPS (update 25): Android app and Windows installer / portable ============ */}
        <section className="alt" id="download" aria-labelledby="dl-title">
          <div className="wrap">
            <div className="sec-head" data-reveal="">
              <p className="kicker">Download the apps</p>
              <h2 id="dl-title">How do I download and install the Doravo Core app?</h2>
              <p>{APPS_INTRO}</p>
            </div>
            <div className="dl-grid">
              {APP_DOWNLOADS.map((d, i) => (
                <article className="card dl-card" key={d.id} id={`download-${d.id}`} data-reveal="" style={{ "--d": `${i * 0.08}s` }} aria-labelledby={`dl-${d.id}`}>
                  <div className="dl-top">
                    <span className="ico sm" aria-hidden="true"><Icon name={d.icon} size={20} /></span>
                    <div><p className="dl-plat">{d.platform}</p><h3 id={`dl-${d.id}`}>{d.title}</h3></div>
                  </div>
                  <p className="dl-meta" title={release ? "The newest version on GitHub" : undefined}>
                    Version {(release && release.apps[d.id] && release.apps[d.id].version) || APP_VERSION} · {(release && release.apps[d.id] && release.apps[d.id].size) || d.size} · <span>{d.needs}</span>
                  </p>
                  <a className="btn btn-maroon" href={d.href} {...(d.href.startsWith("/") ? { download: d.file } : { rel: "noopener" })}>
                    <Icon name="download" size={19} /> {d.button}
                  </a>
                  {d.mirror ? <p className="dl-alt">Not starting? <a href={d.mirror} rel="noopener">Download it from Google Drive</a>.</p> : null}
                  <ol className="dl-steps" aria-label={`How to install ${d.title}`}>
                    {d.steps.map((t) => <li key={t}>{t}</li>)}
                  </ol>
                </article>
              ))}
            </div>
            <p className="dl-note" data-reveal=""><Icon name="phoneLock" size={18} /><span>{APPS_NOTE}</span></p>
            <p className="dl-note" data-reveal="" id="user-manual"><Icon name="book" size={18} /><span>{USER_MANUAL.text} <a href={USER_MANUAL.href} download={USER_MANUAL.file}><b>Download the user manual (PDF, {USER_MANUAL.edition})</b></a>.</span></p>
          </div>
        </section>

        <section id="branding" aria-labelledby="brand-title">
          <div className="wrap ident">
            <div data-reveal="">
              <p className="kicker">Your identity</p>
              <h2 id="brand-title">Your school, with your own identity.</h2>
              <p>Your logo, colours and report cards appear across your login screen, portals and printed documents, so Doravo Core looks and feels like your school.</p>
              <p>School groups get a dedicated workspace per campus, each with its own identity, running on one platform underneath.</p>
            </div>
            <div className="mock-stage" data-reveal="" style={{ "--d": ".15s" }}>
              <div className="mock" role="img" aria-label="Illustration of a school-branded login screen">
                <div className="row"><span className="mlogo" />Login · your school name</div>
                <div className="slot">Your logo and colours</div>
                <i style={{ width: "60%" }} /><i style={{ width: "80%" }} /><i style={{ width: "40%" }} />
                <span className="mbtn" />
                <div className="swatches" aria-hidden="true">
                  {BRAND_SWATCHES.map((c, i) => (<b key={c} style={{ "--c": c, "--i": i }} />))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="dark" id="security" aria-labelledby="sec-title">
          <Swoosh />
          <div className="wrap">
            <div className="sec-head" data-reveal="">
              <p className="kicker">Security</p>
              <h2 id="sec-title">Is Doravo Core secure?</h2>
              <p>What the platform does today to keep school, exam and fee data under your control.</p>
            </div>
            <div className="cards">
              {TRUST.map(([t, c], i) => (
                <article className="card" key={t} data-reveal="" style={{ "--d": `${(i % 3) * 0.1}s` }}>
                  <span className="ico sm gold" aria-hidden="true"><Icon name={TRUST_ICONS[i] || "shield"} size={20} /></span>
                  <h3>{t}</h3><p>{c}</p>
                </article>
              ))}
            </div>
            <p className="note" data-reveal="">We describe only capabilities the platform has today and do not list certifications we have not earned. Ask about hosting and data handling during your demo.</p>
          </div>
        </section>

        {/* ============ PLANS ============ */}
        <section id="plans" aria-labelledby="plans-title">
          <div className="wrap">
            <div className="sec-head" data-reveal="">
              <p className="kicker">Plans</p>
              <h2 id="plans-title">Which Doravo Core plan fits your school?</h2>
              <p>{PLAN_NOTE}</p>
            </div>
            <div className="plans">
              {PLANS.map((p, i) => (
                <article className={`plan ${p.featured ? "featured" : ""}`} key={p.key} data-reveal="" style={{ "--d": `${i * 0.1}s` }}>
                  {p.featured && <span className="plan-tag">Recommended</span>}
                  <h3>{p.name}</h3>
                  <p className="plan-line">{p.tagline}</p>
                  <ul>{p.includes.map((x) => <li key={x}><Icon name="check" size={15} stroke={2.6} />{x}</li>)}</ul>
                  <p className="plan-sms">{p.sms}</p>
                </article>
              ))}
            </div>
            <p className="plans-more" data-reveal=""><Link className="btn btn-line" to="/plans">Compare plans in detail <Icon name="arrow" size={16} stroke={2.2} /></Link></p>
          </div>
        </section>

        <section className="alt" id="how-it-works" aria-labelledby="how-title">
          <div className="wrap">
            <div className="sec-head" data-reveal="">
              <p className="kicker">Getting started</p>
              <h2 id="how-title">How do we get started with Doravo Core?</h2>
              <p>Three steps, from first message to a live school.</p>
            </div>
            <ol className="how" data-reveal="">
              {HOW.map(([t, c], i) => (
                <li key={t} style={{ "--i": i }}>
                  <span className="how-ico" aria-hidden="true"><Icon name={HOW_ICONS[i] || "check"} size={22} /></span>
                  <h3>{t}</h3><p>{c}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="faq" aria-labelledby="faq-title">
          <div className="wrap">
            <div className="sec-head center" data-reveal="">
              <p className="kicker">FAQ</p>
              <h2 id="faq-title">Frequently asked questions about Doravo Core.</h2>
              <p>Direct answers about the platform, exams, fees and getting started.</p>
            </div>
            <div className="faq-groups">
              {FAQ_GROUPS.map(([group, items], gi) => (
                <div className="faq-group" key={group} data-reveal="">
                  <h3 id={`faq-${slugId(group)}`}>{group}</h3>
                  <FaqList items={items} openFirst={gi === 0} />
                </div>
              ))}
            </div>
            <p className="faq-more" data-reveal="">Still have a question? <a href={WA_URL} target="_blank" rel="noopener noreferrer">Ask us on WhatsApp</a> or email <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.</p>
          </div>
        </section>

        <CtaBand />
      </main>

      <SiteFooter />

      <a className="wa-float" href={WA_URL} target="_blank" rel="noopener noreferrer" aria-label="Request a demo on WhatsApp"><WaIcon /></a>
      <ChatAssistant />
    </div>
  );
}

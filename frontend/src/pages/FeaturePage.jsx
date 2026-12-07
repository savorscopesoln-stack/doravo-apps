import React, { useRef } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import ChatAssistant, { WaIcon } from "../components/ChatAssistant";
import Preview from "../components/LandingPreviews";
import { Icon } from "../components/LandingFx";
import { SiteHeader, SiteFooter, CtaBand, FaqList, SignIn } from "../components/LandingChrome";
import { WA_URL, usePublicPage } from "../components/landingPage";
import { getFeature, FEATURE_PAGES, PLANS_PAGE, buildPageJsonLd } from "../config/featurePages";
import { PLAN_MATRIX, PLAN_NOTE, PROOF } from "../config/landingContent";

/* =========================================================
   FEATURE PAGE (/features/<slug>) and PLANS PAGE (/plans)
   One crawlable page per module so each can rank for its own
   searches ("online exam system Kenya", "school fees M-Pesa"...)
   and answer engines get one focused, answer-first page per topic.
   Same look as the home page; content in config/featurePages.js.
========================================================= */

function PageBody({ page }) {
  const rootRef = useRef(null);
  usePublicPage(rootRef, { title: page.title, desc: page.desc, path: page.path, jsonld: buildPageJsonLd(page) });
  const related = (page.related || []).map(getFeature).filter(Boolean);
  const isPlans = !!page.plans;

  return (
    <div className="doravo-landing" ref={rootRef}>
      <SiteHeader />
      <main id="main">
        {/* ============ PAGE HERO ============ */}
        <section className="phero" aria-labelledby="page-title">
          <div className="phero-bg" aria-hidden="true"><i className="glow glow-a" /><i className="grid-lines" /></div>
          <div className="wrap">
            <nav className="crumbs" aria-label="Breadcrumb">
              <ol><li><Link to="/">Home</Link></li><li aria-current="page">{page.name}</li></ol>
            </nav>
            <div className={`phero-grid ${page.preview ? "" : "solo"}`}>
              <div className="phero-text">
                <p className="kicker">{page.kicker}</p>
                <h1 id="page-title">{page.h1}</h1>
                <p className="lede">{page.lede}</p>
                <div className="hero-ctas">
                  <a className="btn btn-maroon btn-pulse" href={WA_URL} target="_blank" rel="noopener noreferrer"><WaIcon /> {isPlans ? "Ask for a quote" : "Request a demo"}</a>
                  <SignIn className="btn btn-line">Sign in to your school</SignIn>
                </div>
                <p className="phero-proof"><Icon name="check" size={14} stroke={3} /> Tried successfully at {PROOF.join(", ")}</p>
              </div>
              {page.preview && (
                <div className="phero-preview">
                  <div className="shell">
                    <div className="shell-bar" aria-hidden="true"><i /><i /><i /><span>doravocore.co.ke</span></div>
                    <Preview name={page.preview} />
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ============ ANSWER FIRST ============ */}
        <section id="overview" aria-labelledby="answer-title">
          <div className="wrap answer">
            <div data-reveal="">
              <h2 id="answer-title">{page.question}</h2>
              <p className="def" id="answer-def">{page.answer}</p>
            </div>
            {page.facts && (
              <dl className="facts" data-reveal="" style={{ "--d": ".12s" }}>
                {page.facts.map(([k, v], i) => (<div key={k} style={{ "--i": i }}><dt>{k}</dt><dd>{v}</dd></div>))}
              </dl>
            )}
          </div>
        </section>

        {/* ============ HIGHLIGHTS ============ */}
        {page.highlights && (
          <section className="alt" id="features" aria-labelledby="feat-title">
            <div className="wrap">
              <div className="sec-head" data-reveal="">
                <h2 id="feat-title">What you get with {page.name.toLowerCase()}</h2>
              </div>
              <div className="cards">
                {page.highlights.map(([t, c, icon], i) => (
                  <article className="card" key={t} data-reveal="" style={{ "--d": `${(i % 3) * 0.08}s` }}>
                    <span className="ico sm" aria-hidden="true"><Icon name={icon || "check"} size={20} /></span>
                    <h3>{t}</h3><p>{c}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ============ HOW IT WORKS ============ */}
        {page.steps && (
          <section id="how-it-works" aria-labelledby="steps-title">
            <div className="wrap">
              <div className="sec-head" data-reveal="">
                <h2 id="steps-title">How it works</h2>
              </div>
              <ol className="how how-4" data-reveal="">
                {page.steps.map(([t, c], i) => (
                  <li key={t} style={{ "--i": i }}>
                    <span className="how-ico" aria-hidden="true"><b>{i + 1}</b></span>
                    <h3>{t}</h3><p>{c}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        )}

        {/* ============ PLANS ============ */}
        {isPlans && (
          <>
            <section className="alt" id="plans" aria-labelledby="plans-title">
              <div className="wrap">
                <div className="sec-head" data-reveal="">
                  <h2 id="plans-title">The three plans</h2>
                  <p>{PLAN_NOTE}</p>
                </div>
                <div className="plans">
                  {page.plans.map((p, i) => (
                    <article className={`plan ${p.featured ? "featured" : ""}`} key={p.key} data-reveal="" style={{ "--d": `${i * 0.1}s` }}>
                      {p.featured && <span className="plan-tag">Recommended</span>}
                      <h3>{p.name}</h3>
                      <p className="plan-line">{p.tagline}</p>
                      <ul>{p.includes.map((x) => <li key={x}><Icon name="check" size={15} stroke={2.6} />{x}</li>)}</ul>
                      <p className="plan-sms">{p.sms}</p>
                      <a className="btn btn-line btn-sm" href={WA_URL} target="_blank" rel="noopener noreferrer">Ask for a {p.name} quote</a>
                    </article>
                  ))}
                </div>
              </div>
            </section>
            <section id="compare" aria-labelledby="matrix-title">
              <div className="wrap">
                <div className="sec-head" data-reveal="">
                  <h2 id="matrix-title">Compare plans module by module</h2>
                </div>
                <div className="table-wrap" data-reveal="">
                  <table className="compare matrix" data-no-export="">
                    <caption className="sr-only">{PLAN_MATRIX.caption}</caption>
                    <thead><tr>{PLAN_MATRIX.cols.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
                    <tbody>
                      {PLAN_MATRIX.rows.map(([label, ...cells]) => (
                        <tr key={label}>
                          <th scope="row">{label}</th>
                          {cells.map((v, i) => (
                            <td key={i} className="c">
                              {v === 1 ? <><Icon name="check" size={17} stroke={2.6} className="yes" /><span className="sr-only">Included</span></>
                                : v === 0 ? <><span aria-hidden="true" className="no">–</span><span className="sr-only">Not included</span></> : v}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </>
        )}

        {/* ============ FAQ ============ */}
        <section className="alt" id="faq" aria-labelledby="faq-title">
          <div className="wrap">
            <div className="sec-head center" data-reveal="">
              <h2 id="faq-title">{isPlans ? "Questions about plans and pricing" : `Questions about ${page.name.toLowerCase()}`}</h2>
            </div>
            <div data-reveal=""><FaqList items={page.faqs} /></div>
          </div>
        </section>

        {/* ============ RELATED (internal links) ============ */}
        <section id="related" aria-labelledby="rel-title">
          <div className="wrap">
            <div className="sec-head" data-reveal="">
              <h2 id="rel-title">{isPlans ? "Explore the modules" : "Related features"}</h2>
            </div>
            <div className="feat-grid">
              {(isPlans ? FEATURE_PAGES.slice(0, 6) : related).map((f, i) => (
                <Link className="feat" key={f.slug} to={f.path} data-reveal="" style={{ "--d": `${(i % 3) * 0.08}s` }}>
                  <span className="ico sm" aria-hidden="true"><Icon name={f.icon} size={20} /></span>
                  <h3>{f.name}</h3>
                  <p>{f.short}</p>
                  <span className="more">Explore {f.name.toLowerCase()} <Icon name="arrow" size={16} stroke={2.2} /></span>
                </Link>
              ))}
            </div>
            <p className="plans-more" data-reveal=""><Link className="btn btn-line" to="/#modules">See all features <Icon name="arrow" size={16} stroke={2.2} /></Link></p>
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

/* /features/:slug (slug prop is used by the prerender, which has no router params). */
export default function FeaturePage({ slug: slugProp }) {
  const params = useParams();
  const page = getFeature(slugProp || params.slug);
  if (!page) return <Navigate to="/" replace />;
  return <PageBody page={page} key={page.slug} />;
}

export function PlansPage() {
  return <PageBody page={PLANS_PAGE} />;
}

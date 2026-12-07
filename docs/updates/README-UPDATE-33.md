# Update 33 — Doravo Contributors Marketplace

Teachers sell exam papers, assignments and question sets (with marking schemes) to schools.
Doravo verifies every contributor, reviews every item before it goes on sale, collects the
money on its own M-Pesa paybill and pays contributors monthly.

## Decisions built in
| | |
|---|---|
| Sellers | Doravo teachers (Teacher portal › Marketplace › Sell your papers) and independent teachers (public sign-up at `/contribute`), verified by TSC number / national ID |
| Payment | M-Pesa STK push to **Doravo's** Daraja paybill (account `DCM<orderId>`) |
| Split | 70% contributor / 30% Doravo (setting `commissionPct`) |
| Hold & payout | each sale held 7 days (refund window); monthly payout by Doravo Finance when the balance is at least KSh 500 |
| Quality | Doravo Finance moderates every item and every correction; schools rate (1–5) and report items |
| Licence | one payment = the whole school, for good, with free corrections; every page stamped *Licensed to <school> · DCL-…* |

## Who sees what
- **School office** (admin, module_admin, sub-admins with the `Marketplace` page): `/marketplace` — Browse, Our library, Orders, Teacher requests. Report Centre › Marketplace › *Marketplace purchases* (PDF/Excel).
- **Teachers**: `/teacher/marketplace` — *School library & shop* (use bought papers, rate, report, ask the office to buy) and *Sell your papers* (contributor studio).
- **Independent teachers**: `/contribute` (public; own login, token in `localStorage.mkt_token`, never touches school data). Linked from the landing menu *Get started › Teachers: sell your papers*.
- **Doravo Finance**: Finance › *Contributors marketplace* — overview, review queue, contributors, items, ratings, reports, orders (manual confirm by receipt, refunds), payouts (preview, create, mark paid, export), settings, audit log.

Bought items can be downloaded (paper + scheme, PDF/Word, school letterhead), put into
**E-Assessments** (new pending, inactive assessment for a class) or the **LMS question bank**.

## Deploy checklist (Render backend)
1. Deploy the backend. The 14 `mkt_*` tables create themselves on first use (`utils/market/schema.js`) in the database named by `MARKET_DB_TENANT` (default: the default database). No migration to run by hand.
2. Set Doravo's paybill as the pseudo-school `market`:
   ```
   MPESA_ENV_MARKET=production
   MPESA_CONSUMER_KEY_MARKET=...
   MPESA_CONSUMER_SECRET_MARKET=...
   MPESA_SHORTCODE_MARKET=...
   MPESA_PASSKEY_MARKET=...
   MPESA_TYPE_MARKET=paybill
   PUBLIC_API_URL_MARKET=https://<your-render-api-host>
   ```
   (Without the `_MARKET` values the plain `MPESA_*` / `FEES_PUBLIC_API_URL` values are used.)
   `FEES_WEBHOOK_SECRET` (24+ chars) must already be set — it signs the callback URL.
3. The callback URL is built automatically: `https://<api>/api/market/hooks/stk/<token>` (Finance › Contributors marketplace › Overview shows whether M-Pesa is ready). It contains neither "mpesa" nor "safaricom", as Daraja requires.
4. Until M-Pesa is configured, schools can browse and preview but the Pay button is disabled with a note, and the Finance overview shows a warning listing the variables.

## Frontend (Vercel)
Nothing to configure. New routes: `/marketplace`, `/teacher/marketplace`, `/contribute`. Give sub-admins the
**Marketplace** page in Staff & Users to let them buy.

## Files
- Backend: `utils/market/{rules,schema,paper,service,deliver}.js`, `routes/market.js`, `routes/marketHooks.js`,
  `server.js` (mounts), `middleware/authMiddleware.js` (contributor tokens rejected on school routes),
  `controllers/eAssessment.controller.js` (exports `insertQuestionRow`), `utils/pages.js`, `tests/u33Market.test.js`.
- Frontend: `src/components/market/*`, `src/pages/market/*`, `App.jsx`, `lazyPages.js`, `moduleHubs.js`,
  `permissions.js`, `config/componentAccess.js`, `pages/teacher/TeacherLayout.jsx`, `pages/finance/FinanceDashboard.jsx`,
  `pages/ReportCentre.jsx`, `guides/guides.js`, `guides/guidesMore.js` (3 new guides), `components/LandingChrome.jsx`,
  `utils/navbarRoutes.js`, `utils/sessionHistory.js`, `components/AutoTableExport.jsx`.
- Manual: new chapter *Doravo Contributors Marketplace* (v6).

## Checks
- Backend `node tests/run-all.js`: **1858/1858** pass (15 new marketplace tests).
- Frontend: `npm run build` passes; `check:ui`, `check:imports`, guides/session/nav/cache tests pass; eslint clean on the market files.
- Not yet run against a live SQL Server or the live Daraja API — test one purchase in sandbox (`MPESA_ENV_MARKET=sandbox`) first.

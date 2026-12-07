// Landing page CSS (v3, animated). § is replaced by the page's root class.
// Motion is CSS-first; [data-reveal] items only hide once JS adds .fx-on, so the
// prerendered HTML is always fully visible. Everything is off for reduced motion.
// UI_RULES §1: no coloured accent bars on cards or section titles (removed: the top bars on
// .facts / .mod / .card and the bar above section titles; .hero-rule is now a plain spacer).
// Maroon is the app's brand maroon #8B1E2D (was #8B1E2D), same as theme-color and the dashboard.
export const LANDING_CSS = `
    @import url('https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,600;0,700;0,800;0,900;1,700;1,800;1,900&family=Manrope:wght@400;500;600;700;800&display=swap');
    @property --brand{ syntax:'<color>'; inherits:true; initial-value:#8B1E2D; }

    §{ --maroon:#8B1E2D; --maroon-2:#9B2148; --maroon-deep:#4A0E22; --ink:#161A26; --body:#2B3144; --muted:#4A5266; --paper:#F7F3EE; --cream:#FBF7F2;
      --line:rgba(22,26,38,.12); --gold:#D9A63A; --gold-2:#F7D77A; --gold-3:#B5801A; --brass:#8C6B2A;
      --ease:cubic-bezier(.16,1,.3,1); --pop:cubic-bezier(.34,1.56,.64,1);
      --head:'Montserrat','Segoe UI',system-ui,sans-serif;
      margin:0; background:#fff; color:var(--body); font:17px/1.65 'Manrope',system-ui,sans-serif; -webkit-font-smoothing:antialiased; scroll-behavior:smooth; overflow-x:clip; }
    § *{ box-sizing:border-box; }
    § h1,§ h2,§ h3,§ h4{ font-family:var(--head); font-weight:800; letter-spacing:-.02em; margin:0; color:var(--ink); }
    § p{ margin:0; } § ul,§ ol,§ dl,§ dd{ margin:0; padding:0; list-style:none; }
    § a{ color:inherit; } § img{ display:block; max-width:100%; }
    § :focus-visible{ outline:3px solid var(--maroon); outline-offset:3px; }
    § .wrap{ width:100%; max-width:1280px; margin:0 auto; padding:0 clamp(20px,4vw,64px); }
    § .skip{ position:absolute; left:-999px; top:8px; background:#fff; color:var(--ink); padding:10px 16px; border-radius:6px; z-index:100; }
    § .skip:focus{ left:8px; }
    § .gold{ background:linear-gradient(100deg,var(--gold-3) 0%,var(--gold) 20%,#FFF1C2 32%,var(--gold) 44%,var(--gold-3) 60%,var(--gold) 80%,#FFF1C2 92%,var(--gold-3) 100%);
      background-size:250% 100%; -webkit-background-clip:text; background-clip:text; -webkit-text-fill-color:transparent; color:transparent; font-style:italic;
      animation:dvlShimmer 6s linear 1.2s infinite; padding-right:.06em; }
    § .kicker{ display:inline-flex; align-items:center; gap:10px; font:800 12.5px var(--head); letter-spacing:.16em; text-transform:uppercase; color:var(--brass); margin-bottom:14px; }
    § .kicker::before{ content:""; width:28px; height:2px; background:linear-gradient(90deg,var(--maroon),var(--gold)); border-radius:2px; }

    /* ---------- header ---------- */
    § header.top{ position:sticky; top:0; z-index:50; background:rgba(255,255,255,.96); border-bottom:1px solid transparent; transition:box-shadow .3s, border-color .3s, background .3s; }
    § header.top.is-scrolled{ background:#fff; border-color:var(--line); box-shadow:0 10px 30px -18px rgba(74,14,34,.35); }
    § .nav{ display:flex; align-items:center; justify-content:space-between; gap:16px; padding:14px 0; transition:padding .3s var(--ease); }
    § header.is-scrolled .nav{ padding:10px 0; }
    § .brand{ display:flex; align-items:center; gap:10px; text-decoration:none; }
    § .brand img{ height:38px; width:auto; transition:transform .5s var(--pop); }
    § .brand:hover img{ transform:rotate(-8deg) scale(1.06); }
    § .brand span{ font:800 21px var(--head); color:var(--ink); letter-spacing:-.02em; }
    § .brand em{ font-style:italic; color:var(--maroon); }
    § .navlinks{ display:flex; gap:28px; }
    § .navlinks a{ position:relative; text-decoration:none; font-size:15.5px; font-weight:700; padding:6px 0; }
    § .navlinks a::after{ content:""; position:absolute; left:0; right:0; bottom:0; height:2px; border-radius:2px; background:linear-gradient(90deg,var(--maroon),var(--gold)); transform:scaleX(0); transform-origin:right; transition:transform .35s var(--ease); }
    § .navlinks a:hover{ color:var(--maroon); } § .navlinks a:hover::after{ transform:scaleX(1); transform-origin:left; }
    § .nav-right{ display:flex; gap:10px; align-items:center; }

    /* ---------- buttons ---------- */
    § .btn{ position:relative; overflow:hidden; display:inline-flex; align-items:center; justify-content:center; gap:9px; min-height:46px; padding:12px 22px; border-radius:999px; font-weight:800; font-size:16px; text-decoration:none; border:2px solid transparent; cursor:pointer; white-space:nowrap; transition:background .25s,transform .3s var(--ease),border-color .25s,box-shadow .3s,color .25s; }
    § .btn:hover{ transform:translateY(-2px); }
    § .btn svg{ width:19px; height:19px; flex:none; }
    § .btn-maroon{ background:var(--maroon); color:#fff; border-color:var(--maroon); } § .btn-maroon:hover{ background:var(--maroon-deep); border-color:var(--maroon-deep); box-shadow:0 10px 24px -10px rgba(139,30,45,.7); }
    § .btn-wa{ background:#25D366; color:#06260F; border-color:#25D366; } § .btn-wa:hover{ background:#1fbd5a; border-color:#1fbd5a; box-shadow:0 10px 24px -10px rgba(37,211,102,.8); }
    § .btn-line{ color:var(--maroon); border-color:rgba(139,30,45,.28); background:rgba(255,255,255,.75); } § .btn-line:hover{ border-color:var(--maroon); background:#fff; }
    § .btn-xl{ min-height:62px; padding:16px 40px; font-size:20px; letter-spacing:.2px; }
    § .btn-xl svg{ width:22px; height:22px; }
    § .btn-pulse{ animation:dvlBtnPulse 2s ease-out infinite; }
    § .btn-pulse:hover{ animation-play-state:paused; }
    @keyframes dvlBtnPulse{ 0%{ box-shadow:0 0 0 0 rgba(139,30,45,.55); transform:scale(1); } 50%{ transform:scale(1.04); } 70%{ box-shadow:0 0 0 18px rgba(139,30,45,0); } 100%{ box-shadow:0 0 0 0 rgba(139,30,45,0); transform:scale(1); } }
    § .btn-gold{ padding:8px 24px 8px 8px; color:var(--maroon-deep); font-style:italic; background:linear-gradient(180deg,#FFE7A3,var(--gold) 55%,var(--gold-3)); box-shadow:0 12px 28px -10px rgba(181,128,26,.75), inset 0 1px 0 rgba(255,255,255,.7); }
    § .btn-gold::after{ content:""; position:absolute; inset:0; background:linear-gradient(110deg,transparent 30%,rgba(255,255,255,.75) 50%,transparent 70%); transform:translateX(-120%); animation:dvlSheen 4s ease-in-out 2s infinite; pointer-events:none; }
    § .btn-gold:hover{ box-shadow:0 18px 36px -10px rgba(181,128,26,.85), inset 0 1px 0 rgba(255,255,255,.7); }
    § .btn-ico{ display:grid; place-items:center; width:36px; height:36px; border-radius:50%; background:#25D366; color:#06260F; transition:transform .35s var(--pop); }
    § .btn-ico svg{ width:20px; height:20px; }
    § .btn-gold:hover .btn-ico{ transform:rotate(-12deg) scale(1.08); }
    @media (max-width:980px){ § .navlinks{ display:none; } }
    @media (max-width:560px){ § .nav-right .btn-wa{ display:none; } § .brand span{ font-size:19px; } }

    /* ---------- hero ---------- */
    § .hero{ --mx:0; --my:0; position:relative; isolation:isolate; overflow:hidden; color:var(--ink); background:radial-gradient(120% 90% at 0% 0%,#fff 0%,var(--cream) 45%,#F3E9DF 100%); }
    § .hero-bg{ position:absolute; inset:0; z-index:-1; pointer-events:none; }
    § .hero-bg .glow{ position:absolute; border-radius:50%; filter:blur(60px); opacity:.55; }
    § .hero-bg .glow-a{ width:520px; height:520px; left:-160px; top:-160px; background:radial-gradient(circle,#FFE7B0 0%,transparent 70%); animation:dvlDrift 14s ease-in-out infinite alternate; }
    § .hero-bg .glow-b{ width:420px; height:420px; left:30%; bottom:-200px; background:radial-gradient(circle,rgba(155,33,72,.22) 0%,transparent 70%); animation:dvlDrift 18s ease-in-out infinite alternate-reverse; }
    § .hero-bg .grid-lines{ position:absolute; inset:0; background-image:linear-gradient(rgba(139,30,45,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(139,30,45,.05) 1px,transparent 1px); background-size:48px 48px; -webkit-mask-image:radial-gradient(70% 60% at 25% 40%,#000 0%,transparent 75%); mask-image:radial-gradient(70% 60% at 25% 40%,#000 0%,transparent 75%); }
    § .waves{ position:absolute; inset:0; width:100%; height:100%; }
    § .waves-mob{ display:none; }
    § .wave-fill{ transform-origin:100% 50%; animation:dvlWaveIn 1.3s var(--ease) .1s both; }
    § .wave-gold{ stroke-linecap:round; stroke-dasharray:1; stroke-dashoffset:1; animation:dvlDraw 2.2s var(--ease) forwards, dvlGleam 6s ease-in-out 2.4s infinite; }
    § .wave-gold.g1{ animation-delay:.5s,2.7s; filter:drop-shadow(0 0 6px rgba(247,215,122,.7)); }
    § .wave-gold.g2{ animation-delay:.8s,3.2s; opacity:.75; }
    § .wave-gold.g3{ animation-delay:1.1s,3.6s; opacity:.8; }
    § .particles{ position:absolute; inset:0; overflow:hidden; pointer-events:none; }
    § .particles span{ position:absolute; bottom:-10px; width:var(--s); height:var(--s); border-radius:50%; background:radial-gradient(circle,#FFF6D6 0%,var(--gold-2) 40%,rgba(217,166,58,0) 70%); opacity:0; animation:dvlParticle var(--t) linear var(--delay) infinite; }
    § .hero .particles{ left:38%; }

    § .hero-grid{ display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:clamp(16px,2vw,40px); min-height:clamp(600px,calc(100vh - 84px),820px); min-height:clamp(600px,calc(100svh - 84px),820px); }
    § .hero-text{ align-self:center; padding:clamp(32px,5vh,64px) 0; max-width:620px; }
    § .hero-text > *{ animation:dvlRise .9s var(--ease) both; }
    § .hero-text > :nth-child(2){ animation-delay:.12s; } § .hero-text > :nth-child(3){ animation-delay:.3s; } § .hero-text > :nth-child(4){ animation-delay:.38s; }
    § .hero-text > :nth-child(5){ animation-delay:.5s; } § .hero-text > :nth-child(6){ animation-delay:.62s; } § .hero-text > :nth-child(7){ animation-delay:.72s; }
    § .eyebrow{ display:inline-flex; align-items:center; gap:10px; padding:7px 16px 7px 12px; border-radius:999px; background:#fff; border:1px solid rgba(217,166,58,.45); box-shadow:0 6px 18px -10px rgba(139,30,45,.4); font:700 italic 14.5px var(--head); color:var(--maroon); margin-bottom:18px; }
    § .eyebrow .dot{ width:9px; height:9px; border-radius:50%; background:var(--gold); box-shadow:0 0 0 0 rgba(217,166,58,.6); animation:dvlPing 2.2s ease-out 1.2s infinite; }
    § .hero h1{ font-size:clamp(34px,3.7vw,56px); line-height:1.05; letter-spacing:-.03em; color:var(--maroon); max-width:17ch; }
    § .hero h1 .gold{ display:block; font-weight:900; }
    § .hero-rule{ display:block; height:0; margin:20px 0 0; background:none; }
    § .hero .lede{ max-width:50ch; font-size:clamp(17px,1.3vw,20px); line-height:1.7; color:var(--body); font-weight:500; }
    § .hero-ctas{ display:flex; gap:12px; flex-wrap:wrap; margin-top:26px; }
    § .hero-proof{ display:flex; align-items:center; flex-wrap:wrap; gap:8px 12px; margin-top:22px; font-size:14px; font-weight:700; color:var(--muted); }
    § .hero-proof ul{ display:flex; flex-wrap:wrap; gap:8px; }
    § .hero-proof li{ display:inline-flex; align-items:center; gap:6px; padding:5px 12px 5px 8px; border-radius:999px; background:#fff; border:1px solid var(--line); color:var(--ink); font-size:13.5px; }
    § .hero-proof li svg{ color:#fff; background:#1FA15A; border-radius:50%; padding:2px; width:17px; height:17px; }
    § .hero-meta{ margin-top:14px; font-size:15px; color:var(--muted); }
    § .hero-meta a{ color:var(--maroon); font-weight:800; }

    /* hero visual */
    § .hero-visual{ position:relative; align-self:end; height:clamp(520px,calc(100svh - 100px),780px); min-height:500px; }
    § .depth{ translate:calc(var(--mx) * var(--depth,0) * 18px) calc(var(--my) * var(--depth,0) * 14px); transition:translate .6s var(--ease); }
    § .orb{ position:absolute; left:50%; top:44%; width:min(92%,620px); aspect-ratio:1; transform:translate(-50%,-50%); animation:dvlFade 1.2s ease .4s both; }
    § .orb .core{ position:absolute; inset:14%; border-radius:50%; background:radial-gradient(circle at 40% 35%,rgba(255,228,160,.85) 0%,rgba(217,166,58,.35) 38%,rgba(139,30,45,0) 70%); animation:dvlPulse 5s ease-in-out infinite; }
    § .orb .ring{ position:absolute; border-radius:50%; }
    § .orb .r1{ inset:6%; border:2px dashed rgba(247,215,122,.55); animation:dvlSpin 40s linear infinite; }
    § .orb .r2{ inset:0; background:conic-gradient(from 0deg,transparent 0 70%,rgba(247,215,122,.9) 85%,transparent 100%); -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 3px),#000 calc(100% - 2px)); mask:radial-gradient(farthest-side,transparent calc(100% - 3px),#000 calc(100% - 2px)); animation:dvlSpin 9s linear infinite; }
    § .hero-bgvideo{ position:absolute; inset:0; width:100%; height:100%; object-fit:cover; opacity:.5; animation:dvlFadeHalf 1.4s ease .4s both; }
    § .hero-veil{ position:absolute; inset:0; background:linear-gradient(90deg,rgba(251,243,228,.55) 0%,rgba(251,243,228,.25) 45%,rgba(251,243,228,0) 70%); }
    § .student{ position:absolute; inset:0; display:flex; align-items:flex-end; justify-content:center; pointer-events:none; }
    § .student img{ height:96%; width:auto; max-width:112%; object-fit:contain; object-position:bottom center; filter:drop-shadow(0 30px 40px rgba(74,14,34,.35));
      -webkit-mask-image:linear-gradient(to right,transparent 0%,#000 9%),linear-gradient(to bottom,#000 90%,transparent 100%); -webkit-mask-composite:source-in;
      mask-image:linear-gradient(to right,transparent 0%,#000 9%),linear-gradient(to bottom,#000 90%,transparent 100%); mask-composite:intersect;
      transform-origin:50% 100%; animation:dvlStudentIn 1.4s var(--ease) .25s both, dvlBreathe 7s ease-in-out 1.7s infinite; }

    § .fcard,§ .toast,§ .ribbon{ position:absolute; z-index:3; animation:dvlPop .8s var(--pop) var(--d) both, dvlBob var(--bob,6s) ease-in-out calc(var(--d) + .8s) infinite; }
    § .fcard{ display:flex; align-items:center; gap:12px; padding:11px 18px 11px 11px; border-radius:16px; background:rgba(255,255,255,.95); border:1px solid #fff; box-shadow:0 18px 40px -14px rgba(74,14,34,.5),0 2px 6px rgba(74,14,34,.08); }
    § .fcard b,§ .toast b{ display:block; font:900 19px/1.1 var(--head); color:var(--ink); }
    § .fcard small,§ .toast small{ display:block; font-size:12px; font-weight:700; color:#6b6480; }
    § .fcard .mono{ font-variant-numeric:tabular-nums; letter-spacing:.02em; }
    § .fic{ display:grid; place-items:center; width:40px; height:40px; border-radius:12px; color:#fff; flex:none; }
    § .fic.maroon{ background:linear-gradient(135deg,var(--maroon-2),var(--maroon-deep)); }
    § .fic.gold{ background:linear-gradient(135deg,var(--gold-2),var(--gold-3)); }
    § .c-timer{ top:15%; left:4%; } § .c-lock{ top:5%; right:2%; } § .c-ring{ top:44%; right:-2%; }
    § .c-chart{ bottom:9%; left:0; flex-direction:column; align-items:stretch; gap:8px; padding:13px 16px; }
    § .c-toast{ top:32%; left:0; }
    § .pring{ width:44px; height:44px; transform:rotate(-90deg); flex:none; }
    § .pring .trk{ fill:none; stroke:#F1E6EA; stroke-width:5; }
    § .pring .bar{ fill:none; stroke:var(--maroon); stroke-width:5; stroke-linecap:round; stroke-dasharray:113.1; stroke-dashoffset:113.1; animation:dvlRing 1.8s var(--ease) 1.8s forwards; }
    § .chart-head{ display:flex; align-items:center; gap:6px; font:800 12px var(--head); color:var(--ink); }
    § .chart-head svg{ color:var(--maroon); }
    § .chart{ display:flex; align-items:flex-end; gap:7px; height:62px; width:160px; border-bottom:1px solid #eee; }
    § .chart i{ flex:1; height:var(--h); border-radius:4px 4px 0 0; background:linear-gradient(var(--maroon-2),var(--maroon)); transform-origin:bottom; animation:dvlBar .9s var(--ease) calc(1.9s + var(--i) * .09s) both, dvlBarPulse 3.2s ease-in-out calc(3s + var(--i) * .25s) infinite; }
    § .chart i.g{ background:linear-gradient(var(--gold-2),var(--gold)); }
    § .toast{ display:flex; align-items:center; gap:10px; padding:9px 16px 9px 9px; border-radius:999px; background:rgba(255,255,255,.96); box-shadow:0 14px 30px -12px rgba(74,14,34,.5); }
    § .toast b{ font-size:13.5px; } § .toast small{ font-size:11px; }
    § .tick{ display:grid; place-items:center; width:28px; height:28px; border-radius:50%; background:#1FA15A; color:#fff; animation:dvlPingG 2.4s ease-out 2.6s infinite; }
    § .ribbon{ right:-2%; bottom:7%; rotate:-6deg; padding:14px 30px; text-align:center; color:#2A1A10; font-style:italic; background:linear-gradient(100deg,#B5801A 0%,#F7D77A 18%,#FFF1C2 40%,#E6B84F 62%,#C18A20 100%); clip-path:polygon(3% 8%,100% 0,97% 50%,100% 100%,0 94%,4% 50%); filter:drop-shadow(0 12px 18px rgba(74,14,34,.45)); overflow:hidden; }
    § .ribbon small{ display:block; font:700 12.5px var(--head); letter-spacing:.04em; }
    § .ribbon b{ display:block; font:900 clamp(15px,1.35vw,19px) var(--head); color:var(--maroon); }
    § .ribbon::after{ content:""; position:absolute; inset:0; background:linear-gradient(110deg,transparent 35%,rgba(255,255,255,.8) 50%,transparent 65%); transform:translateX(-120%); animation:dvlSheen 4.4s ease-in-out 3s infinite; }

    @media (max-width:900px){
      § .waves-desk{ display:none; } § .waves-mob{ display:block; top:auto; bottom:0; height:calc((max(380px,min(82vw,620px)) + 10px) / .66); }
      § .hero .particles{ left:0; top:40%; }
      § .hero-grid{ grid-template-columns:minmax(0,1fr); min-height:0; text-align:center; }
      § .hero-text{ margin:0 auto; padding:40px 0 8px; }
      § .hero h1{ margin:0 auto; }
      § .hero .lede{ margin:0 auto; } § .hero-ctas,§ .hero-proof,§ .hero-proof ul{ justify-content:center; }
      § .hero-visual{ height:min(82vw,620px); min-height:380px; width:min(100%,560px); margin:0 auto; }
      § .btn{ width:100%; } § .nav .btn{ width:auto; }
    }
    @media (max-width:560px){
      § .fcard{ padding:7px 12px 7px 7px; border-radius:12px; gap:8px; }
      § .fcard b{ font-size:15px; } § .fcard small{ font-size:10px; }
      § .fic{ width:30px; height:30px; border-radius:9px; } § .fic svg{ width:16px; height:16px; }
      § .pring{ width:32px; height:32px; } § .chart{ width:112px; height:42px; gap:5px; } § .c-chart{ padding:9px 11px; }
      § .chart-head{ font-size:10px; } § .c-toast{ display:none; } § .c-timer{ top:12%; left:0; } § .c-ring{ right:0; }
      § .ribbon{ padding:9px 18px; } § .ribbon small{ font-size:10px; } § .ribbon b{ font-size:13px; }
    }

    /* ---------- module ticker ---------- */
    § .ticker{ position:relative; overflow:hidden; background:linear-gradient(90deg,var(--maroon-deep),var(--maroon) 50%,var(--maroon-deep)); border-block:2px solid transparent; border-image:linear-gradient(90deg,transparent,var(--gold),transparent) 1; padding:15px 0; }
    § .ticker-track{ display:flex; width:max-content; animation:dvlTicker 48s linear infinite; }
    § .ticker:hover .ticker-track{ animation-play-state:paused; }
    § .ticker-set{ display:flex; }
    § .ticker span{ display:inline-flex; align-items:center; gap:28px; padding-right:28px; color:#fff; font:700 15px var(--head); letter-spacing:.06em; text-transform:uppercase; white-space:nowrap; }
    § .ticker span i{ width:8px; height:8px; rotate:45deg; background:linear-gradient(135deg,var(--gold-2),var(--gold-3)); }

    /* ---------- sections ---------- */
    § section{ position:relative; padding:clamp(64px,7vw,110px) 0; }
    § section.hero{ padding:0; }
    § .alt{ background:var(--paper); }
    § .sec-head{ max-width:780px; margin-bottom:clamp(32px,4vw,52px); }
    § .sec-head.center{ margin-left:auto; margin-right:auto; text-align:center; }
    § .sec-head h2{ font-size:clamp(30px,3.3vw,48px); line-height:1.12; }
    § .sec-head p{ margin-top:14px; font-size:clamp(17px,1.2vw,19px); color:var(--muted); line-height:1.75; }

    /* dark (maroon) sections */
    § .dark{ overflow:hidden; color:#F3EAEE; background:radial-gradient(80% 120% at 100% 0%,#9B2148 0%,transparent 55%),radial-gradient(70% 100% at 0% 100%,#2E0614 0%,transparent 60%),linear-gradient(135deg,#8B1E2D,#4A0E22); }
    § .dark h2,§ .dark h3{ color:#fff; }
    § .dark .sec-head p,§ .dark p{ color:rgba(255,255,255,.82); }
    § .dark .kicker{ color:var(--gold-2); } § .dark .kicker::before{ background:linear-gradient(90deg,var(--gold-2),transparent); }
    § .dark .wrap{ position:relative; z-index:1; }
    § .swoosh{ position:absolute; left:0; right:0; bottom:0; width:100%; height:55%; pointer-events:none; opacity:.45; }
    § .cta .swoosh{ opacity:.8; }
    § .swoosh path{ stroke-dasharray:1; stroke-dashoffset:0; animation:dvlGleam 6s ease-in-out infinite; }

    /* ---------- answer block (AEO) ---------- */
    § .answer{ display:grid; grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr); gap:clamp(28px,4vw,64px); align-items:start; }
    § .answer h2{ font-size:clamp(30px,3vw,44px); line-height:1.15; }
    § .answer .def{ margin-top:18px; font-size:19px; line-height:1.75; color:var(--ink); font-weight:500; }
    § .answer .def + p{ margin-top:12px; color:var(--muted); }
    § .facts{ position:relative; border:1px solid var(--line); border-radius:18px; overflow:hidden; background:#fff; box-shadow:0 30px 60px -36px rgba(74,14,34,.45); }
    § .facts div{ display:grid; grid-template-columns:140px 1fr; gap:14px; padding:15px 22px; border-top:1px solid var(--line); font-size:15.5px; transition:background .25s; }
    § .facts div:first-child{ border-top:none; }
    § .facts div:hover{ background:#FCF8F3; }
    § .facts dt{ font-weight:800; color:var(--maroon); } § .facts dd{ color:var(--muted); }
    @media (max-width:860px){ § .answer{ grid-template-columns:minmax(0,1fr); } § .facts div{ grid-template-columns:1fr; gap:2px; } }

    /* ---------- proof ---------- */
    § .proof{ display:grid; grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr); gap:clamp(28px,4vw,64px); align-items:center; }
    § .proof h2{ font-size:clamp(30px,3.2vw,46px); line-height:1.15; } § .proof p{ margin-top:14px; font-size:17.5px; line-height:1.8; }
    § .proof ul{ display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:16px; }
    § .proof li{ position:relative; overflow:hidden; padding:28px 18px 24px; text-align:center; border-radius:18px; background:linear-gradient(160deg,rgba(255,255,255,.12),rgba(255,255,255,.04)); border:1px solid rgba(247,215,122,.35); font:800 21px/1.25 var(--head); color:#fff; transition:transform .4s var(--ease), border-color .3s, box-shadow .4s; }
    § .proof li::after{ content:""; position:absolute; inset:0; background:linear-gradient(110deg,transparent 35%,rgba(255,241,194,.25) 50%,transparent 65%); transform:translateX(-120%); transition:transform .9s var(--ease); }
    § .proof li:hover{ transform:translateY(-6px); border-color:var(--gold-2); box-shadow:0 24px 40px -20px rgba(0,0,0,.5); }
    § .proof li:hover::after{ transform:translateX(120%); }
    § .proof .seal{ display:grid; place-items:center; width:58px; height:58px; margin:0 auto 14px; border-radius:50%; color:var(--maroon-deep); background:linear-gradient(135deg,#FFF1C2,var(--gold) 55%,var(--gold-3)); box-shadow:0 0 0 6px rgba(247,215,122,.15),0 10px 24px -8px rgba(0,0,0,.5); }
    § .proof li small{ display:inline-flex; align-items:center; gap:5px; margin-top:8px; font:700 13px 'Manrope',sans-serif; color:var(--gold-2); }
    @media (max-width:860px){ § .proof{ grid-template-columns:minmax(0,1fr); } § .proof ul{ grid-template-columns:minmax(0,1fr); } }

    /* ---------- cards with icons (modules, roles, trust) ---------- */
    § .ico{ display:grid; place-items:center; width:54px; height:54px; border-radius:16px; color:#fff; margin-bottom:18px; background:linear-gradient(135deg,var(--maroon-2),var(--maroon-deep)); box-shadow:0 12px 24px -10px rgba(139,30,45,.6); transition:transform .5s var(--pop); }
    § .ico.sm{ width:46px; height:46px; border-radius:13px; margin-bottom:16px; }
    § .ico.gold{ color:var(--maroon-deep); background:linear-gradient(135deg,#FFF1C2,var(--gold) 55%,var(--gold-3)); box-shadow:0 12px 24px -10px rgba(0,0,0,.45); }
    § .mod,§ .card{ position:relative; overflow:hidden; background:#fff; border:1px solid var(--line); border-radius:18px; transition:transform .45s var(--ease), box-shadow .45s var(--ease), border-color .3s; }
    § .mod:hover,§ .card:hover{ transform:translateY(-6px); box-shadow:0 28px 50px -28px rgba(74,14,34,.45); border-color:rgba(139,30,45,.35); }
    § .mod:hover .ico,§ .card:hover .ico{ transform:rotate(-8deg) scale(1.08); }

    § .mod-grid{ display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:22px; }
    § .mod{ padding:clamp(24px,2.6vw,36px); }
    § .mod h3{ font-size:24px; margin-bottom:6px; }
    § .mod > p{ color:var(--muted); font-size:16px; margin-bottom:18px; }
    § .mod ul{ display:flex; flex-wrap:wrap; gap:8px; }
    § .mod li{ padding:6px 13px; border:1px solid var(--line); border-radius:999px; font-size:14.5px; font-weight:700; color:var(--ink); background:var(--paper); transition:opacity .5s var(--ease) calc(.25s + var(--i) * 45ms), transform .5s var(--ease) calc(.25s + var(--i) * 45ms), background .2s, color .2s, border-color .2s; }
    § .mod li:hover{ background:var(--maroon); border-color:var(--maroon); color:#fff; }
    @media (max-width:760px){ § .mod-grid{ grid-template-columns:minmax(0,1fr); } }

    § .cards{ display:grid; grid-template-columns:repeat(auto-fit,minmax(230px,1fr)); gap:20px; }
    § #roles .cards{ grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); }
    @media (min-width:1100px){ § #roles .card{ padding:24px 22px; } }
    § .card{ padding:28px; }
    § .card h3{ font-size:19px; margin-bottom:6px; } § .card p{ color:var(--muted); font-size:16px; line-height:1.7; }
    § .dark .card{ background:linear-gradient(160deg,rgba(255,255,255,.1),rgba(255,255,255,.03)); border-color:rgba(255,255,255,.14); }
    § .dark .card:hover{ border-color:rgba(247,215,122,.5); box-shadow:0 28px 50px -24px rgba(0,0,0,.55); }
    § .dark .card p{ color:rgba(255,255,255,.78); }
    § .note{ margin-top:26px; font-size:15px; color:var(--muted); max-width:70ch; }
    § .dark .note{ color:rgba(255,255,255,.7); padding:10px 14px; background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.18); border-radius:10px; }

    /* ---------- e-assessment ---------- */
    § .spot{ display:grid; grid-template-columns:minmax(0,.95fr) minmax(0,1.05fr); gap:clamp(32px,4.5vw,72px); align-items:start; }
    § .steps{ position:relative; }
    § .steps::before,§ .steps::after{ content:""; position:absolute; left:21px; top:22px; bottom:40px; width:2px; border-radius:2px; }
    § .steps::before{ background:var(--line); }
    § .steps::after{ background:linear-gradient(var(--gold),var(--maroon)); transform-origin:top; transition:transform 2.2s var(--ease) .2s; }
    § .steps li{ position:relative; display:flex; gap:18px; padding:0 0 26px; }
    § .steps .n{ position:relative; z-index:1; flex:none; display:grid; place-items:center; width:44px; height:44px; border-radius:50%; color:#fff; background:linear-gradient(135deg,var(--maroon-2),var(--maroon-deep)); box-shadow:0 0 0 5px #fff,0 10px 20px -8px rgba(139,30,45,.6); transition:transform .5s var(--pop) calc(.2s + var(--i) * .3s), opacity .4s ease calc(.2s + var(--i) * .3s); }
    § .steps li > div{ transition:opacity .6s var(--ease) calc(.25s + var(--i) * .3s), transform .6s var(--ease) calc(.25s + var(--i) * .3s); }
    § .steps .step-no{ display:block; font:800 11.5px var(--head); letter-spacing:.14em; text-transform:uppercase; color:var(--brass); margin-bottom:2px; }
    § .steps h3{ font-size:19px; margin-bottom:4px; padding-top:2px; } § .steps p{ color:var(--muted); font-size:16px; }
    § .spot-preview{ position:relative; }
    § .spot-preview::before{ content:""; position:absolute; inset:8% -6% -6% 10%; border-radius:50%; background:radial-gradient(circle,rgba(217,166,58,.35),transparent 65%); filter:blur(30px); z-index:-1; animation:dvlPulse 6s ease-in-out infinite; }
    § .shell{ border-radius:16px; overflow:hidden; background:#fff; border:1px solid var(--line); box-shadow:0 40px 80px -40px rgba(74,14,34,.55); }
    § .shell-bar{ display:flex; align-items:center; gap:7px; padding:11px 14px; background:linear-gradient(90deg,var(--maroon-deep),var(--maroon)); }
    § .shell-bar i{ width:10px; height:10px; border-radius:50%; background:rgba(255,255,255,.35); } § .shell-bar i:first-child{ background:var(--gold-2); }
    § .shell-bar span{ margin-left:10px; flex:1; padding:3px 12px; border-radius:6px; background:rgba(255,255,255,.12); color:rgba(255,255,255,.85); font-size:12px; font-weight:600; }
    § .shell > :last-child{ border-radius:0 !important; border:0 !important; animation:dvlFadeUp .5s var(--ease) both; }
    § .switch{ display:inline-flex; border:1px solid var(--line); border-radius:999px; padding:4px; margin-bottom:16px; background:#fff; box-shadow:0 8px 20px -14px rgba(74,14,34,.4); }
    § .switch button{ border:0; background:none; padding:9px 20px; border-radius:999px; font:800 13.5px var(--head); cursor:pointer; color:var(--ink); transition:background .3s, color .3s; }
    § .switch button[aria-selected="true"]{ background:linear-gradient(135deg,var(--maroon-2),var(--maroon-deep)); color:#fff; box-shadow:0 6px 14px -6px rgba(139,30,45,.7); }
    @media (max-width:860px){ § .spot{ grid-template-columns:minmax(0,1fr); } }

    /* ---------- identity ---------- */
    § .ident{ display:grid; grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr); gap:clamp(32px,5vw,80px); align-items:center; }
    § .ident h2{ font-size:clamp(30px,3.3vw,48px); line-height:1.12; } § .ident p{ margin-top:14px; color:var(--muted); font-size:17.5px; line-height:1.8; }
    § .mock-stage{ position:relative; padding:clamp(18px,3vw,40px); }
    § .mock-stage::before{ content:""; position:absolute; inset:0; border-radius:28px; background:radial-gradient(90% 90% at 70% 20%,color-mix(in srgb,var(--brand) 30%,transparent),transparent 70%),var(--paper); animation:dvlBrand 12s ease-in-out infinite; }
    § .mock{ position:relative; background:#fff; border:1px solid var(--line); border-radius:18px; padding:clamp(22px,2.5vw,36px); box-shadow:0 30px 60px -34px rgba(22,26,38,.5); animation:dvlBrand 12s ease-in-out infinite; }
    § .mock .row{ display:flex; align-items:center; gap:10px; margin-bottom:18px; font-size:13px; font-weight:700; color:var(--muted); }
    § .mock .mlogo{ width:26px; height:26px; border-radius:8px; background:var(--brand); box-shadow:inset 0 0 0 5px rgba(255,255,255,.35); }
    § .mock .slot{ height:70px; border:1.5px dashed color-mix(in srgb,var(--brand) 45%,transparent); border-radius:10px; background:linear-gradient(110deg,#F3F4F7 30%,#FBFBFD 45%,#F3F4F7 60%); background-size:220% 100%; animation:dvlSkeleton 2.4s linear infinite; display:flex; align-items:center; justify-content:center; font-size:13px; font-weight:700; color:var(--brand); margin-bottom:16px; }
    § .mock i{ display:block; height:10px; border-radius:4px; background:linear-gradient(110deg,#E8EBF0 30%,#F5F6F9 45%,#E8EBF0 60%); background-size:220% 100%; animation:dvlSkeleton 2.4s linear infinite; margin-bottom:10px; }
    § .mock .mbtn{ display:block; height:42px; margin-top:16px; border-radius:10px; background:var(--brand); box-shadow:0 10px 20px -10px var(--brand); }
    § .swatches{ display:flex; gap:10px; margin-top:18px; }
    § .swatches b{ width:22px; height:22px; border-radius:50%; background:var(--c); box-shadow:0 0 0 2px #fff,0 0 0 3px transparent; animation:dvlSwatch 12s steps(1) infinite; animation-delay:calc(var(--i) * 3s - 1.5s); }
    @media (max-width:860px){ § .ident{ grid-template-columns:minmax(0,1fr); } }

    /* ---------- how ---------- */
    § .how{ position:relative; counter-reset:s; display:grid; grid-template-columns:repeat(3,1fr); gap:22px; }
    § .how::before{ content:""; position:absolute; top:52px; left:12%; right:12%; height:2px; background:repeating-linear-gradient(90deg,var(--gold) 0 10px,transparent 10px 18px); transform-origin:left; transition:transform 1.6s var(--ease) .3s; z-index:0; }
    § .how li{ position:relative; z-index:1; background:#fff; border:1px solid var(--line); border-radius:18px; padding:28px; counter-increment:s; transition:opacity .7s var(--ease) calc(var(--i) * .2s), transform .7s var(--ease) calc(var(--i) * .2s), box-shadow .4s; }
    § .how li:hover{ box-shadow:0 28px 50px -28px rgba(74,14,34,.45); }
    § .how-ico{ position:relative; display:grid; place-items:center; width:50px; height:50px; border-radius:50%; margin-bottom:16px; color:var(--maroon-deep); background:linear-gradient(135deg,#FFF1C2,var(--gold) 55%,var(--gold-3)); box-shadow:0 0 0 6px #fff,0 10px 22px -8px rgba(181,128,26,.7); }
    § .how-ico::after{ content:counter(s); position:absolute; right:-6px; top:-6px; display:grid; place-items:center; width:22px; height:22px; border-radius:50%; background:var(--maroon); color:#fff; font:800 11.5px var(--head); box-shadow:0 0 0 2px #fff; }
    § .how h3{ font-size:20px; margin-bottom:6px; } § .how p{ color:var(--muted); font-size:16px; }
    @media (max-width:800px){ § .how{ grid-template-columns:1fr; } § .how::before{ display:none; } }

    /* ---------- faq ---------- */
    § .faq{ max-width:860px; margin:0 auto; display:grid; gap:12px; }
    § .faq details{ background:#fff; border:1px solid var(--line); border-radius:14px; padding:0 22px; transition:box-shadow .3s, border-color .3s; }
    § .faq details[open]{ border-color:rgba(139,30,45,.3); box-shadow:0 20px 40px -28px rgba(74,14,34,.45); }
    § .faq summary{ list-style:none; cursor:pointer; display:flex; justify-content:space-between; align-items:center; gap:16px; padding:18px 0; font:700 18.5px/1.45 var(--head); color:var(--ink); letter-spacing:-.01em; }
    § .faq summary::-webkit-details-marker{ display:none; }
    § .faq summary::after{ content:"+"; flex:none; display:grid; place-items:center; width:32px; height:32px; border-radius:50%; background:var(--paper); font:500 22px/1 'Manrope',sans-serif; color:var(--maroon); transition:transform .35s var(--ease), background .3s, color .3s; }
    § .faq details[open] summary::after{ transform:rotate(45deg); background:var(--maroon); color:#fff; }
    § .faq summary:hover{ color:var(--maroon); }
    § .faq details p{ padding:0 0 20px; font-size:16.5px; line-height:1.8; color:var(--muted); max-width:70ch; }
    § .faq details[open] p{ animation:dvlFadeUp .45s var(--ease) both; }

    /* ---------- cta + footer ---------- */
    § .cta{ position:relative; overflow:hidden; isolation:isolate; color:#fff; border-radius:24px; padding:clamp(36px,5vw,72px); display:flex; justify-content:space-between; align-items:center; gap:28px; flex-wrap:wrap; background:radial-gradient(80% 140% at 100% 0%,#9B2148 0%,transparent 55%),linear-gradient(120deg,#8B1E2D,#4A0E22); box-shadow:0 40px 80px -40px rgba(74,14,34,.7); }
    § .cta > *{ position:relative; z-index:1; }
    § .cta .swoosh,§ .cta .particles,§ .cta-orb{ position:absolute; z-index:0; }
    § .cta .swoosh{ height:100%; }
    § .cta-orb{ right:-80px; top:-120px; width:360px; height:360px; border-radius:50%; background:radial-gradient(circle,rgba(247,215,122,.35),transparent 65%); animation:dvlPulse 6s ease-in-out infinite; }
    § .cta-copy{ max-width:620px; }
    § .cta h2{ color:#fff; font-size:clamp(28px,3.2vw,46px); line-height:1.12; }
    § .cta p{ margin-top:12px; color:#F3EAEE; max-width:48ch; }
    § .cta a:not(.btn){ color:var(--gold-2); font-weight:800; }
    § footer{ background:var(--paper); border-top:1px solid var(--line); padding:52px 0 32px; }
    § .foot{ display:flex; justify-content:space-between; gap:40px; flex-wrap:wrap; }
    § .foot img{ height:54px; margin-bottom:14px; } § .foot p{ font-size:15px; color:var(--muted); max-width:34ch; }
    § .foot-cols{ display:flex; gap:56px; flex-wrap:wrap; }
    § .foot h2{ font:800 12.5px var(--head); letter-spacing:.12em; text-transform:uppercase; color:var(--maroon); margin-bottom:12px; }
    § .foot-cols a{ display:block; text-decoration:none; font-size:15px; color:var(--muted); margin-bottom:9px; transition:color .2s, transform .3s var(--ease); }
    § .foot-cols a:hover{ color:var(--maroon); transform:translateX(3px); }
    § .legal{ margin-top:36px; padding-top:20px; border-top:1px solid var(--line); display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; font-size:14px; color:var(--muted); }
    § .legal span:last-child{ font-style:italic; font-weight:700; color:var(--maroon); }
    § .wa-float{ position:fixed; left:16px; bottom:16px; z-index:60; width:54px; height:54px; border-radius:50%; background:#25D366; color:#06260F; display:flex; align-items:center; justify-content:center; box-shadow:0 10px 26px rgba(37,211,102,.5); animation:dvlPingW 2.8s ease-out 3s infinite; transition:transform .3s var(--pop); }
    § .wa-float:hover{ transform:scale(1.08); }
    § .wa-float svg{ width:28px; height:28px; }

    /* chat assistant (existing component classes) */
    § .dv-chat-fab{ position:fixed; right:16px; bottom:16px; z-index:60; width:54px; height:54px; border-radius:50%; border:0; cursor:pointer; background:var(--maroon); color:#fff; font-size:26px; box-shadow:0 10px 26px rgba(139,30,45,.45); }
    § .dv-chat{ position:fixed; right:16px; bottom:82px; z-index:61; width:min(370px,calc(100vw - 32px)); height:min(520px,calc(100vh - 120px)); display:flex; flex-direction:column; background:#fff; border:1px solid var(--line); border-radius:12px; overflow:hidden; box-shadow:0 26px 60px -20px rgba(42,10,21,.45); }
    § .dv-chat-head{ display:flex; justify-content:space-between; align-items:center; padding:14px 16px; background:var(--maroon); color:#fff; font-family:var(--head); font-weight:700; }
    § .dv-chat-head button{ background:none; border:0; color:#fff; font-size:24px; cursor:pointer; }
    § .dv-chat-body{ flex:1; overflow-y:auto; padding:14px; display:flex; flex-direction:column; gap:10px; background:var(--paper); }
    § .dv-msg{ max-width:86%; padding:10px 13px; border-radius:10px; font-size:14px; line-height:1.5; }
    § .dv-msg.bot{ background:#fff; border:1px solid var(--line); align-self:flex-start; } § .dv-msg.me{ background:var(--maroon); color:#fff; align-self:flex-end; }
    § .dv-chips{ display:flex; flex-wrap:wrap; gap:8px; } § .dv-chips button{ background:#fff; border:1px solid var(--maroon); color:var(--maroon); border-radius:999px; padding:6px 12px; font-size:12.5px; font-weight:600; cursor:pointer; }
    § .dv-chat-wa{ display:flex; align-items:center; justify-content:center; gap:8px; padding:11px; background:#25D366; color:#06260F; font-weight:700; font-size:13.5px; text-decoration:none; }
    § .dv-chat-input{ display:flex; gap:8px; padding:10px; border-top:1px solid var(--line); } § .dv-chat-input input{ flex:1; padding:10px 12px; border:1px solid var(--line); border-radius:6px; font:inherit; font-size:14px; }
    § .dv-chat-input button{ padding:0 16px; border:0; border-radius:6px; background:var(--maroon); color:#fff; font-weight:600; cursor:pointer; }

    /* hamburger + full-screen menu (opaque page with Close, per UI_RULES) */
    § .burger{ display:none; align-items:center; justify-content:center; gap:8px; width:46px; height:46px; padding:0; background:#fff; color:var(--ink); border:1.5px solid rgba(22,26,38,.3); border-radius:10px; cursor:pointer; }
    § .burger:hover{ border-color:var(--maroon); color:var(--maroon); }
    § .burger svg{ width:22px; height:22px; }
    @media (max-width:980px){ § .burger{ display:inline-flex; } }
    § .mnav{ position:fixed; inset:0; z-index:80; background:#fff; display:flex; flex-direction:column; opacity:0; visibility:hidden; transform:translateY(-10px); transition:opacity .22s var(--ease), transform .22s var(--ease), visibility 0s .22s; padding-top:env(safe-area-inset-top); }
    § .mnav.open{ opacity:1; visibility:visible; transform:none; transition:opacity .22s var(--ease), transform .22s var(--ease); }
    § .mnav-head{ display:flex; align-items:center; justify-content:space-between; padding:12px clamp(18px,4vw,28px); border-bottom:1px solid var(--line); }
    § .mnav-close{ display:inline-flex; align-items:center; gap:8px; min-height:46px; padding:0 16px; background:#fff; color:var(--ink); border:1.5px solid rgba(22,26,38,.3); border-radius:10px; font:700 15px 'Manrope',sans-serif; cursor:pointer; }
    § .mnav-close svg{ width:20px; height:20px; }
    § .mnav-body{ flex:1; overflow-y:auto; overscroll-behavior:contain; padding:6px clamp(18px,4vw,28px) 24px; }
    § .mnav-body h2{ font:800 12.5px var(--head); letter-spacing:.12em; text-transform:uppercase; color:var(--brass); margin:22px 0 4px; }
    § .mnav-body a{ display:flex; align-items:center; justify-content:space-between; min-height:54px; padding:12px 2px; font:700 20px var(--head); letter-spacing:-.01em; color:var(--ink); text-decoration:none; border-bottom:1px solid var(--line); }
    § .mnav-body a::after{ content:"\\203A"; color:var(--maroon); font:400 26px 'Manrope',sans-serif; }
    § .mnav.open .mnav-body a{ animation:dvlFadeUp .45s var(--ease) both; }
    § .mnav-foot{ display:flex; flex-direction:column; gap:10px; padding:16px clamp(18px,4vw,28px) calc(18px + env(safe-area-inset-bottom)); border-top:1px solid var(--line); background:var(--paper); }
    § .mnav-foot .btn{ width:100%; }
    § .mnav-foot small{ text-align:center; color:var(--muted); font-size:14px; }

    /* ================= v4 additions ================= */
    § section[id],§ .faq-group h3{ scroll-margin-top:72px; }
    § .sr-only{ position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }
    § .btn-sm{ min-height:42px; padding:9px 18px; font-size:15px; }
    § .btn-sm svg{ width:17px; height:17px; }
    § .navlinks a[aria-current="page"]{ color:var(--maroon); } § .navlinks a[aria-current="page"]::after{ transform:scaleX(1); }
    § .brand img{ width:38px; height:38px; object-fit:contain; }
    /* hero: the background film has its own captions, so the text side gets a solid cream veil */
    § .hero-veil{ background:linear-gradient(90deg,rgba(251,247,242,.97) 0%,rgba(251,247,242,.94) 44%,rgba(251,247,242,.8) 60%,rgba(251,247,242,.25) 76%,rgba(251,247,242,0) 88%); }
    § .hero-bgvideo{ opacity:.32; filter:blur(5px) saturate(1.1); transform:scale(1.04); }
    @keyframes dvlFadeHalf{ from{ opacity:0; } to{ opacity:.32; } }
    @media (max-width:900px){ § .hero-veil{ background:linear-gradient(180deg,rgba(251,247,242,.95) 0%,rgba(251,247,242,.9) 55%,rgba(251,247,242,.4) 100%); } }

    /* numbers */
    § .stats-band{ padding:clamp(36px,4vw,56px) 0; border-bottom:1px solid var(--line); }
    § .stats{ display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:20px; }
    § .stats li{ padding:6px 4px; }
    § .stats b{ display:block; font:900 clamp(40px,4.2vw,60px)/1 var(--head); letter-spacing:-.03em; color:var(--maroon); font-variant-numeric:tabular-nums; }
    § .stats li > span{ display:block; margin-top:6px; font:800 15px var(--head); letter-spacing:.08em; text-transform:uppercase; color:var(--brass); }
    § .stats small{ display:block; margin-top:4px; font-size:15px; color:var(--muted); line-height:1.55; }
    @media (max-width:800px){ § .stats{ grid-template-columns:repeat(2,minmax(0,1fr)); gap:26px 18px; } }

    /* module cards that link to their page */
    § .feat-grid{ display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:20px; }
    § .feat[data-wide]{ grid-column:span 2; }
    § .feat{ position:relative; display:flex; flex-direction:column; padding:26px; background:#fff; border:1px solid var(--line); border-radius:18px; text-decoration:none; color:inherit; transition:transform .45s var(--ease), box-shadow .45s var(--ease), border-color .3s; }
    § .feat:hover{ transform:translateY(-6px); box-shadow:0 28px 50px -28px rgba(74,14,34,.45); border-color:rgba(139,30,45,.35); }
    § .feat:hover .ico{ transform:rotate(-8deg) scale(1.08); }
    § .feat h3{ font-size:20px; margin-bottom:6px; }
    § .feat > p{ color:var(--muted); font-size:15.5px; line-height:1.65; }
    § .feat ul{ display:flex; flex-wrap:wrap; gap:6px; margin-top:14px; }
    § .feat li{ padding:4px 11px; border:1px solid var(--line); border-radius:999px; font-size:13px; font-weight:700; color:var(--ink); background:var(--paper); }
    § .feat .more{ display:inline-flex; align-items:center; gap:6px; margin-top:auto; padding-top:18px; font-weight:800; font-size:15px; color:var(--maroon); }
    § .feat .more svg{ transition:transform .35s var(--ease); } § .feat:hover .more svg{ transform:translateX(4px); }
    @media (max-width:980px){ § .feat-grid{ grid-template-columns:repeat(2,minmax(0,1fr)); } }
    @media (max-width:640px){ § .feat-grid{ grid-template-columns:minmax(0,1fr); } § .feat[data-wide]{ grid-column:auto; } }
    § .core-strip{ margin-top:22px; padding:22px 26px; border:1px solid var(--line); border-radius:18px; background:#fff; display:flex; gap:12px 26px; align-items:center; flex-wrap:wrap; }
    § .core-strip h3{ font-size:15px; letter-spacing:.1em; text-transform:uppercase; color:var(--brass); }
    § .core-strip ul{ display:flex; flex-wrap:wrap; gap:8px 18px; }
    § .core-strip li{ display:inline-flex; align-items:center; gap:6px; font-size:15px; font-weight:600; color:var(--ink); }
    § .core-strip li svg{ color:#1FA15A; }
    § .spot-links{ display:flex; gap:10px; flex-wrap:wrap; margin-top:16px; }

    /* comparison + plan tables */
    § .table-wrap{ overflow-x:auto; border:1px solid var(--line); border-radius:18px; background:#fff; box-shadow:0 30px 60px -40px rgba(74,14,34,.4); }
    § .compare{ width:100%; border-collapse:collapse; font-size:15.5px; min-width:640px; }
    § .compare th,§ .compare td{ padding:15px 20px; text-align:left; vertical-align:top; border-top:1px solid var(--line); line-height:1.55; }
    § .compare thead th{ border-top:none; background:var(--paper); font:800 13px var(--head); letter-spacing:.08em; text-transform:uppercase; color:var(--brass); }
    § .compare thead th.us{ color:var(--maroon); }
    § .compare tbody th{ font-weight:800; color:var(--ink); white-space:nowrap; }
    § .compare td{ color:var(--muted); }
    § .compare td.us{ color:var(--ink); font-weight:600; background:#FCF8F3; }
    § .compare td.us svg{ display:inline-block; vertical-align:-2px; margin-right:7px; color:#1FA15A; }
    § .compare tbody tr{ transition:background .2s; } § .compare tbody tr:hover{ background:#FDFBF8; }
    § .matrix td.c{ text-align:center; font-weight:700; color:var(--ink); }
    § .matrix thead th:not(:first-child){ text-align:center; }
    § .matrix .yes{ color:#1FA15A; display:inline-block; } § .matrix .no{ color:#B8BCC6; font-weight:700; }
    § .matrix tbody th{ white-space:normal; }

    /* plans */
    § .plans{ display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:22px; align-items:stretch; }
    § .plan{ position:relative; display:flex; flex-direction:column; padding:30px 28px; background:#fff; border:1px solid var(--line); border-radius:20px; transition:transform .45s var(--ease), box-shadow .45s var(--ease); }
    § .plan:hover{ transform:translateY(-6px); box-shadow:0 30px 56px -30px rgba(74,14,34,.5); }
    § .plan.featured{ border:1.5px solid var(--maroon); box-shadow:0 30px 60px -34px rgba(139,30,45,.55); }
    § .plan-tag{ position:absolute; top:-13px; left:28px; padding:4px 12px; border-radius:999px; background:var(--maroon); color:#fff; font:800 12px var(--head); letter-spacing:.06em; text-transform:uppercase; }
    § .plan h3{ font-size:26px; color:var(--maroon); }
    § .plan-line{ margin-top:6px; color:var(--muted); font-size:15.5px; }
    § .plan ul{ display:grid; gap:10px; margin:20px 0; }
    § .plan li{ display:flex; align-items:flex-start; gap:9px; font-size:15px; line-height:1.55; color:var(--ink); }
    § .plan li svg{ flex:none; margin-top:3px; color:#1FA15A; }
    § .plan-sms{ margin-top:auto; padding-top:14px; border-top:1px dashed var(--line); font-weight:800; font-size:14.5px; color:var(--brass); }
    § .plan .btn{ margin-top:16px; }
    § .plans-more{ margin-top:28px; text-align:center; }
    @media (max-width:900px){ § .plans{ grid-template-columns:minmax(0,1fr); } }

    /* grouped FAQ */
    § .faq-groups{ max-width:860px; margin:0 auto; display:grid; gap:34px; }
    § .faq-group h3{ font-size:15px; letter-spacing:.1em; text-transform:uppercase; color:var(--brass); margin:0 0 12px 4px; }
    § .faq-more{ margin-top:30px; text-align:center; color:var(--muted); }
    § .faq-more a{ color:var(--maroon); font-weight:800; }

    /* feature page hero */
    § .phero{ position:relative; isolation:isolate; overflow:hidden; padding:clamp(28px,3vw,44px) 0 clamp(52px,6vw,88px); background:radial-gradient(120% 90% at 0% 0%,#fff 0%,var(--cream) 45%,#F3E9DF 100%); }
    § .phero-bg{ position:absolute; inset:0; z-index:-1; pointer-events:none; }
    § .phero-bg .glow{ position:absolute; border-radius:50%; filter:blur(60px); opacity:.55; width:520px; height:520px; left:-160px; top:-160px; background:radial-gradient(circle,#FFE7B0 0%,transparent 70%); animation:dvlDrift 14s ease-in-out infinite alternate; }
    § .phero-bg .grid-lines{ position:absolute; inset:0; background-image:linear-gradient(rgba(139,30,45,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(139,30,45,.05) 1px,transparent 1px); background-size:48px 48px; -webkit-mask-image:radial-gradient(70% 70% at 30% 40%,#000 0%,transparent 75%); mask-image:radial-gradient(70% 70% at 30% 40%,#000 0%,transparent 75%); }
    § .crumbs ol{ display:flex; flex-wrap:wrap; gap:6px; font-size:14px; font-weight:700; color:var(--muted); margin-bottom:clamp(20px,3vw,36px); }
    § .crumbs li + li::before{ content:"/"; margin-right:6px; color:#B8BCC6; }
    § .crumbs a{ color:var(--maroon); text-decoration:none; } § .crumbs a:hover{ text-decoration:underline; }
    § .phero-grid{ display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:clamp(28px,4vw,64px); align-items:center; }
    § .phero-grid.solo{ grid-template-columns:minmax(0,1fr); max-width:820px; }
    § .phero-text > *{ animation:dvlRise .9s var(--ease) both; }
    § .phero-text > :nth-child(2){ animation-delay:.1s; } § .phero-text > :nth-child(3){ animation-delay:.22s; } § .phero-text > :nth-child(4){ animation-delay:.34s; } § .phero-text > :nth-child(5){ animation-delay:.44s; }
    § .phero h1{ font-size:clamp(32px,3.6vw,54px); line-height:1.08; letter-spacing:-.03em; color:var(--maroon); }
    § .phero .lede{ margin-top:18px; font-size:clamp(17px,1.25vw,19.5px); line-height:1.75; font-weight:500; max-width:56ch; }
    § .phero-proof{ display:flex; align-items:center; gap:8px; margin-top:18px; font-size:14px; font-weight:700; color:var(--muted); }
    § .phero-proof svg{ color:#fff; background:#1FA15A; border-radius:50%; padding:2px; width:17px; height:17px; flex:none; }
    § .phero-preview{ animation:dvlPop .9s var(--pop) .35s both; }
    § .phero-preview .shell{ transform:perspective(1400px) rotateY(-6deg) rotateX(2deg); transition:transform .8s var(--ease); }
    § .phero-preview:hover .shell{ transform:none; }
    § .how-4{ grid-template-columns:repeat(4,minmax(0,1fr)); }
    § .how-ico b{ font:900 19px var(--head); }
    § .how-4 .how-ico::after{ display:none; }
    @media (max-width:1000px){ § .how-4{ grid-template-columns:repeat(2,minmax(0,1fr)); } § .how-4::before{ display:none; } }
    @media (max-width:900px){ § .phero-grid{ grid-template-columns:minmax(0,1fr); } § .phero-preview .shell{ transform:none; } }
    @media (max-width:560px){ § .how-4{ grid-template-columns:minmax(0,1fr); } § .compare{ font-size:14.5px; } § .compare th,§ .compare td{ padding:12px 14px; } § .stats small{ font-size:14px; } }
    § #kenya .cards,§ #security .cards,§ #features .cards{ grid-template-columns:repeat(3,minmax(0,1fr)); }
    @media (max-width:980px){ § #kenya .cards,§ #security .cards,§ #features .cards{ grid-template-columns:repeat(2,minmax(0,1fr)); } }
    @media (max-width:640px){ § #kenya .cards,§ #security .cards,§ #features .cards{ grid-template-columns:minmax(0,1fr); } }
    § .hero-ctas .btn-xl{ min-height:58px; padding:14px 30px; font-size:18px; }
    @media (max-width:640px){
      § .compare:not(.matrix){ min-width:0; }
      § .compare:not(.matrix) thead{ position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0,0,0,0); }
      § .compare:not(.matrix) tr{ display:block; padding:14px 16px; border-top:1px solid var(--line); }
      § .compare:not(.matrix) tbody tr:first-child{ border-top:none; }
      § .compare:not(.matrix) th,§ .compare:not(.matrix) td{ display:block; border:none; padding:3px 0; white-space:normal; }
      § .compare:not(.matrix) tbody th{ font-size:16px; margin-bottom:4px; }
      § .compare:not(.matrix) td::before{ content:attr(data-label); display:block; font:800 11.5px var(--head); letter-spacing:.08em; text-transform:uppercase; color:var(--brass); margin-bottom:1px; }
      § .compare:not(.matrix) td.us{ margin-top:8px; padding:10px 12px; border-radius:10px; }
      § .compare:not(.matrix) td.us::before{ color:var(--maroon); }
      § .matrix{ min-width:0; } § .matrix th,§ .matrix td{ padding:11px 10px; }
    }
    §.fx-on .feat[data-reveal]:not(.is-in){ transform:translateY(34px) scale(.97); }

    /* ---------- scroll reveal (only after JS adds .fx-on) ---------- */
    § [data-reveal]{ transition:opacity .9s var(--ease) var(--d,0s), transform .9s var(--ease) var(--d,0s), box-shadow .45s var(--ease), border-color .3s; }
    §.fx-on [data-reveal]:not(.is-in){ opacity:0; transform:translateY(34px); }
    §.fx-on .mod:not(.is-in) li{ opacity:0; transform:translateY(10px); }
    §.fx-on .facts:not(.is-in) div{ opacity:0; transform:translateX(16px); }
    § .facts div{ transition:opacity .6s var(--ease) calc(.2s + var(--i) * 70ms), transform .6s var(--ease) calc(.2s + var(--i) * 70ms), background .25s; }
    §.fx-on .steps:not(.is-in){ transform:none !important; opacity:1 !important; }
    §.fx-on .steps:not(.is-in)::after{ transform:scaleY(0); }
    §.fx-on .steps:not(.is-in) .n{ transform:scale(.3); opacity:0; }
    §.fx-on .steps:not(.is-in) li > div{ opacity:0; transform:translateX(18px); }
    §.fx-on .how:not(.is-in){ transform:none !important; opacity:1 !important; }
    §.fx-on .how:not(.is-in)::before{ transform:scaleX(0); }
    §.fx-on .how:not(.is-in) li{ opacity:0; transform:translateY(30px); }
    §.fx-on .proof li[data-reveal]:not(.is-in){ transform:translateY(34px) scale(.94); }

    /* ---------- keyframes ---------- */
    @keyframes dvlRise{ from{ opacity:0; transform:translate3d(0,26px,0); filter:blur(6px); } to{ opacity:1; transform:none; filter:none; } }
    @keyframes dvlFadeHalf{ from{ opacity:0; } to{ opacity:.5; } }
    @keyframes dvlFade{ from{ opacity:0; } to{ opacity:1; } }
    @keyframes dvlFadeUp{ from{ opacity:0; transform:translateY(10px); } to{ opacity:1; transform:none; } }
    @keyframes dvlGrow{ from{ transform:scaleX(0); opacity:0; } to{ transform:scaleX(1); opacity:1; } }
    @keyframes dvlShimmer{ to{ background-position:-250% 0; } }
    @keyframes dvlSheen{ 0%,55%{ transform:translateX(-120%); } 85%,100%{ transform:translateX(120%); } }
    @keyframes dvlDrift{ to{ transform:translate(60px,40px) scale(1.1); } }
    @keyframes dvlWaveIn{ from{ transform:translateX(40%); opacity:0; } to{ transform:none; opacity:1; } }
    @keyframes dvlDraw{ to{ stroke-dashoffset:0; } }
    @keyframes dvlGleam{ 0%,100%{ opacity:1; } 50%{ opacity:.5; } }
    @keyframes dvlSpin{ to{ rotate:360deg; } }
    @keyframes dvlPulse{ 0%,100%{ transform:scale(1); opacity:.9; } 50%{ transform:scale(1.06); opacity:1; } }
    @keyframes dvlStudentIn{ from{ opacity:0; translate:0 70px; scale:.94; } to{ opacity:1; translate:0 0; scale:1; } }
    @keyframes dvlBreathe{ 0%,100%{ transform:translateY(0) rotate(0deg); } 30%{ transform:translateY(-6px) rotate(-.4deg); } 60%{ transform:translateY(-2px) rotate(.25deg); } }
    @keyframes dvlPop{ from{ opacity:0; scale:.5; } to{ opacity:1; scale:1; } }
    @keyframes dvlBob{ 0%,100%{ transform:translateY(0); } 50%{ transform:translateY(-12px); } }
    @keyframes dvlRing{ to{ stroke-dashoffset:27.1; } }
    @keyframes dvlBar{ from{ transform:scaleY(0); } to{ transform:scaleY(1); } }
    @keyframes dvlBarPulse{ 0%,100%{ transform:scaleY(1); } 50%{ transform:scaleY(.82); } }
    @keyframes dvlPing{ 0%{ box-shadow:0 0 0 0 rgba(217,166,58,.6); } 80%,100%{ box-shadow:0 0 0 10px rgba(217,166,58,0); } }
    @keyframes dvlPingG{ 0%{ box-shadow:0 0 0 0 rgba(31,161,90,.55); } 80%,100%{ box-shadow:0 0 0 12px rgba(31,161,90,0); } }
    @keyframes dvlPingW{ 0%{ box-shadow:0 10px 26px rgba(37,211,102,.5),0 0 0 0 rgba(37,211,102,.55); } 70%,100%{ box-shadow:0 10px 26px rgba(37,211,102,.5),0 0 0 16px rgba(37,211,102,0); } }
    @keyframes dvlParticle{ 0%{ opacity:0; transform:translate(0,0); } 15%{ opacity:.9; } 100%{ opacity:0; transform:translate(var(--x),-95vh); } }
    @keyframes dvlTicker{ to{ transform:translateX(-50%); } }
    @keyframes dvlFlow{ to{ background-position:-200% 0; } }
    @keyframes dvlSkeleton{ to{ background-position:-220% 0; } }
    @keyframes dvlBrand{ 0%,20%{ --brand:#8B1E2D; } 25%,45%{ --brand:#1E3A8A; } 50%,70%{ --brand:#0F766E; } 75%,95%{ --brand:#6D28D9; } 100%{ --brand:#8B1E2D; } }
    @keyframes dvlSwatch{ 0%{ box-shadow:0 0 0 2px #fff,0 0 0 4px var(--c); transform:scale(1.15); } 25%,100%{ box-shadow:0 0 0 2px #fff,0 0 0 3px transparent; transform:none; } }

    /* ---------- phone app (update 8): CSS-only phone showing the saved, offline view ---------- */
    § .papp{ display:grid; grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr); gap:clamp(32px,5vw,80px); align-items:start; }
    § .papp h2{ font-size:clamp(28px,3vw,44px); line-height:1.14; }
    § .papp-list .ico{ flex:none; }
    § .papp > *{ min-width:0; }
    § .papp .def{ font-size:18.5px; line-height:1.75; color:var(--body); margin-bottom:26px; }
    § .papp-list{ display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; }
    § .papp-list li{ display:flex; gap:14px; align-items:flex-start; padding:18px; background:#fff; border:1px solid var(--line); border-radius:16px; transition:transform .4s var(--ease), box-shadow .4s var(--ease); }
    § .papp-list li:hover{ transform:translateY(-3px); box-shadow:0 18px 36px -24px rgba(22,26,38,.45); }
    § .papp-list h3{ font-size:16.5px; margin-bottom:4px; } § .papp-list p{ font-size:14.5px; line-height:1.6; color:var(--muted); }
    § .papp-steps{ margin-top:22px; display:grid; gap:8px; }
    § .papp-steps li{ font-size:15px; color:var(--muted); line-height:1.6; } § .papp-steps b{ color:var(--ink); font-weight:700; }
    § .phone-stage{ position:sticky; top:96px; display:flex; justify-content:center; padding:clamp(18px,3vw,36px); }
    § .phone-stage::before{ content:""; position:absolute; inset:6% 4%; border-radius:40px; background:radial-gradient(70% 70% at 50% 30%,color-mix(in srgb,var(--gold) 34%,transparent),transparent 72%),var(--paper); }
    § .phone{ position:relative; width:min(300px,100%); border-radius:38px; padding:12px; background:var(--ink); box-shadow:0 40px 70px -36px rgba(22,26,38,.65); animation:dvlFloat 7s ease-in-out infinite; }
    § .phone-screen{ border-radius:28px; overflow:hidden; background:#F6F5F3; min-height:520px; font-size:12.5px; color:var(--body); }
    § .phone-bar{ display:flex; justify-content:space-between; padding:10px 18px 6px; font-size:11px; font-weight:700; color:var(--ink); }
    § .phone-off{ display:flex; gap:8px; align-items:flex-start; padding:9px 14px; background:#FBEFD9; border-top:1px solid var(--line); border-bottom:1px solid var(--line); font-size:11.5px; line-height:1.45; color:var(--muted); }
    § .phone-off b{ color:var(--ink); }
    § .phone-off svg{ flex:none; margin-top:1px; color:var(--brass); }
    § .phone-head{ display:flex; align-items:center; gap:10px; padding:14px 16px 6px; }
    § .phone-head img{ width:28px; height:28px; border-radius:8px; }
    § .phone-head strong{ font-family:var(--head); font-size:14.5px; color:var(--ink); }
    § .phone-card{ margin:10px 12px 0; padding:12px 14px; background:#fff; border:1px solid var(--line); border-radius:14px; }
    § .phone-card h4{ font-size:12px; text-transform:uppercase; letter-spacing:.06em; color:var(--muted); margin-bottom:8px; font-family:'Manrope',system-ui,sans-serif; font-weight:800; }
    § .phone-row{ display:flex; justify-content:space-between; gap:10px; padding:6px 0; border-top:1px solid rgba(22,26,38,.07); }
    § .phone-row:first-of-type{ border-top:0; }
    § .phone-row span:last-child{ color:var(--muted); white-space:nowrap; }
    § .phone-chip{ display:inline-block; font-style:normal; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; background:#E7F4EC; color:#1F6B3B; }
    § .phone-money{ font-family:var(--head); font-size:20px; font-weight:800; color:var(--ink); }
    @keyframes dvlFloat{ 0%,100%{ transform:translateY(0); } 50%{ transform:translateY(-10px); } }
    @media (max-width:980px){ § .papp{ grid-template-columns:minmax(0,1fr); } § .phone-stage{ position:relative; top:auto; } § .phone{ width:min(270px,100%); } § .phone-screen{ min-height:0; } }
    @media (max-width:560px){ § .papp-list{ grid-template-columns:minmax(0,1fr); } § .papp .def{ font-size:17px; } }

    /* download the apps (update 25) */
    § .dl-grid{ display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:20px; align-items:start; }
    § .dl-card{ padding:clamp(22px,2.2vw,30px); display:flex; flex-direction:column; scroll-margin-top:96px; }
    § .dl-top{ display:flex; gap:14px; align-items:center; margin-bottom:12px; } § .dl-top .ico{ margin-bottom:0; flex:none; }
    § .dl-plat{ font-size:13px; font-weight:800; letter-spacing:.06em; text-transform:uppercase; color:var(--brass); }
    § .dl-card h3{ font-size:20px; margin:2px 0 0; }
    § .dl-meta{ font-size:14.5px; color:var(--muted); margin-bottom:16px; } § .dl-meta span{ white-space:nowrap; }
    § .dl-card .btn{ width:100%; }
    § .dl-alt{ margin-top:10px; font-size:14px; color:var(--muted); } § .dl-alt a{ color:var(--maroon); font-weight:700; }
    § .dl-steps{ margin-top:18px; padding-top:16px; border-top:1px solid var(--line); display:grid; gap:10px; counter-reset:dl; }
    § .dl-steps li{ position:relative; padding-left:34px; font-size:15px; line-height:1.6; color:var(--body); counter-increment:dl; }
    § .dl-steps li::before{ content:counter(dl); position:absolute; left:0; top:1px; display:grid; place-items:center; width:24px; height:24px; border-radius:50%; font-size:13px; font-weight:800; color:var(--maroon); background:color-mix(in srgb,var(--maroon) 10%,#fff); border:1px solid color-mix(in srgb,var(--maroon) 22%,#fff); }
    § .dl-note{ margin-top:22px; display:flex; gap:12px; align-items:flex-start; padding:16px 20px; border-radius:16px; background:#fff; border:1px solid var(--line); font-size:15.5px; line-height:1.65; color:var(--muted); max-width:980px; }
    § .dl-note svg{ flex:none; margin-top:3px; color:var(--brass); }
    @media (max-width:1060px){ § .dl-grid{ grid-template-columns:repeat(2,minmax(0,1fr)); } }
    @media (max-width:700px){ § .dl-grid{ grid-template-columns:minmax(0,1fr); } }

    /* mobile polish */
    § .hero-grid > *, § .answer > *, § .spot > *, § .ident > *, § .proof > *{ min-width:0; }
    § .hero-visual, § .spot > div{ max-width:100%; }
    @media (max-width:980px){ § .nav-right .btn-wa{ display:none; } }
    @media (max-width:560px){
      § { font-size:16px; }
      § .wrap{ padding:0 18px; }
      § .nav{ padding:10px 0; gap:10px; } § .brand img{ height:34px; } § .brand span{ font-size:19px; }
      § .nav-right .btn-maroon{ min-height:46px; padding:10px 16px; font-size:15px; }
      § .hero h1{ font-size:clamp(31px,9vw,40px); }
      § .hero .lede{ font-size:16.5px; } § .hero-ctas{ flex-direction:column; }
      § .ticker span{ font-size:13px; gap:20px; padding-right:20px; }
      § section{ padding:56px 0; } § section.hero{ padding:0; } § .sec-head{ margin-bottom:28px; } § .sec-head p{ font-size:16.5px; }
      § .answer .def{ font-size:17.5px; } § .facts div{ padding:12px 16px; }
      § .mod, § .card, § .how li{ padding:22px 18px; } § .mod h3{ font-size:22px; } § .mod li{ font-size:14px; padding:7px 12px; }
      § .steps li{ gap:14px; } § .steps h3{ font-size:18px; }
      § .switch{ display:flex; width:100%; } § .switch button{ flex:1; min-height:44px; }
      § .faq details{ padding:0 16px; } § .faq summary{ font-size:16.5px; padding:16px 0; min-height:56px; } § .faq details p{ font-size:16px; }
      § .cta{ padding:30px 20px; border-radius:18px; } § .cta .btn{ width:100%; }
      § .foot-cols{ flex-direction:column; gap:26px; } § .foot-cols a{ padding:4px 0; }
      § .legal{ flex-direction:column; }
      § footer{ padding-bottom:96px; }
      § .wa-float{ left:12px; bottom:calc(12px + env(safe-area-inset-bottom)); width:50px; height:50px; }
      § .dv-chat-fab{ right:12px; bottom:calc(12px + env(safe-area-inset-bottom)); width:50px; height:50px; }
      § .dv-chat{ right:10px; bottom:calc(74px + env(safe-area-inset-bottom)); width:calc(100vw - 20px); height:min(520px,calc(100dvh - 110px)); }
    }
    @media (hover:none){ § .btn:hover, § .mod:hover, § .card:hover, § .proof li:hover{ transform:none; } }
    @media (min-width:1700px){ § { font-size:19px; } § .wrap{ max-width:1560px; } }
    @media (prefers-reduced-motion:reduce){
      § *, § *::before, § *::after{ animation:none !important; transition:none !important; }
      § .wave-gold{ stroke-dashoffset:0; } § .pring .bar{ stroke-dashoffset:27.1; } § .particles{ display:none; }
    }
  `.replace(/§/g, ".doravo-landing");

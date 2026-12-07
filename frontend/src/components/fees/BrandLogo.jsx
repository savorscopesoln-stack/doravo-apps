/* Small bank / channel logo for the fees screens. Renders nothing when the brand is unknown,
   so an unmapped bank never shows a wrong or broken image. Assets: /public/payment-brands. */
import React from "react";
import { PAYMENT_BRANDS, brandLogo } from "../../utils/paymentBrands";

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const BY_NAME = Object.values(PAYMENT_BRANDS).reduce((m, b) => { m[norm(b.name)] = b.key; m[norm(b.short)] = b.key; return m; }, {});

/** Work out the brand key from a payment row, a bank row, a channel string or a plain key. */
export function brandKeyFor(x) {
  if (!x) return null;
  if (typeof x === "string") {
    const k = x.toLowerCase();
    if (PAYMENT_BRANDS[k]) return k;
    if (BY_NAME[norm(x)]) return BY_NAME[norm(x)];
    if (/mpesa|m-pesa|stk|c2b|daraja/.test(k)) return "mpesa";
    if (/pesapal|card/.test(k)) return "pesapal";
    if (/pesalink/.test(k)) return "pesalink";
    return null;
  }
  const direct = [x.bankKey, x.bank_key, x.bank, x.key].find((v) => typeof v === "string" && PAYMENT_BRANDS[v.toLowerCase()]);
  if (direct) return direct.toLowerCase();
  if (x.bankName && x.bankName !== "M-Pesa") { const k = brandKeyFor(x.bankName); if (k) return k; }
  return brandKeyFor(x.channel) || brandKeyFor(x.bankName) || null;
}

export default function BrandLogo({ of, height = 22, style }) {
  const key = brandKeyFor(of);
  const src = key && brandLogo(key);
  if (!src) return null;
  return <img src={src} alt="" aria-hidden="true" loading="lazy" height={height} style={{ height, width: "auto", maxWidth: 64, objectFit: "contain", flex: "none", ...style }} />;
}

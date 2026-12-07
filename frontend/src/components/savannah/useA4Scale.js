import { useLayoutEffect, useState } from "react";
import { A4W } from "./savannahTokens";

/* Scale for an A4 sheet so it fits the width of `ref`'s element (update 21). Never wider than `max`. */
export default function useA4Scale(ref, max = 1, min = 0.3) {
  const [scale, setScale] = useState(max);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => {
      const w = el.clientWidth || A4W;
      const next = Math.max(min, Math.min(max, w / A4W));
      setScale((prev) => (Math.abs(prev - next) > 0.002 ? next : prev));
    };
    const raf = requestAnimationFrame(measure);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(el);
    else window.addEventListener("resize", measure);
    return () => { cancelAnimationFrame(raf); if (ro) ro.disconnect(); else window.removeEventListener("resize", measure); };
  }, [ref, max, min]);
  return scale;
}

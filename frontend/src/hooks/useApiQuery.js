import { useCallback, useEffect, useRef, useState } from "react";

/* =========================================================
   useApiQuery — stale-while-revalidate for a page's main data.

   `API.get` already answers repeat/prefetched requests from memory, but a plain await only
   ever delivers ONE result. This hook delivers two: it paints the last result it has for this
   key immediately (so a revisited page is never blank), then re-asks the server in the
   background and swaps in the fresh data if it differs.

     const { data, loading, refreshing, error, refetch } = useApiQuery(
       "students:list",                       // unique key (include any filters)
       () => API.get("/records", { params }), // must resolve an axios-like response
       { select: (res) => res.data.records || [] }
     );

   • `loading`    true only on the very first load of a key (nothing to show yet)
   • `refreshing` true while a background re-check is running
   • `refetch()`  forces a fresh request (use after a save)
   Results live in memory for this tab only and are dropped when the login token changes.
========================================================= */
const memo = new Map(); // `${session}|${key}` -> { data, at }
let memoSession = null;
const sessionId = () => { try { return (localStorage.getItem("token") || "anon").slice(-24); } catch { return "anon"; } };
const MAX = 60;

const scoped = (key) => {
  const sid = sessionId();
  if (memoSession !== sid) { memo.clear(); memoSession = sid; }
  return `${sid}|${key}`;
};

export function clearQueryMemo() { memo.clear(); }

export default function useApiQuery(key, fetcher, { select, enabled = true, maxAgeMs = 5 * 60 * 1000 } = {}) {
  const mk = scoped(key);
  const cached = memo.get(mk);
  const fresh = cached && Date.now() - cached.at < maxAgeMs ? cached : null;

  const [data, setData] = useState(fresh ? fresh.data : undefined);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(enabled && !fresh);
  const [refreshing, setRefreshing] = useState(false);

  const fetcherRef = useRef(fetcher);
  const selectRef = useRef(select);
  fetcherRef.current = fetcher;
  selectRef.current = select;
  const seq = useRef(0);

  const run = useCallback(async (hasData) => {
    const mine = ++seq.current;
    hasData ? setRefreshing(true) : setLoading(true);
    try {
      const res = await fetcherRef.current();
      if (mine !== seq.current) return; // a newer request superseded this one
      const out = selectRef.current ? selectRef.current(res) : res.data;
      memo.set(mk, { data: out, at: Date.now() });
      while (memo.size > MAX) memo.delete(memo.keys().next().value);
      setData(out);
      setError(null);
    } catch (e) {
      if (mine !== seq.current) return;
      setError(e); // keep showing the stale data, if any
    } finally {
      if (mine === seq.current) { setLoading(false); setRefreshing(false); }
    }
  }, [mk]);

  useEffect(() => {
    if (!enabled) return undefined;
    const c = memo.get(mk);
    setData(c ? c.data : undefined);
    run(!!c);
    return () => { seq.current += 1; }; // ignore results that arrive after unmount / key change
  }, [mk, enabled, run]);

  const refetch = useCallback(() => run(memo.has(mk)), [run, mk]);

  return { data, loading, refreshing, error, refetch };
}

import { useEffect, useMemo, useState } from "react";
import { applyLivePrices } from "../lib/livePrices";

const REFRESH_MS = 60 * 60 * 1000;

// Loads data.json, then overlays live prices. If live prices are unavailable
// the dataset's own prices stay in place.
export function useLiveData() {
  const [base, setBase] = useState(null);
  const [prices, setPrices] = useState(null);
  const [pricesFetchedAt, setPricesFetchedAt] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let lastFetch = 0;

    fetch(`${process.env.PUBLIC_URL}/data.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status} loading data.json`);
        return r.json();
      })
      .then((d) => !cancelled && setBase(d))
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));

    const refreshPrices = () => {
      if (document.visibilityState === "hidden" || Date.now() - lastFetch < REFRESH_MS) return;
      lastFetch = Date.now();
      fetch(`${process.env.PUBLIC_URL}/api/v1/live-prices`)
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((d) => {
          if (!cancelled && d.prices) {
            setPrices(d.prices);
            setPricesFetchedAt(d.fetched_at || null);
          }
        })
        .catch((e) => console.warn("Live prices unavailable, showing saved prices:", e.message));
    };
    refreshPrices();
    document.addEventListener("visibilitychange", refreshPrices);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", refreshPrices);
    };
  }, []);

  const data = useMemo(() => (base && prices ? applyLivePrices(base, prices, pricesFetchedAt) : base), [base, prices, pricesFetchedAt]);
  return { data, error, loading };
}

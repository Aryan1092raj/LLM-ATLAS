import React, { useState } from "react";
import "./AdminPage.css";

const RANGES = [[1, "24 hours"], [7, "7 days"], [30, "30 days"]];
const LISTS = [["pages", "Top pages"], ["referrers", "Where visits come from"], ["countries", "Countries"], ["devices", "Devices"]];

/** Unlinked page with visitor numbers. The server checks the password; nothing here is secret. */
export default function AdminPage() {
  const [password, setPassword] = useState("");
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async (days) => {
    setBusy(true);
    setError("");
    try {
      const resp = await fetch(`/api/admin/stats?days=${days}`, { headers: { Authorization: `Bearer ${password}` } });
      const body = await resp.json();
      if (!resp.ok) throw new Error(body.error);
      setStats(body);
    } catch (err) {
      setError(err.message || "Could not load the numbers.");
    } finally {
      setBusy(false);
    }
  };

  if (!stats) {
    return (
      <form className="admin__login clay clay--lg" onSubmit={(e) => { e.preventDefault(); load(7); }}>
        <h1>Admin</h1>
        <label htmlFor="admin-password">Password</label>
        <div className="field">
          <input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <button className="btn btn--accent" disabled={busy}>{busy ? "Checking…" : "Show visitors"}</button>
        {error && <p role="alert" className="admin__error">{error}</p>}
      </form>
    );
  }

  const peak = Math.max(1, ...stats.byDay.map((d) => d.views));
  return (
    <div className="section">
      <h1>Visitors</h1>
      <div className="admin__ranges" role="group" aria-label="Period">
        {RANGES.map(([days, label]) => (
          <button key={days} className={`btn ${stats.days === days ? "btn--accent" : "btn--ghost"}`} aria-pressed={stats.days === days} disabled={busy} onClick={() => load(days)}>
            {label}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="admin__error">{error}</p>}

      {stats.total.views === 0 && (
        <p role="status" className="admin__note">
          Cloudflare recorded no visits in this period. If people did visit, Web Analytics is off: in the Cloudflare dashboard open Workers &amp; Pages, llm-atlas, Metrics, press Enable under Web Analytics, then deploy again. Earlier visits were not recorded.
        </p>
      )}

      <div className="admin__totals">
        <div className="clay"><strong>{stats.total.visits.toLocaleString()}</strong> visits</div>
        <div className="clay"><strong>{stats.total.views.toLocaleString()}</strong> page views</div>
      </div>
      <p className="admin__note">A visit is a page view that came from another site or a direct link. One person can make several visits.</p>

      <section className="clay admin__panel">
        <h2>Page views per day</h2>
        <ol className="admin__days">
          {stats.byDay.map((d) => (
            <li key={d.label}>
              <span>{d.label}</span>
              <span className="admin__bar" style={{ width: `${(d.views / peak) * 100}%` }} aria-hidden="true" />
              <span>{d.views.toLocaleString()}</span>
            </li>
          ))}
        </ol>
        {!stats.byDay.length && <p>No visits recorded in this period.</p>}
      </section>

      <div className="admin__lists">
        {LISTS.map(([key, title]) => (
          <section key={key} className="clay admin__panel">
            <h2>{title}</h2>
            <table>
              <thead><tr><th scope="col">Name</th><th scope="col">Views</th><th scope="col">Visits</th></tr></thead>
              <tbody>
                {stats[key].map((r) => (
                  <tr key={r.label}><td>{r.label || "Direct or unknown"}</td><td>{r.views.toLocaleString()}</td><td>{r.visits.toLocaleString()}</td></tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { isActive, type Health, type RunSummary } from "../api";
import { activeProviders } from "../options";
import { plural, relativeTime, STATE_LABELS } from "../format";
import { NEEDS_YOU } from "../notify";

interface Props {
  health: Health | null;
  healthError: string | null;
  runs: RunSummary[];
  runsError: string | null;
  selectedId: string | null;
  view: "new" | "run" | "settings" | "overview";
  theme: string;
  onNew: () => void;
  onSelect: (id: string) => void;
  onSettings: () => void;
  onOverview: () => void;
  onTheme: () => void;
}


function repoName(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] ?? path;
}

/** Wall clock for the telemetry strip; ticks once a second. */
function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <time className="clock" dateTime={now.toISOString()}>
      {now.toLocaleTimeString("cs-CZ")}
    </time>
  );
}

/** Group runs by repository, newest group first. */
export function groupByRepo(runs: RunSummary[]): { repo: string; runs: RunSummary[] }[] {
  const groups = new Map<string, RunSummary[]>();
  for (const r of runs) {
    const key = r.repo_path || "?";
    const list = groups.get(key);
    if (list) list.push(r);
    else groups.set(key, [r]);
  }
  return [...groups.entries()]
    .map(([repo, list]) => ({ repo, runs: list }))
    .sort((a, b) => Math.max(...b.runs.map((r) => r.updated_at)) - Math.max(...a.runs.map((r) => r.updated_at)));
}

export function Sidebar(p: Props) {
  const [query, setQuery] = useState("");
  // Phone only (CSS): the sidebar folds into one header row; this opens the rest.
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const go = (fn: () => void) => () => {
    // Closing hides the control just pressed; keep keyboard focus on the visible toggle.
    if (open) toggle.current?.focus();
    setOpen(false);
    fn();
  };
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const runs = q ? p.runs.filter((r) => r.title.toLowerCase().includes(q) || r.repo_path.toLowerCase().includes(q)) : p.runs;
    return groupByRepo(runs);
  }, [p.runs, query]);
  const waiting = p.runs.filter((r) => NEEDS_YOU.includes(r.state)).length;
  const active = p.runs.filter((r) => isActive(r.state)).length;
  const h = p.health;

  return (
    <aside className={`sidebar${open ? " open" : ""}`}>
      <div className="brand">
        <span className="logo" aria-hidden="true">◆</span> <span className="brand-name">AI Bridge Studio</span>
      </div>
      <button
        type="button"
        ref={toggle}
        className={`side-toggle${waiting ? " attn" : ""}`}
        aria-expanded={open}
        aria-controls="side-runs"
        onClick={() => setOpen(!open)}
      >
        Úkoly <span className="side-count">{waiting || p.runs.length}</span>
        <span className="sr-only">{waiting ? ` (${waiting} ${plural(waiting, "čeká", "čekají", "čeká")} na tebe)` : ""}</span>
        <span className="chev" aria-hidden="true">▾</span>
      </button>
      <div className="telemetry">
        <span className={`telemetry-live${active ? " on" : ""}`}>
          <span className={`eq${active ? " on" : ""}`} aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          {active ? `pracuje ${active}` : "klid"}
        </span>
        <Clock />
      </div>
      <button type="button" className={`new-task${p.view === "new" ? " on" : ""}`} onClick={go(p.onNew)}>
        Nový úkol
      </button>
      <input
        className="search"
        type="search"
        placeholder="Hledat úkoly…"
        aria-label="Hledat úkoly"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {waiting > 0 && <p className="small waiting">{waiting} {plural(waiting, "čeká", "čekají", "čeká")} na tebe</p>}

      <nav aria-label="Úkoly" className="run-list" id="side-runs">
        {p.runsError && <p className="error small">{p.runsError}</p>}
        {p.runs.length === 0 && !p.runsError && <p className="muted small">Zatím žádné úkoly.</p>}
        {groups.map((g) => (
          <div key={g.repo} className="repo-group">
            <div className="repo-name" title={g.repo}>
              {repoName(g.repo)}
            </div>
            <ul>
              {g.runs.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className={"run-item" + (r.id === p.selectedId ? " selected" : "")}
                    aria-current={r.id === p.selectedId ? "page" : undefined}
                    onClick={go(() => p.onSelect(r.id))}
                    title={STATE_LABELS[r.state] ?? r.state}
                  >
                    <span
                      className={`sdot s-${r.state}${isActive(r.state) ? " busy" : ""}`}
                      aria-label={STATE_LABELS[r.state] ?? r.state}
                    />
                    <span className="run-title">{r.title || "(bez názvu)"}</span>
                    <span className="run-when muted small">{relativeTime(r.updated_at || r.created_at)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="sidebar-foot">
        <div className="health small" title={p.healthError ?? (h?.gateway.error ? `OmniRoute neodpovídá (${h.gateway.error})` : "")}>
          {p.healthError ? (
            <span className="error">Backend nedostupný</span>
          ) : (
            <>
              {h?.gateway.fake ? (
                <span className="badge warn">testovací gateway</span>
              ) : (
                <>
                  <span className="hitem">
                    <span className={`hdot ${h?.gateway.reachable ? "ok" : "bad"}`} aria-hidden="true" /> OmniRoute
                    <span className="sr-only">{h?.gateway.reachable ? " běží" : " neběží"}</span>
                  </span>
                  {h?.gateway.refrakt && (
                    <span className="hitem">
                      <span className={`hdot ${h.gateway.refrakt.reachable ? "ok" : "bad"}`} aria-hidden="true" /> Refrakt
                      <span className="sr-only">{h.gateway.refrakt.reachable ? " běží" : " neběží"}</span>
                    </span>
                  )}
                </>
              )}
              <span className="hitem">
                <span className={`hdot ${h && activeProviders(h.models ?? []).length ? "ok" : "bad"}`} /> soukromé modely
              </span>
            </>
          )}
        </div>
        <div className="foot-buttons">
          <button type="button" className={`small${p.view === "overview" ? " on" : ""}`} onClick={go(p.onOverview)}>
            Přehled
          </button>
          <button type="button" className={`small${p.view === "settings" ? " on" : ""}`} onClick={go(p.onSettings)}>
            Nastavení
          </button>
          <button type="button" className="small" onClick={p.onTheme} aria-label="Přepnout motiv" title="Motiv">
            {p.theme === "dark" ? "☾" : p.theme === "light" ? "☀" : "◐"}
          </button>
          {h && <span className="muted small">v{h.version}</span>}
        </div>
      </div>
    </aside>
  );
}

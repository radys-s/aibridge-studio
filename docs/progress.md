# Progress log

## Časová osa

| Datum čas | Okno/branch | Krok |
|---|---|---|
| 2026-10-27 | bidnej / bidnej/black-october | Bezpečnostní update závislostí po „Black October“ |
| 2026-11-16 | tomas/ux-cyber-dashboard | UX audit (top 10) and the cyber dashboard redesign |
| 2026-11-18 | tomas/ux-* (#11–#15) | UX audit 2026-11 and five fixes: phone layout, Linux repo hint, gateway notice, Czech decision reasons, plurals |

## 2026-10-27 — Bezpečnostní update závislostí (Black October)

**Co a proč:** V říjnu 2026 vyšla vlna kritických zranitelností („Black October“): RCE v PHP a Node.js,
otrávený LiteLLM 1.107.0 na PyPI, kompromitované mezilehlé CA eMudhra (řeší certifi 2026.10.19+),
RCE v Next.js. Projekt prošel `npm audit` / OSV auditem a zranitelné závislosti jsou povýšené.

**Změny:** uv.lock: certifi 2026.10.23, opentelemetry-api 1.45.1, pytest.

**Ověření:** 182 passed / 2 skipped (stejně jako před změnou), OSV 0.

**Co zůstává:** lokální Node 24.18.0 a PHP 8.5.8 na PC jsou zranitelné — aktualizovat na Node 24.22.1+ a PHP 8.5.12+.

## 2026-11-16 — UX audit and cyber dashboard redesign

**What and why:** Tomáš asked for an audit of the app as a real user sees it, then for a
significant visual upgrade: a modern cyber dashboard with animation, hover states and moving
parts. Behaviour, texts and API are unchanged.

**Audit (no code):** five journeys walked at 1280 px and 360 px, light and dark, on a fresh
install and on the scripted gateway. Top 10 friction points were reported to Tomáš. Still open
and not part of this change: project pick leaves the repository empty on Linux (the hint only
matches `C:\` paths), a run can be started with no gateway, the inspector opens below the
thread at 360 px, wrong Czech plurals, English error texts.

**Changes:**
- `frontend/src/styles.css` rewritten on the same class names: navy canvas with a drifting
  grid and two slow glows, cyan / violet accents, HUD panels with corner brackets, mono
  uppercase labels, status chips with a light.
- Motion follows state: the running stage streams, the running step has a light circling its
  border, the header scans while a task works, waiting panels breathe amber, live dots ping,
  views and cards fade up, tiles and meters fill on load, buttons lift and glow on hover.
- Small markup: a telemetry strip in the sidebar (clock, activity bars that move only while a
  task runs), an acceptance meter on Přehled and per model, a class on the active thread header.
- Dark is the default theme; the toggle still offers system and light. Light got the same
  design on a pale canvas.
- Everything stops under `prefers-reduced-motion`. No new dependencies.

**Numbers:** text styles failing contrast: about 8 → 0 in light and 3 → 0 in dark (WCAG AA, measured on
every main screen); controls under 44 px at 360 px: about 20 → 0 (inline links excepted);
page overflow at 360 px: 0 before and after. Built CSS 21.4 → 39.3 kB (5.1 → 8.6 kB gzip). Composer
ready in 0.2–0.4 s before and after.

**Verification:** `tsc`, 24 Vitest, build. Playwright on Linux: 8 passed, 3 failed, all three
on the repository hint above (the backend, untouched here, returns no hint for a POSIX path).
A scripted walk through draft, approval,
accepted run, memory write and apply passed in both themes and at both widths.
An independent review found two moving light strips that added scroll overflow and two
animations that repainted large panels every frame; all fixed (strips stop at the edge, the
running card rotates a pseudo-element, the waiting glow animates opacity only).

**Next:** fix the repository hint on Linux (turns E2E green there), a notice when no gateway
answers, scroll to the inspector on phones, a shared Czech plural helper, Czech error texts.

## 2026-11-18 — UX audit 2026-11 and five fixes (v0.6.0)

**What and why:** Tomáš asked for Studio to be clearly better to use for a real person: fewer
steps, fewer errors, clearer screens, no new features. The audit (`docs/ux-audit-2026-11.md`)
walked first start, creating a task, progress, plan / diff / tests / review, a failed run,
Přehled and Nastavení at 1280 px and 360 px, dark and light, on hub2 with a fresh install, the
scripted gateway and one small real task through live Refrakt. It ranked ten friction points;
the top five, all S or M, were fixed in one PR each, each reviewed independently before merge.

**Changes:**
- #11 Phone: the task list was 14 px high at 360 px (tasks could not be opened) and Podrobnosti
  opened the inspector ~2,900 px off-screen. The list has its own room; opening the panel scrolls
  its top into view. New E2E `phone.spec.ts`.
- #12 Picking a project fills Repozitář from POSIX paths too (was Windows-only). Never offers
  `//host/share` (an SMB probe on Windows) or the vault itself. Neutral placeholder.
- #13 With no gateway answering, the composer says what to start and Spustit creates no run
  (it used to create one that failed in 64 ms with an English error). The sidebar lists Refrakt.
- #14 Decision reasons are explained in Czech and name the button to press; the runner's text
  stays under "Technický detail".
- #15 One Czech plural helper replaces three ad-hoc ones ("1 záznamů", "2 čeká na tebe" …).

**Numbers (before → after):**

| Journey | Before | After |
|---|---|---|
| First start without a gateway | 3 actions, then a dead run with an English error | told on load, 0 dead runs |
| Continue a project on Linux | 3 actions + typing the full path | 2 actions |
| Open a task on a phone | not possible | 1 tap |
| Open details on a phone | 1 tap + 4–5 swipes | 1 tap |
| A run waiting for a decision | English internals, guess among 3–4 buttons | Czech reason naming the button |

Playwright on Linux 8/11 → 12/12; Vitest 24 → 40; pytest 190 passed / 6 skipped; CSS 39.3 →
39.6 kB, JS 298 → 304 kB (93.6 kB gzip).

**What worked:** walking the app as a first-time user on a fresh data dir found the two worst
problems in minutes (the dead run, the invisible list); one live Refrakt run found the review
contract failure that the scripted gateway never hits. Independent review of every PR found real
issues each time: a flaky test, an SMB probe and the vault offered as a repo, explanations naming
buttons the bar did not show.

**Next:** stop the thread auto-scroll from pulling the inspector away during a live run (F4b);
a compact phone sidebar so the composer starts on the first screen (F8); a "Brána" section in
Settings with Refrakt setup (F9); ask models for Czech plan / review text (F10); refuse the vault
as a typed repository path in `create_task` (found in review of #12).


## 2026-12-21 — UX next steps F4b, F8, F9 and the vault guard

Four of the five next steps from the November audit, one commit each on `tomas/ux-next-steps`
(branched off `main`: `tomas/wip-v07-memory` shares no ancestor with `main`, and the steps
target `main`'s code).

**Changes:**
- F4b Live thread no longer drags the inspector away. A shared `useFollowEnd` hook follows the
  end of the thread only while the reader is at the end, measured against the real scroll
  container (`main.main` at ≤ 1100 px, not the window), and re-arms after a resize or when a
  collapsed agent log is reopened. `overflow-anchor: none` on the split thread stops the
  browser's scroll anchoring from moving the page. New E2E `follow.spec.ts` (2 cases).
- F8 Phone sidebar folds into one header row with an "Úkoly" toggle and a count; picking a task
  closes it and keeps keyboard focus on the toggle. At 390 × 844 the composer's Spustit is on
  the first screen (sidebar < 80 px high).
- F9 Settings has a "Brána" section: OmniRoute and Refrakt state, and when Refrakt is not
  configured a three-step "Jak připojit Refrakt" (`REFRAKT_GATEWAY_TOKEN`,
  `STUDIO_REFRAKT_URL`, restart). Refrakt model rows say "Refrakt nepřipojený / nedostupný" or
  "Chybí klíč v Refraktu" instead of OmniRoute's wording. New E2E `settings.spec.ts`.
- `create_task` answers 422 when the typed repository is the Obsidian vault, inside it, or
  contains it. pytest case for all three plus a sibling path; E2E case from the composer.

**Numbers:** Playwright 12 → 17 (all green on Linux); Vitest 40; pytest 192 passed / 6
skipped; ruff and mypy clean. CSS 39.6 → 40.3 kB (8.9 kB gzip), JS 304 → 308 kB (94.8 kB gzip).

**What worked:** writing each E2E case so it fails on the old code first. The first resize test
passed on the broken hook (a 10 px shrink stayed inside the slack); 40 px made it discriminate.
Free-worker review found a real latch bug in the first F4b hook and three F8/F9 issues (Refrakt
blocked-state precedence, wrong setup label, lost focus), all fixed.

**What didn't:** the vault E2E case first asserted "no runs at all", which broke when the other
specs had already created runs on the shared server; it now checks that no run points at the
vault. `tomas/wip-v07-memory` builds but fails 4 pytest cases and mypy on Linux (Windows-only
APIs); not checked on Windows.

**Next:** ask models for Czech plan and review text (F10); decide how `wip-v07-memory` gets
back onto `main` (rebase or port, since there is no merge base).

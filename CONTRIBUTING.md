# Contributing to SmartRoom

Thanks for your interest in contributing. This document explains the process for reporting issues, proposing changes, and submitting pull requests to the SmartRoom project.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Reporting Bugs](#reporting-bugs)
- [Suggesting Features](#suggesting-features)
- [Development Setup](#development-setup)
- [Code Style](#code-style)
- [Commit Conventions](#commit-conventions)
- [Pull Request Process](#pull-request-process)
- [Hardware Changes](#hardware-changes)

---

## Code of Conduct

Be respectful. Assume good faith. This is an academic project — explanations and learning are valued over being right.

---

## Reporting Bugs

Before opening an issue, check the existing issues to avoid duplicates. When you file a bug, include:

- **Environment** — browser + OS for web issues, ESP32 board variant + Arduino IDE version for firmware issues.
- **Steps to reproduce** — minimal sequence that triggers the problem.
- **Expected vs actual behavior** — what should happen vs what does.
- **Logs** — browser console output, ESP32 serial monitor output, MQTT log tab contents. Redact credentials.
- **Hardware setup** (firmware bugs) — which sensors/relays connected, voltage divider state, photo if helpful.

Use the issue title format: `[component] short description` — for example, `[firmware] DHT11 returns NaN after MQTT reconnect`.

---

## Suggesting Features

Open an issue describing:

- The problem you're trying to solve (not just the proposed solution).
- Why existing functionality is insufficient.
- Rough implementation sketch if you have one — but stay open to alternatives.

For features that change the MQTT topic contract or `lib/constants.ts` thresholds, both the firmware and the web side must be updated together. Flag this in the proposal.

---

## Development Setup

### Web Dashboard

```bash
git clone https://github.com/winsznx/EEE-405-Grp-1.git
cd EEE-405-Grp-1
npm install
cp .env.local.example .env.local   # if available; otherwise create .env.local
# fill in NEXT_PUBLIC_MQTT_BROKER_URL, NEXT_PUBLIC_MQTT_USERNAME, NEXT_PUBLIC_MQTT_PASSWORD
npm run dev
```

Verify with `npx tsc --noEmit` — TypeScript must compile clean before opening a PR.

### ESP32 Firmware

Open `SmartRoom.ino` in Arduino IDE. Install required libraries (see `README.md` § 4). Fill in WiFi, HiveMQ, and Sinric Pro credentials in the placeholder defines. Upload to an ESP32 Dev Module.

### Enclosure

Open `enclosure/smartroom_enclosure.py` in FreeCAD via **Macro → Execute Macro**. STLs are written next to the script.

---

## Code Style

### TypeScript / React

- Strict mode is on. No `any`, no `@ts-ignore`, no `@ts-expect-error`.
- Prefer derived values over `useState + useEffect`.
- Client-only code uses the `"use client"` directive.
- Tailwind utility classes reference CSS variables defined in `app/globals.css` — never hardcode hex values.
- One component per file unless the component is small and used in only one place.

### Arduino / C++

- All MQTT topic strings live as `#define TOPIC_*` and must match `lib/mqtt.ts` `TOPICS` character-for-character.
- All thresholds (`PRESENCE_THRESHOLD_CM`, `TEMP_FAN_THRESHOLD`) must match `lib/constants.ts`. Update both sides together.
- Relay state changes go through `setLight()` / `setFan()` — these are the single source of truth and prevent feedback loops between MQTT and Sinric.
- Never block in `loop()` for more than a few hundred ms outside the connect-retry path.

### FreeCAD Python

- All dimensions parameterized at the top of the file. Magic numbers in the body are bugs.
- Run `python3 -c "import ast; ast.parse(open('enclosure/smartroom_enclosure.py').read())"` before committing — basic syntax check.

---

## Commit Conventions

Commit subjects use prefix tags:

| Prefix | Use for |
|---|---|
| `feat:` | New user-facing functionality |
| `fix:` | Bug fix |
| `chore:` | Build, deps, tooling, gitignore |
| `docs:` | README, CONTRIBUTING, comments |
| `refactor:` | Internal change with no behavior difference |
| `security:` | Credential or vulnerability fix |
| `style:` | Formatting only |

Subject under 72 characters. Body explains *why*, not *what* (the diff shows what). Wrap body at 72 columns.

**Do not** include `Co-authored-by:` trailers unless someone other than you actually wrote part of the patch.

**Do not** commit `.env.local` or any file containing real WiFi, MQTT, or Sinric credentials. The `.gitignore` already covers `.env*.local` — do not weaken it.

Example:

```
fix: prevent stale-closure bug in toggleLight

useCallback was capturing the initial deviceState, so rapid toggles
sent the same payload twice. Switched to a ref so the latest value
is read at click time.
```

---

## Pull Request Process

1. Fork the repo and create a topic branch off `master`.
2. Make focused changes — one logical change per PR. If you find unrelated bugs, open separate PRs.
3. Run before pushing:
   - `npx tsc --noEmit` — must exit 0.
   - `npm run build` — must succeed.
   - For firmware changes, compile in Arduino IDE.
4. Update documentation (`README.md`, inline comments) if behavior or setup changes.
5. Open a PR with:
   - **What** — one paragraph summary.
   - **Why** — motivation or linked issue.
   - **Test plan** — how a reviewer can verify.
   - **Risks** — anything that could regress.
6. Address review feedback in new commits. Squash only if requested.
7. Once approved, the maintainer merges. Don't merge your own PRs.

---

## Hardware Changes

Changes to wiring or pin assignments require:

- Update to `SmartRoom.ino` `#define PIN_*` block.
- Update to the wiring table in `README.md` § 5.
- Note in the PR whether the change is backward-compatible with existing builds.

If you change a sensor or relay model, document the new datasheet reference in the PR description.

---

## Questions

Open a discussion or issue. For project-academic questions (grading, deadlines, team coordination), contact the team directly rather than the public issue tracker.

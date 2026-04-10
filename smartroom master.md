# SMARTROOM — Master Architecture & Agent Specification

**The LLM Agent Source of Truth Document**

Version 1.0 · EEE 405 IoT & Embedded Systems · 2025

---

> **CRITICAL FOR LLM AGENTS:** This document is the single source of truth for building SmartRoom. Every section is prescriptive, not suggestive. Do not deviate from file paths, component names, MQTT topic keys, or CSS variable names defined here. Build in the exact task order defined in Section 8. Do not skip sections. When a task references a section, re-read that section before writing a single line of code.

---

## Section Index

| Section | Content |
|---------|---------|
| 0 | Agent operating rules |
| 1 | Project overview and constraints |
| 2 | Tech stack — non-negotiable |
| 3 | File and folder structure — complete |
| 4 | Design system — tokens, typography, motion |
| 5 | MQTT layer — config, topics, hook spec |
| 6 | Page specifications — landing, login, dashboard |
| 7 | ESP32 firmware specification |
| 8 | Agent task breakdown — build order |
| 9 | Verification checklist |

---

## 0. Agent Operating Rules

- **Re-read the relevant section before starting each task.** Do not rely on what you think a section says.
- **Never generate placeholder components.** Every component built must match the spec in Section 6 exactly.
- **TypeScript strict mode is on.** Every prop, state value, and function parameter must be typed. No `any`.
- **After every task:** verify TypeScript compiles (`tsc --noEmit`), the page renders without console errors, and all imports resolve.
- **Context budget:** If context window is approaching limit mid-task, finish the current file, write a 3-line status comment at the top of `AGENT_PROGRESS.md`, and stop. The next session reads that file first.
- **`AGENT_PROGRESS.md` format:** `COMPLETED: [task id + file list] | NEXT: [task id] | BLOCKERS: [none or description]`
- **Never inline long objects in component files.** MQTT config stays in `lib/mqtt.ts`. CSS variables stay in `app/globals.css`. ABI-equivalent constants stay in `lib/constants.ts`.
- **Never use `localStorage`.** Auth session uses `sessionStorage` key `smartroom_auth`. Nothing else persists client-side.

---

## 1. Project Overview and Constraints

### 1.1 What This Is

SmartRoom is a custom web dashboard that replaces Blynk as the control interface for an ESP32-based room automation system. The browser connects directly to a HiveMQ Cloud MQTT broker over WebSocket. The ESP32 connects to the same broker over TLS. Commands and sensor readings pass through the broker in both directions.

No backend server. No database. No third-party IoT platform dependency. The full system is: browser ↔ HiveMQ ↔ ESP32 ↔ hardware.

### 1.2 What the ESP32 Does

- Reads temperature and humidity from a DHT11/22 sensor every 3 seconds
- Reads room presence via HC-SR04 ultrasonic sensor every 3 seconds
- Runs two automatic rules: presence below 120cm → light on; temperature ≥ 30°C → fan on
- Listens for manual override commands from the web dashboard on `home/light` and `home/fan`
- Publishes sensor readings and relay state confirmations back to the broker

### 1.3 Hard Constraints

- **No `localStorage` anywhere.** Auth uses `sessionStorage`. See Section 0.
- **No SSR for MQTT.** The `useMQTT` hook must be client-only. Use `"use client"` and dynamic import for the `mqtt` package to avoid Node.js module errors during SSR.
- **MQTT topic keys are a contract with the ESP32.** Do not rename any key in `TOPICS` in `lib/mqtt.ts` without updating the Arduino sketch simultaneously. They are listed in Section 5.2.
- **All `mqtt` package imports are dynamic.** Call `await import("mqtt")` inside a `useEffect`. Never import at the module level — it will break the Next.js build.
- **HiveMQ Cloud WebSocket port is 8884, not 1883.** Plain TCP 1883 does not work from a browser.
- **`next.config.js` must include webpack fallbacks** for `net`, `tls`, and `fs`. These Node.js modules are referenced transitively by `mqtt` and will cause build errors without the fallback.

---

## 2. Tech Stack — Non-Negotiable

| Layer | Technology | Version | Note |
|-------|-----------|---------|------|
| Framework | Next.js App Router | 14.2.x | Server components for layout shells; all interactive pages are `"use client"` |
| Language | TypeScript | 5.x strict | `strict: true` in tsconfig |
| Styling | Tailwind CSS + CSS Variables | 3.4.x | Utility classes reference CSS vars, never hardcoded hex |
| MQTT | mqtt (npm) | 5.x | Dynamic import only — never module-level |
| Icons | lucide-react | 0.400.x | No other icon library |
| Fonts | Share Tech Mono + DM Sans | Google Fonts CDN | Loaded via `@import` in `globals.css` |
| Arduino | PubSubClient | 2.8.x | Nick O'Leary — install via Arduino Library Manager |
| Arduino | DHT sensor library | Adafruit | + Adafruit Unified Sensor dependency |

No other dependencies. Do not add packages not listed here without explicit instruction.

---

## 3. File and Folder Structure — Complete

```
smartroom/
├── app/
│   ├── layout.tsx                  ← Root layout, font import, metadata
│   ├── globals.css                 ← CSS variables, Tailwind directives, utility classes
│   ├── page.tsx                    ← Landing page (public, no auth)
│   ├── login/
│   │   └── page.tsx                ← Login page
│   └── dashboard/
│       └── page.tsx                ← Dashboard (auth-guarded on client)
├── lib/
│   ├── mqtt.ts                     ← MQTT_CONFIG, TOPICS map, DeviceState type, useMQTT hook
│   └── constants.ts                ← PRESENCE_THRESHOLD_CM, TEMP_FAN_THRESHOLD, DEMO_CREDENTIALS
├── next.config.js                  ← webpack fallbacks for net/tls/fs
├── tailwind.config.js
├── postcss.config.js
├── tsconfig.json
├── package.json
├── SmartRoom.ino                   ← ESP32 firmware
├── README.md                       ← Setup instructions
└── AGENT_PROGRESS.md               ← Agent session state (create on first task)
```

No `/components/` directory is needed. The three pages are self-contained. If any component exceeds 200 lines or appears in more than one page, extract it to `/components/` at that point and update this spec.

---

## 4. Design System

### 4.1 Aesthetic Direction

**Terminal meets instrumentation dashboard.** Dark background with electric green accent. Monospace for all data, labels, and identifiers. Geometric sans for copy. The UI should feel like something that belongs in a hardware lab or server room — not a consumer app. Every element is functional. Nothing is decorative.

### 4.2 CSS Variables — Define in `app/globals.css` under `:root`

```css
--bg: #050C0A;
--surface: #0A1612;
--card: #0F1F1A;
--border: #1A3028;
--green-glow: #00FF88;
--green-400: #34D399;
--green-500: #10B981;
--amber: #FBBF24;
--red: #F87171;
--text-primary: #E2FFF5;
--text-secondary: #6EAA8C;
--text-muted: #2D5044;
```

**Rule:** Never use a hardcoded hex value in a Tailwind class or inline style. All colors reference these variables.

### 4.3 Typography

| Role | Font | Size | Weight | Usage |
|------|------|------|--------|-------|
| Display | Share Tech Mono | 4.5rem–6rem | 700 | Hero headline |
| Heading | Share Tech Mono | 1.5rem–2rem | 700 | Section headings, card titles |
| Label | Share Tech Mono | 0.65rem–0.75rem | 400 | All-caps section labels, tracking-widest |
| Body | DM Sans | 0.875rem–1rem | 400 | Descriptions, paragraph copy |
| Data | Share Tech Mono | 2rem–3rem | 700 | Sensor readings, metrics |
| UI | DM Sans | 0.75rem–0.875rem | 400–500 | Button labels, table cells |

### 4.4 Tailwind Config Extensions

Extend `theme.colors` with the following aliases so CSS variables can be used as Tailwind utility classes:

```js
colors: {
  bg: "var(--bg)",
  surface: "var(--surface)",
  card: "var(--card)",
  border: "var(--border)",
  "green-glow": "var(--green-glow)",
  "green-400": "var(--green-400)",
  "green-500": "var(--green-500)",
  amber: "var(--amber)",
  red: "var(--red)",
  "text-primary": "var(--text-primary)",
  "text-secondary": "var(--text-secondary)",
  "text-muted": "var(--text-muted)",
}
```

Extend `fontFamily`:

```js
fontFamily: {
  mono: ["'Share Tech Mono'", "monospace"],
  sans: ["'DM Sans'", "sans-serif"],
}
```

### 4.5 Utility Classes — Define in `globals.css`

These must be defined as literal CSS classes, not Tailwind `@apply` chains, because they combine effects not composable via single utilities:

```css
/* Circuit board grid background */
.grid-bg {
  background-image:
    linear-gradient(rgba(0,255,136,0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(0,255,136,0.03) 1px, transparent 1px);
  background-size: 40px 40px;
}

/* Text glow for primary metrics */
.glow-text {
  text-shadow: 0 0 20px rgba(0,255,136,0.5), 0 0 40px rgba(0,255,136,0.2);
}

/* Gradient border using pseudo-element */
.gradient-border {
  position: relative;
}
.gradient-border::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1px;
  background: linear-gradient(135deg, rgba(0,255,136,0.4), transparent, rgba(0,255,136,0.1));
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
}

/* Card hover lift */
.card-hover {
  transition: all 0.2s ease;
}
.card-hover:hover {
  border-color: rgba(0,255,136,0.3);
  box-shadow: 0 0 20px rgba(0,255,136,0.08);
  transform: translateY(-1px);
}
```

---

## 5. MQTT Layer

### 5.1 File: `lib/mqtt.ts`

This file owns all MQTT logic. No other file imports from `mqtt` directly.

**Exports:**

```ts
export const MQTT_CONFIG: {
  brokerUrl: string;   // wss://<cluster>.hivemq.cloud:8884/mqtt
  username: string;
  password: string;
  clientId: string;    // generated: `smartroom_web_${Math.random().toString(16).slice(3)}`
}

export const TOPICS: { [key: string]: string }  // see Section 5.2

export type DeviceState = {
  temperature: number | null;
  humidity: number | null;
  distance: number | null;
  status: string;
  lightOn: boolean;
  fanOn: boolean;
  personDetected: boolean;
}

export type ConnectionStatus = "connecting" | "connected" | "disconnected" | "error"

export function useMQTT(): {
  connectionStatus: ConnectionStatus;
  deviceState: DeviceState;
  log: { time: string; topic: string; payload: string }[];
  toggleLight: () => void;
  toggleFan: () => void;
  publish: (topic: string, payload: string) => void;
}
```

### 5.2 Topic Map — Contract With ESP32

This is a binding contract. Both `lib/mqtt.ts` and `SmartRoom.ino` must use these exact strings.

| Key | Topic String | Direction | Payload |
|-----|-------------|-----------|---------|
| `temperature` | `home/temperature` | ESP32 → Web | Float as string, e.g. `"28.4"` |
| `humidity` | `home/humidity` | ESP32 → Web | Float as string, e.g. `"65.2"` |
| `distance` | `home/distance` | ESP32 → Web | Float as string, e.g. `"82.3"` |
| `status` | `home/status` | ESP32 → Web | Plain string, e.g. `"Room occupied — light auto ON"` |
| `lightState` | `home/light/state` | ESP32 → Web | `"ON"` or `"OFF"` (retained) |
| `fanState` | `home/fan/state` | ESP32 → Web | `"ON"` or `"OFF"` (retained) |
| `lightControl` | `home/light` | Web → ESP32 | `"ON"` or `"OFF"` |
| `fanControl` | `home/fan` | Web → ESP32 | `"ON"` or `"OFF"` |

### 5.3 `useMQTT` Hook Implementation Rules

- `mqtt` is imported via `await import("mqtt")` inside `useEffect`. Never at module level.
- `wifiClient.setInsecure()` is fine for EEE 405. In production, this is replaced with a CA certificate.
- On `message` event: parse payload with `message.toString().trim()`. For numeric topics, call `parseFloat`. For state topics, compare with `.toUpperCase() === "ON"`.
- The `log` array is capped at 50 entries. New entries prepend; overflow entries are dropped from the tail.
- Outgoing publish calls (`toggleLight`, `toggleFan`) write to the log with topic prefixed `"→ "` to distinguish from incoming.
- `toggleLight` and `toggleFan` send the opposite of the current `deviceState` value, not a hardcoded string. This prevents double-sending from stale closures.
- The hook returns a stable `publish` function wrapped in `useCallback`. Do not recreate it on every render.
- On unmount: call `client.end(true)` and set a `mounted` flag to `false` to prevent state updates after cleanup.

### 5.4 `lib/constants.ts`

```ts
export const PRESENCE_THRESHOLD_CM = 120;
export const TEMP_FAN_THRESHOLD = 30;
export const DEMO_CREDENTIALS = {
  username: "admin",
  password: "smartroom405",
};
```

These values are referenced in both the dashboard (automation status display) and the ESP32 sketch. If you change a threshold, update both.

---

## 6. Page Specifications

### 6.1 Root Layout (`app/layout.tsx`)

- Metadata: `title: "SmartRoom — IoT Dashboard"`, `description: "EEE 405 Smart Room Automation"`
- Font: Google Fonts `@import` for Share Tech Mono and DM Sans is in `globals.css`. No `next/font` — keep it simple.
- Body has `className="bg-bg text-text-primary"` and nothing else.
- No global providers needed.

---

### 6.2 Landing Page (`app/page.tsx`)

**Purpose:** Marketing/project overview. Communicates the architecture and justifies building a custom dashboard. Converts visitors to the login page.

**Layout:** Single-page scroll. `grid-bg` on the root div. Dark throughout.

#### Navigation Bar

- Fixed, `z-50`, full-width.
- Height: 64px.
- Left: Radio icon (lucide, 18px, `text-green-500`) + `"SMARTROOM"` in `font-mono text-green-glow font-bold tracking-widest text-sm`.
- Center: `"Features"` and `"Architecture"` anchor links, `hidden md:block`, `text-text-secondary text-sm`.
- Right: `"LAUNCH DASHBOARD →"` button linking to `/login`. Style: `border border-green-500 text-green-400 text-sm font-mono px-4 py-2 rounded hover:bg-green-500/10`.
- On scroll past 20px: add `bg-surface/90 backdrop-blur-md border-b border-border`. Track with `useEffect` + `window.addEventListener("scroll")`.

#### Hero Section

- Top padding: `pt-32 pb-24 px-6`.
- Background glow: `absolute` div, `w-[600px] h-[300px] bg-green-500/5 rounded-full blur-3xl`, centered horizontally at `top-24`.
- Badge chip: `inline-flex items-center gap-2 border border-border bg-card px-4 py-1.5 rounded-full text-xs font-mono text-text-secondary`. Content: animated green dot + `"EEE 405 — IoT & Embedded Systems Project"`.
- H1: `font-mono text-5xl md:text-7xl font-bold leading-tight tracking-tight`. First line: `"Your home."` in `text-text-secondary`. Second line: `"Automated."` in `glow-text` with `color: var(--green-glow)`. Followed by a blinking cursor component.
- Blinking cursor: `<span>` toggling `opacity-100/opacity-0` every 530ms via `setInterval`. Style: `inline-block w-0.5 h-5 bg-green-500 ml-1`.
- Subheadline: `text-text-secondary text-lg md:text-xl max-w-2xl mx-auto`, `leading-relaxed`. Copy: `"A custom IoT dashboard built from scratch — no Blynk, no third-party lock-in. Direct MQTT communication between your browser and ESP32 hardware."`
- CTA row: two buttons, `flex-col sm:flex-row gap-4 justify-center`.
  - Primary: `"Open Dashboard"` + ArrowRight icon. `bg-green-500 text-bg font-mono font-bold px-8 py-3.5 rounded`. Icon slides right 4px on group hover.
  - Secondary: `"See how it works"` anchor to `#features`. `border border-border text-text-secondary font-mono px-8 py-3.5 rounded`.
- Stats bar: 3-column grid below CTA, `mt-20`. `bg-border` background, `rounded-xl overflow-hidden`, columns separated by 1px gaps (`gap-px`). Each cell: `bg-card px-6 py-6 text-center`. Values animate from 0 to final using `setInterval` in a `Counter` component. Values: `6` (SENSOR TOPICS), `<50` (LATENCY ms), `0` (DEPENDENCIES).

#### Features Section (`id="features"`)

- Section label: `font-mono text-xs text-green-500 tracking-widest mb-3`. Copy: `"// CAPABILITIES"`.
- Heading: `font-mono text-3xl font-bold`. Copy: `"What this system does."`
- 6-card grid: `grid md:grid-cols-2 lg:grid-cols-3 gap-px bg-border rounded-xl overflow-hidden`. Each card: `bg-card p-6 card-hover group`.
- Card anatomy: 40×40px icon container (border, hover changes to `border-green-500/40`) → `font-mono text-sm font-bold text-text-primary mb-2` title → `text-text-secondary text-sm leading-relaxed` desc.
- Six features:
  1. Icon: Wifi — `"MQTT over WebSocket"` — `"Real-time bidirectional communication with your ESP32 via HiveMQ Cloud broker."`
  2. Icon: Thermometer — `"Live Sensor Feed"` — `"Temperature, humidity, and ultrasonic distance streaming directly from hardware."`
  3. Icon: Eye — `"Presence Detection"` — `"Automatic light control when occupancy is detected. Zero manual intervention."`
  4. Icon: Zap — `"Instant Relay Control"` — `"Toggle lights and fan from anywhere. Commands execute in milliseconds."`
  5. Icon: Shield — `"No Third-Party Lock-in"` — `"Your data stays between your browser and your hardware. No Blynk, no middlemen."`
  6. Icon: Cpu — `"ESP32 Native"` — `"Purpose-built for the PubSubClient MQTT library on ESP32/ESP8266."`

#### Architecture Section (`id="stack"`)

- Section label + heading pattern identical to Features.
- Heading copy: `"Data flow, end to end."`
- Flow diagram: 4 nodes in a row (`flex flex-col md:flex-row`). Nodes: BROWSER (Next.js + mqtt.js), HIVEMQ CLOUD (MQTT Broker), ESP32 (PubSubClient), HARDWARE (Relays + Sensors). HiveMQ node uses `text-amber-400`, others use `text-green-400`. Nodes connected by `←─→` arrows, hidden on mobile. Mobile uses a vertical `↕` arrow.
- Topic table: `bg-surface border border-border rounded-xl p-5 font-mono text-xs mt-8`. Header comment: `// MQTT topic map` in `text-text-muted`. 5 rows showing representative topic/direction/value/comment. Direction `←` in `text-amber-400`, `→` in `text-green-400`.

#### CTA Section + Footer

- CTA section: centered, `py-24`. Includes inline code block for `lib/mqtt.ts` styled as `bg-surface px-1.5 py-0.5 rounded text-green-400 text-sm`.
- Footer: `border-t border-border py-8 px-6`. Left: `"SMARTROOM © 2025 — EEE 405"`. Right: `"Built on ESP32 × HiveMQ × Next.js"`. Both `font-mono text-xs text-text-muted`.

---

### 6.3 Login Page (`app/login/page.tsx`)

**Layout:** Full-screen centered. `min-h-screen bg-bg grid-bg flex items-center justify-center p-6`.

**Background glow:** `absolute` div, `w-[400px] h-[400px] bg-green-500/4 rounded-full blur-3xl`, centered with `pointer-events-none`.

**Card:** `gradient-border bg-card rounded-xl p-6 shadow-card w-full max-w-sm relative`.

**Above card:**
- Link back to `/` with Radio icon + `"SMARTROOM"` logotype.
- `h1`: `"Access Dashboard"` in `font-mono text-xl font-bold`.
- Subtitle: `"Enter your credentials to continue"` in `text-text-secondary text-sm mt-1`.

**Form fields:** Two inputs — USERNAME and PASSWORD. Structure per field:
- Label: `font-mono text-xs text-text-secondary mb-1.5 tracking-wider` in uppercase.
- Input wrapper: `relative`. Icon (`User` or `Lock`, 14px, `text-text-muted`) absolutely positioned left center.
- Input: `w-full bg-surface border border-border rounded-lg pl-9 pr-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-green-500/60 transition-colors font-mono`.
- Password field adds a right-side `Eye`/`EyeOff` toggle button.

**Error state:** `flex items-center gap-2 text-red-400 text-xs bg-red-400/5 border border-red-400/20 rounded-lg px-3 py-2` with `AlertCircle` icon. Renders only when `error` state is non-empty.

**Submit button:** Full-width, `bg-green-500 text-bg font-mono font-bold py-3 rounded-lg hover:bg-green-400 transition-all shadow-glow`. Loading state shows a 4px spinner (border-based CSS animation) + `"AUTHENTICATING..."`. Disabled and `opacity-60` during loading.

**Auth logic:**
- Import `DEMO_CREDENTIALS` from `lib/constants.ts`.
- On submit: set `loading = true`, `await new Promise(r => setTimeout(r, 600))` (simulate round-trip), then compare.
- On success: `sessionStorage.setItem("smartroom_auth", "true")` → `router.push("/dashboard")`.
- On failure: set error string, `loading = false`.

**Below card:** Default credentials hint in `font-mono text-xs text-text-muted`. Back-to-home link.

---

### 6.4 Dashboard Page (`app/dashboard/page.tsx`)

**Auth guard:** `useEffect` on mount checks `sessionStorage.getItem("smartroom_auth")`. If falsy, `router.replace("/login")`.

**Data:** All data from `useMQTT()`. No other data source.

**Layout:** `min-h-screen bg-bg grid-bg`. Sticky top nav + scrollable main content `max-w-6xl mx-auto px-4 py-6 space-y-6`.

#### Top Navigation

- Height: 56px. `sticky top-0 z-40 border-b border-border bg-bg/80 backdrop-blur-md`.
- Left: Radio icon + `"SMARTROOM"` logotype + separator dot + `"DASHBOARD"` label.
- Right: `<ConnectionBadge>` component + logout button.

#### `ConnectionBadge` Component

Inline component in `dashboard/page.tsx`. Props: `{ status: ConnectionStatus }`.

| Status | Border/bg | Dot color | Label |
|--------|-----------|-----------|-------|
| connected | `bg-green-500/10 border-green-500/30` | `bg-green-500` + `animate-ping` | CONNECTED |
| connecting | `bg-amber/10 border-amber/30` | `bg-amber` | CONNECTING |
| disconnected | `bg-border/50 border-border` | `bg-text-muted` | DISCONNECTED |
| error | `bg-red/10 border-red/30` | `bg-red` | ERROR |

`animate-ping` only on the connected status dot. The ping is a separate `absolute` span layered under the solid dot.

#### Broker Info Strip

`bg-surface border border-border rounded-lg px-4 py-2.5` below nav. Content: `Wifi` icon + `"Broker:"` label + broker URL (truncated with `truncate`) + client ID suffix (abbreviated, `hidden sm:block`). All `font-mono text-xs`.

#### Tab Bar

Two tabs: `"OVERVIEW"` and `"MQTT LOG"`. Style: `border-b border-border`. Active tab: `border-b-2 border-green-500 text-green-400 -mb-px`. Inactive: `border-transparent text-text-muted hover:text-text-secondary`. All `font-mono text-xs tracking-wider px-4 py-2`.

---

#### Overview Tab

**Section 1 — Sensor Cards**

Section label: `// LIVE SENSOR DATA` in `font-mono text-xs text-text-muted tracking-widest mb-3`.

Grid: `grid grid-cols-2 md:grid-cols-4 gap-3`.

`SensorCard` inline component. Props: `{ icon, label, value: string | number | null, unit?: string, sub?: string, accent?: boolean }`.

Card structure:
- Top row: icon container (left) + label (right, `font-mono text-xs text-text-muted tracking-widest`).
- Icon container: `w-9 h-9 rounded-lg border flex items-center justify-center`. When `accent=true`: `border-green-500/30 bg-green-500/5`, icon `text-green-400`. Default: `border-border`, icon `text-text-secondary`.
- Value: `font-mono text-3xl font-bold`. When `accent=true`: `text-green-glow glow-text`. When `null`: `"— —"` in `text-text-muted text-2xl`.
- Sub text: `text-xs text-text-muted mt-1`.

Four cards:

| Label | Value source | Unit | Sub | Accent condition |
|-------|-------------|------|-----|-----------------|
| TEMPERATURE | `deviceState.temperature` toFixed(1) | °C | `"⚠ Above threshold"` when >30 | `temperature > 30` |
| HUMIDITY | `deviceState.humidity` toFixed(1) | % | — | false |
| DISTANCE | `deviceState.distance` toFixed(0) | cm | `"● Person detected"` or `"○ Room clear"` | `personDetected` |
| STATUS | null (no number) | — | `deviceState.status` | false |

**Section 2 — Device Controls**

Section label: `// DEVICE CONTROLS`.

If not connected: amber warning bar with `WifiOff` icon: `"Not connected to broker. Controls disabled."`.

Grid: `grid grid-cols-2 gap-3`. Each control is a `ControlButton` inline component.

`ControlButton` props: `{ icon, label, isOn: boolean, onToggle: () => void, disabled?: boolean }`.

Button structure:
- Root: `w-full p-5 rounded-xl border transition-all duration-200 text-left`. When `isOn`: `bg-green-500/10 border-green-500/40 shadow-glow`. Default: `bg-card border-border hover:border-border/80`.
- Top row: icon container (left) + toggle pill (right).
- Icon container: `w-10 h-10 rounded-lg border`. When on: `bg-green-500/20 border-green-500/40`, icon `text-green-400`.
- Toggle pill: `w-11 h-6 rounded-full border`. When on: `bg-green-500 border-green-400`. Knob: `w-4 h-4 rounded-full bg-white/90 m-1 transition-transform`. When on: `translate-x-5`.
- Label: `font-mono font-bold text-sm text-text-primary`.
- State line: `font-mono text-xs mt-0.5`. When on: `"● ACTIVE"` in `text-green-400`. Off: `"○ INACTIVE"` in `text-text-muted`.

Two buttons: ROOM LIGHT (Lightbulb icon) and ROOM FAN (Wind icon).

**Section 3 — Automation Rules**

Section label: `// AUTOMATION RULES`.

Grid: `grid sm:grid-cols-2 gap-3`. Two cards, each with a status dot + rule name + description + TRIGGERED/STANDBY label.

| Rule | Triggered condition | Description |
|------|--------------------|----|
| Presence → Light | `deviceState.personDetected` | `"Distance < 120cm triggers relay CH1"` |
| Temp → Fan | `(deviceState.temperature ?? 0) >= TEMP_FAN_THRESHOLD` | `"Temperature ≥ 30°C triggers relay CH2"` |

Import thresholds from `lib/constants.ts`. Do not hardcode `120` or `30` in this file.

Active card: `border-green-500/30`. Active dot: `bg-green-500 animate-pulse`. Active label: `"TRIGGERED"` in `text-green-400`.

**Section 4 — Setup Guide**

`bg-surface border border-border rounded-xl p-5`. Section label: `// QUICK SETUP`. 3-column grid on `sm:`.

| Step | Label | Description |
|------|-------|-------------|
| 01 | HiveMQ | Create free cluster at hivemq.com, copy WebSocket URL (port 8884) |
| 02 | lib/mqtt.ts | Paste brokerUrl, username, and password into MQTT_CONFIG |
| 03 | ESP32 | Upload Arduino sketch with same broker credentials + PubSubClient |

Step number: `text-text-muted/40 text-lg font-bold`. Label: `text-green-400 font-bold mb-0.5`. Desc: `text-text-muted leading-relaxed`.

---

#### MQTT Log Tab

Header row: `// MQTT MESSAGE LOG` label (left) + message count (right).

Log container: `bg-surface border border-border rounded-xl`. Header bar inside: `Terminal` icon + `"Live MQTT stream"`.

Log body: `h-[400px] overflow-y-auto p-4 space-y-1.5 font-mono text-xs`.

Empty state: `"Waiting for messages..."` in `text-text-muted`.

Each entry: `flex gap-3 items-start`.
- Time: `text-text-muted shrink-0 w-20`. Format: `toLocaleTimeString("en-US", { hour12: false })`.
- Topic: `shrink-0 w-40`. Outgoing (starts with `"→ "`): `text-green-400`. Incoming: `text-amber-400`.
- Payload: `text-text-primary`.

---

## 7. ESP32 Firmware Specification (`SmartRoom.ino`)

### 7.1 Configuration Block

At the top of the file, define these as `#define` constants that the user replaces before upload:

```c
#define WIFI_SSID       "YOUR_WIFI_NAME"
#define WIFI_PASSWORD   "YOUR_WIFI_PASSWORD"
#define MQTT_BROKER     "YOUR_CLUSTER.s1.eu.hivemq.cloud"
#define MQTT_PORT       8883
#define MQTT_USERNAME   "YOUR_USERNAME"
#define MQTT_PASSWORD   "YOUR_PASSWORD"
#define MQTT_CLIENT_ID  "smartroom_esp32"
```

### 7.2 Pin Map

```c
#define PIN_DHT         4
#define PIN_TRIG        5
#define PIN_ECHO        18   // REQUIRES voltage divider — see Section 7.5
#define PIN_RELAY_LIGHT 26
#define PIN_RELAY_FAN   27
#define DHT_TYPE        DHT11  // change to DHT22 if applicable
```

### 7.3 MQTT Topics — Must Match Section 5.2 Exactly

```c
#define TOPIC_TEMP      "home/temperature"
#define TOPIC_HUMID     "home/humidity"
#define TOPIC_DISTANCE  "home/distance"
#define TOPIC_STATUS    "home/status"
#define TOPIC_LIGHT_CMD "home/light"
#define TOPIC_FAN_CMD   "home/fan"
#define TOPIC_LIGHT_ST  "home/light/state"
#define TOPIC_FAN_ST    "home/fan/state"
```

### 7.4 Automation Thresholds

```c
#define PRESENCE_THRESHOLD_CM  120.0
#define TEMP_FAN_THRESHOLD     30.0
```

These must match `lib/constants.ts`. If you change one, change both.

### 7.5 Critical Hardware Note — Echo Pin Voltage Divider

The HC-SR04 ECHO pin outputs 5V. GPIO 18 on the ESP32 is 3.3V tolerant. Without a voltage divider, you will damage the GPIO over time.

Wire: `ECHO → 1kΩ → GPIO 18 → 2kΩ → GND`. This divides 5V to 3.3V.

### 7.6 Firmware Behavior Contract

- **Sensor reads:** Every `SENSOR_INTERVAL` ms (default 3000). Reads DHT + ultrasonic in the same cycle.
- **Automation runs after every sensor read.** Not on a separate timer.
- **Relay state topics are published with `retain = true`.** This means when the web app connects mid-session, it immediately receives the last known state for light and fan.
- **Manual control via `home/light` and `home/fan`:** Payload is trimmed and uppercased before comparison. If payload is `"ON"`, set relay HIGH and publish `"ON"` to the state topic. If `"OFF"`, set LOW and publish `"OFF"`. Any other payload is ignored.
- **Automation vs manual:** The last write wins. If the user manually turns the light on, the automation will turn it off again the next sensor cycle if the room is empty. This is expected behavior and is documented in the dashboard UI.
- **`wifiClient.setInsecure()`** is used for HiveMQ TLS (port 8883) in EEE 405 context. This skips certificate verification. Replace with a CA cert bundle for production.
- **Reconnect loop** in `connectMQTT()`: blocking while loop with 3s delay between attempts. After reconnect, re-subscribe to both command topics.

---

## 8. Agent Task Breakdown — Build Order

> **AGENT INSTRUCTION:** Build in the exact order listed. Each task is atomic — complete it fully before moving to the next. After each task: (1) TypeScript compiles with no errors, (2) page renders without runtime errors, (3) all imports resolve. Write `AGENT_PROGRESS.md` after each task.

### Phase 0: Foundation

| Task | Description | Files | Depends On |
|------|-------------|-------|------------|
| T01 [BLOCKER] | Initialize Next.js 14 project with TypeScript strict, Tailwind, App Router. Run: `npx create-next-app@14 smartroom --typescript --tailwind --app --no-src-dir`. | `package.json`, `tsconfig.json`, `tailwind.config.js` | None |
| T02 [BLOCKER] | Install dependencies: `npm install mqtt lucide-react`. Verify versions match Section 2. | `package.json` | T01 |
| T03 [BLOCKER] | Implement all CSS variables from Section 4.2 in `globals.css`. Add Google Fonts import. Define all utility classes from Section 4.5. | `app/globals.css` | T01 |
| T04 [BLOCKER] | Extend Tailwind config with color aliases and font families from Section 4.4. | `tailwind.config.js` | T03 |
| T05 [BLOCKER] | Add webpack fallbacks for `net`, `tls`, `fs` to `next.config.js`. | `next.config.js` | T01 |
| T06 [BLOCKER] | Create `lib/constants.ts` with `PRESENCE_THRESHOLD_CM`, `TEMP_FAN_THRESHOLD`, `DEMO_CREDENTIALS`. | `lib/constants.ts` | T01 |

### Phase 1: MQTT Layer

| Task | Description | Files | Depends On |
|------|-------------|-------|------------|
| T07 [BLOCKER] | Implement `lib/mqtt.ts` in full per Section 5. Export `MQTT_CONFIG`, `TOPICS`, `DeviceState` type, `ConnectionStatus` type, `useMQTT` hook. Dynamic import for `mqtt`. All rules from Section 5.3 must be followed. | `lib/mqtt.ts` | T06 |
| T08 | Smoke test: create a throwaway `app/test/page.tsx` that calls `useMQTT()` and renders `connectionStatus` and `deviceState.status`. Verify no build errors. Delete after confirming. | `app/test/page.tsx` | T07 |

### Phase 2: Auth

| Task | Description | Files | Depends On |
|------|-------------|-------|------------|
| T09 | Build Login page per Section 6.3. Import `DEMO_CREDENTIALS` from `lib/constants.ts`. All field specs, error states, and loading state must be implemented. | `app/login/page.tsx` | T04, T06 |

### Phase 3: Dashboard

| Task | Description | Files | Depends On |
|------|-------------|-------|------------|
| T10 [BLOCKER] | Build Dashboard page per Section 6.4. Auth guard on mount. All inline components: `ConnectionBadge`, `SensorCard`, `ControlButton`. Both tabs: Overview and MQTT Log. All sections in Overview: sensors, controls, automation rules, setup guide. Import thresholds from `lib/constants.ts` — do not hardcode. | `app/dashboard/page.tsx` | T07, T09 |

### Phase 4: Landing Page

| Task | Description | Files | Depends On |
|------|-------------|-------|------------|
| T11 | Build Root layout per Section 6.1. | `app/layout.tsx` | T03 |
| T12 | Build Landing page per Section 6.2 in full. All sections: nav, hero (with blinking cursor + animated counter), features grid, architecture section (flow diagram + topic table), CTA, footer. | `app/page.tsx` | T11 |

### Phase 5: ESP32 Firmware

| Task | Description | Files | Depends On |
|------|-------------|-------|------------|
| T13 | Write `SmartRoom.ino` per Section 7 in full. All configuration defines at top. Firmware behavior contract from Section 7.6 must be implemented exactly. Include wiring comments and voltage divider note. | `SmartRoom.ino` | None (parallel) |

### Phase 6: Documentation and Handoff

| Task | Description | Files | Depends On |
|------|-------------|-------|------------|
| T14 | Write `README.md` with: HiveMQ setup steps, MQTT_CONFIG configuration instructions, Arduino library install instructions, wiring table, automation threshold reference, login credentials note. | `README.md` | All |

---

## 9. Verification Checklist

Run these checks before marking any phase complete.

### After Phase 0
- [ ] `tsc --noEmit` exits 0
- [ ] `npm run dev` starts without errors
- [ ] `globals.css` contains all 13 CSS variables from Section 4.2
- [ ] `tailwind.config.js` exports color aliases that resolve to CSS vars
- [ ] `lib/constants.ts` exports all three constants

### After Phase 1
- [ ] `useMQTT` is typed — no `any` in function signature or return type
- [ ] `mqtt` is never imported at module level — only inside `useEffect` via dynamic import
- [ ] `TOPICS` object has all 8 keys from Section 5.2
- [ ] `toggleLight` sends the opposite of current state, not a hardcoded string

### After Phase 2
- [ ] Login page renders at `/login`
- [ ] Submitting `admin` / `smartroom405` sets `sessionStorage.smartroom_auth` and redirects to `/dashboard`
- [ ] Submitting wrong credentials shows error state and clears loading
- [ ] No hardcoded credential strings — imported from `lib/constants.ts`

### After Phase 3
- [ ] Dashboard redirects to `/login` if `smartroom_auth` is not in `sessionStorage`
- [ ] `ConnectionBadge` renders all 4 states correctly
- [ ] Sensor cards show `"— —"` when values are `null`
- [ ] Control buttons are `disabled` when `connectionStatus !== "connected"`
- [ ] `TEMP_FAN_THRESHOLD` and `PRESENCE_THRESHOLD_CM` in automation rules are imported from `lib/constants.ts`, not hardcoded
- [ ] MQTT Log tab renders entries with correct color coding (outgoing green, incoming amber)

### After Phase 4
- [ ] Landing page renders at `/`
- [ ] Navbar scroll effect works
- [ ] Blinking cursor animates
- [ ] Stat counters animate from 0 on mount
- [ ] All links are functional (`/login`, `#features`, `#stack`)

### After Phase 5
- [ ] `SmartRoom.ino` topic defines match `TOPICS` in `lib/mqtt.ts` character-for-character
- [ ] Threshold defines match `lib/constants.ts` values
- [ ] `wifiClient.setInsecure()` is called before `mqttClient.connect()`
- [ ] State topics are published with `retain = true`

---

*SmartRoom Master Spec v1.0 · EEE 405 · Confidential*
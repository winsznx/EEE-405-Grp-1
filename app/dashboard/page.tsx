"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Radio,
  Wifi,
  WifiOff,
  Thermometer,
  Droplets,
  Ruler,
  Activity,
  Lightbulb,
  Wind,
  Terminal,
  LogOut,
} from "lucide-react";
import { useMQTT, MQTT_CONFIG, type ConnectionStatus } from "@/lib/mqtt";
import { PRESENCE_THRESHOLD_CM, TEMP_FAN_THRESHOLD } from "@/lib/constants";

// ─── ConnectionBadge ────────────────────────────────────────────────────────

type BadgeConfig = {
  bg: string;
  border: string;
  dotColor: string;
  ping: boolean;
  label: string;
};

const BADGE_MAP: Record<ConnectionStatus, BadgeConfig> = {
  connected: {
    bg: "bg-green-500/10",
    border: "border-green-500/30",
    dotColor: "bg-green-500",
    ping: true,
    label: "CONNECTED",
  },
  connecting: {
    bg: "bg-amber/10",
    border: "border-amber/30",
    dotColor: "bg-amber",
    ping: false,
    label: "CONNECTING",
  },
  disconnected: {
    bg: "bg-border/50",
    border: "border-border",
    dotColor: "bg-text-muted",
    ping: false,
    label: "DISCONNECTED",
  },
  error: {
    bg: "bg-red/10",
    border: "border-red/30",
    dotColor: "bg-red",
    ping: false,
    label: "ERROR",
  },
};

function ConnectionBadge({ status }: { status: ConnectionStatus }) {
  const cfg = BADGE_MAP[status];
  return (
    <div
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border font-mono text-xs ${cfg.bg} ${cfg.border}`}
    >
      <span className="relative flex items-center justify-center w-2 h-2">
        {cfg.ping && (
          <span
            className={`absolute inline-flex w-full h-full rounded-full opacity-75 animate-ping ${cfg.dotColor}`}
          />
        )}
        <span className={`relative inline-flex w-2 h-2 rounded-full ${cfg.dotColor}`} />
      </span>
      {cfg.label}
    </div>
  );
}

// ─── SensorCard ─────────────────────────────────────────────────────────────

type SensorCardProps = {
  icon: React.ReactNode;
  label: string;
  value: string | number | null;
  unit?: string;
  sub?: string;
  accent?: boolean;
};

function SensorCard({ icon, label, value, unit, sub, accent = false }: SensorCardProps) {
  return (
    <div className="bg-card border border-border rounded-xl p-4">
      <div className="flex items-start justify-between mb-3">
        <div
          className={`w-9 h-9 rounded-lg border flex items-center justify-center ${
            accent
              ? "border-green-500/30 bg-green-500/5"
              : "border-border"
          }`}
        >
          <span className={accent ? "text-green-400" : "text-text-secondary"}>
            {icon}
          </span>
        </div>
        <span className="font-mono text-xs text-text-muted tracking-widest text-right">
          {label}
        </span>
      </div>
      {value === null ? (
        <p className="font-mono text-2xl font-bold text-text-muted">— —</p>
      ) : (
        <p
          className={`font-mono text-3xl font-bold ${
            accent ? "text-green-glow glow-text" : "text-text-primary"
          }`}
        >
          {value}
          {unit && (
            <span className="text-lg ml-1 font-normal text-text-secondary">
              {unit}
            </span>
          )}
        </p>
      )}
      {sub && <p className="text-xs text-text-muted mt-1">{sub}</p>}
    </div>
  );
}

// ─── ControlButton ───────────────────────────────────────────────────────────

type ControlButtonProps = {
  icon: React.ReactNode;
  label: string;
  isOn: boolean;
  onToggle: () => void;
  disabled?: boolean;
};

function ControlButton({ icon, label, isOn, onToggle, disabled = false }: ControlButtonProps) {
  return (
    <button
      onClick={onToggle}
      disabled={disabled}
      className={`w-full p-5 rounded-xl border transition-all duration-200 text-left disabled:opacity-40 disabled:cursor-not-allowed ${
        isOn
          ? "bg-green-500/10 border-green-500/40"
          : "bg-card border-border hover:border-border/80"
      }`}
    >
      <div className="flex items-center justify-between mb-3">
        <div
          className={`w-10 h-10 rounded-lg border flex items-center justify-center ${
            isOn
              ? "bg-green-500/20 border-green-500/40"
              : "border-border"
          }`}
        >
          <span className={isOn ? "text-green-400" : "text-text-secondary"}>
            {icon}
          </span>
        </div>
        {/* Toggle pill */}
        <div
          className={`w-11 h-6 rounded-full border flex items-center ${
            isOn ? "bg-green-500 border-green-400" : "bg-surface border-border"
          }`}
        >
          <div
            className={`w-4 h-4 rounded-full bg-white/90 m-1 transition-transform ${
              isOn ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </div>
      </div>
      <p className="font-mono font-bold text-sm text-text-primary">{label}</p>
      <p className={`font-mono text-xs mt-0.5 ${isOn ? "text-green-400" : "text-text-muted"}`}>
        {isOn ? "● ACTIVE" : "○ INACTIVE"}
      </p>
    </button>
  );
}

// ─── Dashboard Page ──────────────────────────────────────────────────────────

type Tab = "overview" | "log";

export default function DashboardPage() {
  const router = useRouter();
  const {
    connectionStatus,
    deviceOnline,
    lastDeviceMessageAt,
    deviceState,
    log,
    toggleLight,
    toggleFan,
  } = useMQTT();
  const [tab, setTab] = useState<Tab>("overview");

  useEffect(() => {
    if (!sessionStorage.getItem("smartroom_auth")) {
      router.replace("/login");
    }
  }, [router]);

  function handleLogout() {
    sessionStorage.removeItem("smartroom_auth");
    router.replace("/login");
  }

  const isConnected = connectionStatus === "connected";
  const controlsEnabled = isConnected && deviceOnline;
  const { temperature, humidity, distance, status, lightOn, fanOn, personDetected } = deviceState;

  const tempTriggered = (temperature ?? 0) >= TEMP_FAN_THRESHOLD;
  const presenceTriggered = personDetected;
  const lastSeenLabel = lastDeviceMessageAt
    ? new Date(lastDeviceMessageAt).toLocaleTimeString("en-US", { hour12: false })
    : "never";

  // Abbreviated client ID for the broker strip
  const clientSuffix = MQTT_CONFIG.clientId.slice(-8);

  return (
    <div className="min-h-screen bg-bg grid-bg">
      {/* ── Top Navigation ── */}
      <nav className="sticky top-0 z-40 border-b border-border bg-bg/80 backdrop-blur-md h-14 flex items-center px-4">
        <div className="flex items-center gap-2 flex-1">
          <Radio size={16} className="text-green-500" />
          <span className="font-mono font-bold text-green-glow tracking-widest text-sm">
            SMARTROOM
          </span>
          <span className="text-text-muted text-sm mx-1">·</span>
          <span className="font-mono text-xs text-text-secondary tracking-wider">
            DASHBOARD
          </span>
        </div>
        <div className="flex items-center gap-3">
          <ConnectionBadge status={connectionStatus} />
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 font-mono text-xs text-text-muted hover:text-text-secondary transition-colors"
            aria-label="Logout"
          >
            <LogOut size={14} />
            <span className="hidden sm:inline">LOGOUT</span>
          </button>
        </div>
      </nav>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {/* ── Broker Info Strip ── */}
        <div className="bg-surface border border-border rounded-lg px-4 py-2.5 flex items-center gap-3 font-mono text-xs text-text-secondary" suppressHydrationWarning>
          <Wifi size={14} className="shrink-0 text-text-muted" />
          <span className="text-text-muted">Broker:</span>
          <span className="truncate flex-1">{MQTT_CONFIG.brokerUrl}</span>
          <span className="hidden sm:inline text-text-muted shrink-0" suppressHydrationWarning>
            id: …{clientSuffix}
          </span>
        </div>

        <div
          className={`rounded-lg border px-4 py-2.5 flex items-center justify-between gap-3 font-mono text-xs ${
            deviceOnline
              ? "bg-green-500/5 border-green-500/20 text-green-300"
              : "bg-amber/5 border-amber/20 text-amber"
          }`}
          suppressHydrationWarning
        >
          <span>
            {deviceOnline
              ? "ESP32 telemetry is live."
              : "Broker connected, but no ESP32 messages have arrived yet."}
          </span>
          <span className="shrink-0 text-text-muted">
            last device msg: {lastSeenLabel}
          </span>
        </div>

        {/* ── Tab Bar ── */}
        <div className="border-b border-border flex">
          {(["overview", "log"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`font-mono text-xs tracking-wider px-4 py-2 transition-colors ${
                tab === t
                  ? "border-b-2 border-green-500 text-green-400 -mb-px"
                  : "border-transparent text-text-muted hover:text-text-secondary"
              }`}
            >
              {t === "overview" ? "OVERVIEW" : "MQTT LOG"}
            </button>
          ))}
        </div>

        {/* ══ OVERVIEW TAB ══ */}
        {tab === "overview" && (
          <div className="space-y-6">
            {/* § 1 — Sensor Cards */}
            <section>
              <p className="font-mono text-xs text-text-muted tracking-widest mb-3">
                {"// LIVE SENSOR DATA"}
              </p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <SensorCard
                  icon={<Thermometer size={18} />}
                  label="TEMPERATURE"
                  value={temperature !== null ? temperature.toFixed(1) : null}
                  unit="°C"
                  sub={temperature !== null && temperature > TEMP_FAN_THRESHOLD ? "⚠ Above threshold" : undefined}
                  accent={temperature !== null && temperature > TEMP_FAN_THRESHOLD}
                />
                <SensorCard
                  icon={<Droplets size={18} />}
                  label="HUMIDITY"
                  value={humidity !== null ? humidity.toFixed(1) : null}
                  unit="%"
                />
                <SensorCard
                  icon={<Ruler size={18} />}
                  label="DISTANCE"
                  value={distance !== null ? distance.toFixed(0) : null}
                  unit="cm"
                  sub={distance !== null ? (personDetected ? "● Person detected" : "○ Room clear") : undefined}
                  accent={personDetected}
                />
                <SensorCard
                  icon={<Activity size={18} />}
                  label="STATUS"
                  value={null}
                  sub={status || "—"}
                />
              </div>
            </section>

            {/* § 2 — Device Controls */}
            <section>
              <p className="font-mono text-xs text-text-muted tracking-widest mb-3">
                {"// DEVICE CONTROLS"}
              </p>
              {!isConnected && (
                <div className="flex items-center gap-2 text-amber text-xs bg-amber/5 border border-amber/20 rounded-lg px-3 py-2 mb-3">
                  <WifiOff size={14} className="shrink-0" />
                  Not connected to broker. Controls disabled.
                </div>
              )}
              {isConnected && !deviceOnline && (
                <div className="flex items-center gap-2 text-amber text-xs bg-amber/5 border border-amber/20 rounded-lg px-3 py-2 mb-3">
                  <WifiOff size={14} className="shrink-0" />
                  Broker is online, but the ESP32 has not published any state or sensor data yet.
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <ControlButton
                  icon={<Lightbulb size={20} />}
                  label="ROOM LIGHT"
                  isOn={lightOn}
                  onToggle={toggleLight}
                  disabled={!controlsEnabled}
                />
                <ControlButton
                  icon={<Wind size={20} />}
                  label="ROOM FAN"
                  isOn={fanOn}
                  onToggle={toggleFan}
                  disabled={!controlsEnabled}
                />
              </div>
            </section>

            {/* § 3 — Automation Rules */}
            <section>
              <p className="font-mono text-xs text-text-muted tracking-widest mb-3">
                {"// AUTOMATION RULES"}
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                {/* Presence → Light */}
                <div
                  className={`bg-card rounded-xl border p-4 transition-colors ${
                    presenceTriggered ? "border-green-500/30" : "border-border"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        presenceTriggered
                          ? "bg-green-500 animate-pulse"
                          : "bg-text-muted"
                      }`}
                    />
                    <span className="font-mono text-sm font-bold text-text-primary">
                      Presence → Light
                    </span>
                  </div>
                  <p className="text-xs text-text-muted leading-relaxed">
                    Distance &lt; {PRESENCE_THRESHOLD_CM}cm triggers relay CH1
                  </p>
                  <p
                    className={`font-mono text-xs mt-2 ${
                      presenceTriggered ? "text-green-400" : "text-text-muted"
                    }`}
                  >
                    {presenceTriggered ? "TRIGGERED" : "STANDBY"}
                  </p>
                </div>

                {/* Temp → Fan */}
                <div
                  className={`bg-card rounded-xl border p-4 transition-colors ${
                    tempTriggered ? "border-green-500/30" : "border-border"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        tempTriggered
                          ? "bg-green-500 animate-pulse"
                          : "bg-text-muted"
                      }`}
                    />
                    <span className="font-mono text-sm font-bold text-text-primary">
                      Temp → Fan
                    </span>
                  </div>
                  <p className="text-xs text-text-muted leading-relaxed">
                    Temperature ≥ {TEMP_FAN_THRESHOLD}°C triggers relay CH2
                  </p>
                  <p
                    className={`font-mono text-xs mt-2 ${
                      tempTriggered ? "text-green-400" : "text-text-muted"
                    }`}
                  >
                    {tempTriggered ? "TRIGGERED" : "STANDBY"}
                  </p>
                </div>
              </div>
            </section>

            {/* § 4 — Setup Guide */}
            <section>
              <div className="bg-surface border border-border rounded-xl p-5">
                <p className="font-mono text-xs text-text-muted tracking-widest mb-4">
                  {"// QUICK SETUP"}
                </p>
                <div className="grid sm:grid-cols-3 gap-5">
                  {[
                    {
                      step: "01",
                      label: "HiveMQ",
                      desc: "Create free cluster at hivemq.com, copy WebSocket URL (port 8884)",
                    },
                    {
                      step: "02",
                      label: "lib/mqtt.ts",
                      desc: "Paste brokerUrl, username, and password into MQTT_CONFIG",
                    },
                    {
                      step: "03",
                      label: "ESP32",
                      desc: "Upload Arduino sketch with same broker credentials + PubSubClient",
                    },
                  ].map(({ step, label, desc }) => (
                    <div key={step}>
                      <p className="text-text-muted/40 text-lg font-bold font-mono">{step}</p>
                      <p className="text-green-400 font-bold text-sm mb-0.5 font-mono">{label}</p>
                      <p className="text-text-muted text-xs leading-relaxed">{desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ══ MQTT LOG TAB ══ */}
        {tab === "log" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-mono text-xs text-text-muted tracking-widest">
                {"// MQTT MESSAGE LOG"}
              </p>
              <span className="font-mono text-xs text-text-muted">
                {log.length} messages
              </span>
            </div>

            <div className="bg-surface border border-border rounded-xl">
              {/* Header bar */}
              <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
                <Terminal size={14} className="text-text-muted" />
                <span className="font-mono text-xs text-text-secondary">
                  Live MQTT stream
                </span>
              </div>

              {/* Log body */}
              <div className="h-[400px] overflow-y-auto p-4 space-y-1.5 font-mono text-xs">
                {log.length === 0 ? (
                  <p className="text-text-muted">Waiting for messages...</p>
                ) : (
                  log.map((entry, i) => (
                    <div key={i} className="flex gap-3 items-start">
                      <span className="text-text-muted shrink-0 w-20">{entry.time}</span>
                      <span
                        className={`shrink-0 w-40 ${
                          entry.topic.startsWith("→ ")
                            ? "text-green-400"
                            : "text-amber-400"
                        }`}
                      >
                        {entry.topic}
                      </span>
                      <span className="text-text-primary break-all">{entry.payload}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

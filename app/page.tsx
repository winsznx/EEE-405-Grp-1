"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Radio,
  ArrowRight,
  Wifi,
  Thermometer,
  Eye,
  Zap,
  Shield,
  Cpu,
  Mic,
} from "lucide-react";

// ─── BlinkingCursor ──────────────────────────────────────────────────────────

function BlinkingCursor() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const id = setInterval(() => setVisible((v) => !v), 530);
    return () => clearInterval(id);
  }, []);

  return (
    <span
      className={`inline-block w-0.5 h-5 bg-green-500 ml-1 align-middle transition-opacity ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    />
  );
}

// ─── Counter ─────────────────────────────────────────────────────────────────

function Counter({
  target,
  prefix = "",
}: {
  target: number;
  prefix?: string;
}) {
  const [value, setValue] = useState(0);
  const started = useRef(false);

  useEffect(() => {
    if (target === 0) return;
    if (started.current) return;
    started.current = true;
    const step = Math.ceil(target / 30);
    const id = setInterval(() => {
      setValue((prev) => {
        const next = prev + step;
        if (next >= target) {
          clearInterval(id);
          return target;
        }
        return next;
      });
    }, 30);
    return () => clearInterval(id);
  }, [target]);

  return <>{`${prefix}${target === 0 ? 0 : value}`}</>;
}

// ─── Feature data ─────────────────────────────────────────────────────────────

const FEATURES = [
  {
    Icon: Wifi,
    title: "MQTT over WebSocket",
    desc: "Real-time bidirectional communication with your ESP32 via HiveMQ Cloud broker.",
  },
  {
    Icon: Thermometer,
    title: "Live Sensor Feed",
    desc: "Temperature, humidity, and ultrasonic distance streaming directly from hardware.",
  },
  {
    Icon: Eye,
    title: "Presence Detection",
    desc: "Automatic light control when occupancy is detected. Zero manual intervention.",
  },
  {
    Icon: Zap,
    title: "Instant Relay Control",
    desc: "Toggle lights and fan from anywhere. Commands execute in milliseconds.",
  },
  {
    Icon: Mic,
    title: "Alexa Voice Control",
    desc: "Say \"Alexa, turn on the light\" — Sinric Pro bridges voice commands to your ESP32 relays.",
  },
  {
    Icon: Shield,
    title: "No Third-Party Lock-in",
    desc: "Your data stays between your browser and your hardware. No Blynk, no middlemen.",
  },
] as const;

// ─── Architecture nodes ───────────────────────────────────────────────────────

const ARCH_NODES = [
  { label: "ALEXA", sub: "Voice Commands", amber: true },
  { label: "SINRIC PRO", sub: "WebSocket Bridge", amber: true },
  { label: "ESP32", sub: "Dual Control Plane", amber: false },
  { label: "HIVEMQ CLOUD", sub: "MQTT Broker", amber: true },
  { label: "BROWSER", sub: "Next.js + mqtt.js", amber: false },
] as const;

// topic, direction, value, comment
const TOPIC_ROWS: [string, "←" | "→", string, string][] = [
  ["home/temperature", "←", "28.4", "DHT sensor read"],
  ["home/humidity",    "←", "65.2", "DHT sensor read"],
  ["home/distance",    "←", "82.3", "Ultrasonic cm"],
  ["home/light",       "→", "ON",   "Web → relay CH1"],
  ["home/fan",         "→", "OFF",  "Web → relay CH2"],
];

// ─── Landing Page ─────────────────────────────────────────────────────────────

export default function LandingPage() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 20);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="grid-bg min-h-screen">
      {/* ── Navigation ── */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 h-16 flex items-center px-6 transition-all duration-200 ${
          scrolled ? "bg-surface/90 backdrop-blur-md border-b border-border" : ""
        }`}
      >
        {/* Left */}
        <div className="flex items-center gap-2 flex-1">
          <Radio size={18} className="text-green-500" />
          <span className="font-mono text-green-glow font-bold tracking-widest text-sm">
            SMARTROOM
          </span>
        </div>

        {/* Center */}
        <nav className="hidden md:flex items-center gap-8 absolute left-1/2 -translate-x-1/2">
          <a
            href="#features"
            className="text-text-secondary text-sm hover:text-text-primary transition-colors"
          >
            Features
          </a>
          <a
            href="#stack"
            className="text-text-secondary text-sm hover:text-text-primary transition-colors"
          >
            Architecture
          </a>
        </nav>

        {/* Right */}
        <div className="flex justify-end flex-1">
          <Link
            href="/login"
            className="border border-green-500 text-green-400 text-sm font-mono px-4 py-2 rounded hover:bg-green-500/10 transition-colors"
          >
            LAUNCH DASHBOARD →
          </Link>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="relative text-center pt-32 pb-24 px-6">
        {/* Background glow */}
        <div
          className="absolute left-1/2 -translate-x-1/2 top-24 w-[600px] h-[300px] rounded-full blur-3xl pointer-events-none"
          style={{ background: "rgba(16,185,129,0.05)" }}
        />

        {/* Badge chip */}
        <div className="inline-flex items-center gap-2 border border-border bg-card px-4 py-1.5 rounded-full text-xs font-mono text-text-secondary mb-8">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
          EEE 405 — IoT &amp; Embedded Systems Project
        </div>

        {/* H1 */}
        <h1 className="font-mono text-5xl md:text-7xl font-bold leading-tight tracking-tight">
          <span className="text-text-secondary block">Your home.</span>
          <span className="block" style={{ color: "var(--green-glow)" }}>
            <span className="glow-text">Automated.</span>
            <BlinkingCursor />
          </span>
        </h1>

        {/* Subheadline */}
        <p className="text-text-secondary text-lg md:text-xl max-w-2xl mx-auto leading-relaxed mt-6">
          A custom IoT dashboard with Alexa voice control — no Blynk, no
          third-party lock-in. Direct MQTT + Sinric Pro communication between
          your browser, voice assistant, and ESP32 hardware.
        </p>

        {/* CTA row */}
        <div className="flex flex-col sm:flex-row gap-4 justify-center mt-10">
          <Link
            href="/login"
            className="group inline-flex items-center justify-center gap-2 bg-green-500 text-bg font-mono font-bold px-8 py-3.5 rounded hover:bg-green-400 transition-colors"
          >
            Open Dashboard
            <ArrowRight
              size={16}
              className="transition-transform group-hover:translate-x-1"
            />
          </Link>
          <a
            href="#features"
            className="inline-flex items-center justify-center border border-border text-text-secondary font-mono px-8 py-3.5 rounded hover:border-green-500/30 transition-colors"
          >
            See how it works
          </a>
        </div>

        {/* Stats bar */}
        <div className="mt-20 max-w-2xl mx-auto grid grid-cols-3 gap-px bg-border rounded-xl overflow-hidden">
          {[
            { target: 6,  prefix: "",  label: "SENSOR TOPICS" },
            { target: 50, prefix: "<", label: "LATENCY ms"    },
            { target: 0,  prefix: "",  label: "DEPENDENCIES"  },
          ].map(({ target, prefix, label }) => (
            <div key={label} className="bg-card px-6 py-6 text-center">
              <p className="font-mono text-3xl font-bold text-green-glow glow-text">
                <Counter target={target} prefix={prefix} />
              </p>
              <p className="font-mono text-xs text-text-muted tracking-widest mt-1">
                {label}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Features ── */}
      <section id="features" className="max-w-5xl mx-auto px-6 py-20">
        <p className="font-mono text-xs text-green-500 tracking-widest mb-3">
          {"// CAPABILITIES"}
        </p>
        <h2 className="font-mono text-3xl font-bold text-text-primary mb-10">
          What this system does.
        </h2>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-px bg-border rounded-xl overflow-hidden">
          {FEATURES.map(({ Icon, title, desc }) => (
            <div key={title} className="bg-card p-6 card-hover group">
              <div className="w-10 h-10 rounded-lg border border-border flex items-center justify-center mb-4 group-hover:border-green-500/40 transition-colors">
                <Icon size={18} className="text-text-secondary" />
              </div>
              <p className="font-mono text-sm font-bold text-text-primary mb-2">
                {title}
              </p>
              <p className="text-text-secondary text-sm leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Architecture ── */}
      <section id="stack" className="max-w-5xl mx-auto px-6 py-20">
        <p className="font-mono text-xs text-green-500 tracking-widest mb-3">
          {"// ARCHITECTURE"}
        </p>
        <h2 className="font-mono text-3xl font-bold text-text-primary mb-10">
          Data flow, end to end.
        </h2>

        {/* Flow diagram */}
        <div className="flex flex-col md:flex-row items-center justify-center">
          {ARCH_NODES.map((node, i) => (
            <div key={node.label} className="flex flex-col md:flex-row items-center">
              <div className="bg-card border border-border rounded-xl px-5 py-4 text-center min-w-[130px]">
                <p
                  className={`font-mono text-xs font-bold tracking-widest ${
                    node.amber ? "text-amber-400" : "text-green-400"
                  }`}
                >
                  {node.label}
                </p>
                <p className="font-mono text-xs text-text-muted mt-0.5">{node.sub}</p>
              </div>
              {i < ARCH_NODES.length - 1 && (
                <>
                  <span className="hidden md:block font-mono text-text-muted text-lg px-3">
                    ←─→
                  </span>
                  <span className="md:hidden font-mono text-text-muted text-lg py-1">
                    ↕
                  </span>
                </>
              )}
            </div>
          ))}
        </div>

        {/* Topic table */}
        <div className="bg-surface border border-border rounded-xl p-5 font-mono text-xs mt-8">
          <p className="text-text-muted mb-3">{"// MQTT topic map"}</p>
          <div className="space-y-2">
            {TOPIC_ROWS.map(([topic, dir, value, comment]) => (
              <div
                key={topic}
                className="grid grid-cols-[1fr_auto_auto_1fr] gap-4 items-center"
              >
                <span className="text-text-primary">{topic}</span>
                <span className={dir === "←" ? "text-amber-400" : "text-green-400"}>
                  {dir}
                </span>
                <span className="text-green-glow">{value}</span>
                <span className="text-text-muted">{comment}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA Section ── */}
      <section className="py-24 text-center px-6">
        <p className="font-mono text-xs text-green-500 tracking-widest mb-4">
          {"// GET STARTED"}
        </p>
        <h2 className="font-mono text-3xl font-bold text-text-primary mb-4">
          Ready to connect your hardware?
        </h2>
        <p className="text-text-secondary text-sm max-w-lg mx-auto mb-8 leading-relaxed">
          Edit{" "}
          <code className="bg-surface px-1.5 py-0.5 rounded text-green-400 text-sm">
            lib/mqtt.ts
          </code>{" "}
          with your HiveMQ credentials, flash the ESP32, and open the dashboard.
        </p>
        <Link
          href="/login"
          className="inline-flex items-center gap-2 bg-green-500 text-bg font-mono font-bold px-8 py-3.5 rounded hover:bg-green-400 transition-colors"
        >
          Open Dashboard
          <ArrowRight size={16} />
        </Link>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t border-border py-8 px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
        <p className="font-mono text-xs text-text-muted">
          SMARTROOM © 2025 — EEE 405
        </p>
        <p className="font-mono text-xs text-text-muted">
          Built on ESP32 × HiveMQ × Next.js
        </p>
      </footer>
    </div>
  );
}

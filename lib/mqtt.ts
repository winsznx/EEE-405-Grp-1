"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import type { MqttClient } from "mqtt";
import { PRESENCE_THRESHOLD_CM } from "./constants";

export const MQTT_CONFIG = {
  brokerUrl: "wss://YOUR_CLUSTER.s1.eu.hivemq.cloud:8884/mqtt",
  username: "YOUR_USERNAME",
  password: "YOUR_PASSWORD",
  clientId: `smartroom_web_${Math.random().toString(16).slice(3)}`,
};

export const TOPICS: { [key: string]: string } = {
  temperature: "home/temperature",
  humidity: "home/humidity",
  distance: "home/distance",
  status: "home/status",
  lightState: "home/light/state",
  fanState: "home/fan/state",
  lightControl: "home/light",
  fanControl: "home/fan",
};

export type DeviceState = {
  temperature: number | null;
  humidity: number | null;
  distance: number | null;
  status: string;
  lightOn: boolean;
  fanOn: boolean;
  personDetected: boolean;
};

export type ConnectionStatus = "connecting" | "connected" | "disconnected" | "error";

type LogEntry = { time: string; topic: string; payload: string };

const INITIAL_STATE: DeviceState = {
  temperature: null,
  humidity: null,
  distance: null,
  status: "",
  lightOn: false,
  fanOn: false,
  personDetected: false,
};

export function useMQTT(): {
  connectionStatus: ConnectionStatus;
  deviceState: DeviceState;
  log: LogEntry[];
  toggleLight: () => void;
  toggleFan: () => void;
  publish: (topic: string, payload: string) => void;
} {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("connecting");
  const [deviceState, setDeviceState] = useState<DeviceState>(INITIAL_STATE);
  const [log, setLog] = useState<LogEntry[]>([]);

  const clientRef = useRef<MqttClient | null>(null);
  const deviceStateRef = useRef<DeviceState>(INITIAL_STATE);

  const pushLog = (topic: string, payload: string) => {
    const entry: LogEntry = {
      time: new Date().toLocaleTimeString("en-US", { hour12: false }),
      topic,
      payload,
    };
    setLog((prev) => [entry, ...prev].slice(0, 50));
  };

  const publish = useCallback((topic: string, payload: string) => {
    clientRef.current?.publish(topic, payload);
  }, []);

  const toggleLight = useCallback(() => {
    if (!clientRef.current) return;
    const next = deviceStateRef.current.lightOn ? "OFF" : "ON";
    clientRef.current.publish(TOPICS.lightControl, next);
    pushLog(`→ ${TOPICS.lightControl}`, next);
  }, []);

  const toggleFan = useCallback(() => {
    if (!clientRef.current) return;
    const next = deviceStateRef.current.fanOn ? "OFF" : "ON";
    clientRef.current.publish(TOPICS.fanControl, next);
    pushLog(`→ ${TOPICS.fanControl}`, next);
  }, []);

  useEffect(() => {
    let mounted = true;

    (async () => {
      const mqttModule = await import("mqtt");
      if (!mounted) return;

      const client = mqttModule.connect(MQTT_CONFIG.brokerUrl, {
        username: MQTT_CONFIG.username,
        password: MQTT_CONFIG.password,
        clientId: MQTT_CONFIG.clientId,
        rejectUnauthorized: false,
      });

      clientRef.current = client;

      client.on("connect", () => {
        if (!mounted) return;
        setConnectionStatus("connected");
        client.subscribe([
          TOPICS.temperature,
          TOPICS.humidity,
          TOPICS.distance,
          TOPICS.status,
          TOPICS.lightState,
          TOPICS.fanState,
        ]);
      });

      client.on("error", () => {
        if (!mounted) return;
        setConnectionStatus("error");
      });

      client.on("offline", () => {
        if (!mounted) return;
        setConnectionStatus("disconnected");
      });

      client.on("reconnect", () => {
        if (!mounted) return;
        setConnectionStatus("connecting");
      });

      client.on("message", (topic: string, message: Buffer) => {
        if (!mounted) return;
        const payload = message.toString().trim();

        pushLog(topic, payload);

        setDeviceState((prev) => {
          const next = { ...prev };

          switch (topic) {
            case TOPICS.temperature:
              next.temperature = parseFloat(payload);
              break;
            case TOPICS.humidity:
              next.humidity = parseFloat(payload);
              break;
            case TOPICS.distance:
              next.distance = parseFloat(payload);
              next.personDetected = parseFloat(payload) < PRESENCE_THRESHOLD_CM;
              break;
            case TOPICS.status:
              next.status = payload;
              break;
            case TOPICS.lightState:
              next.lightOn = payload.toUpperCase() === "ON";
              break;
            case TOPICS.fanState:
              next.fanOn = payload.toUpperCase() === "ON";
              break;
          }

          deviceStateRef.current = next;
          return next;
        });
      });
    })();

    return () => {
      mounted = false;
      if (clientRef.current) {
        clientRef.current.end(true);
        clientRef.current = null;
      }
    };
  }, []);

  return { connectionStatus, deviceState, log, toggleLight, toggleFan, publish };
}

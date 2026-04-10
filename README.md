# SmartRoom — IoT Dashboard

EEE 405 Smart Room Automation · ESP32 + HiveMQ + Next.js

A custom web dashboard that replaces Blynk as the control interface for an ESP32-based room automation system. The browser connects directly to a HiveMQ Cloud MQTT broker over WebSocket. The ESP32 connects to the same broker over TLS. No backend. No database.

```
Browser ←──MQTT/WSS──→ HiveMQ Cloud ←──MQTT/TLS──→ ESP32 ←──→ Relays + Sensors
```

---

## 1. HiveMQ Cloud Setup

1. Go to [hivemq.com/mqtt-cloud-broker](https://www.hivemq.com/mqtt-cloud-broker/) and create a free account.
2. Create a new **Serverless** cluster. Note the cluster URL — it looks like:
   ```
   abc123.s1.eu.hivemq.cloud
   ```
3. Under **Access Management**, create a credential pair (username + password).
4. Confirm the following ports are available on your cluster:
   - **8883** — MQTT over TLS (used by ESP32 / PubSubClient)
   - **8884** — MQTT over WebSocket + TLS (used by the browser / mqtt.js)

---

## 2. Web Dashboard — Configure `lib/mqtt.ts`

Open `lib/mqtt.ts` and fill in `MQTT_CONFIG`:

```ts
export const MQTT_CONFIG = {
  brokerUrl: "wss://YOUR_CLUSTER.s1.eu.hivemq.cloud:8884/mqtt",
  username:  "YOUR_USERNAME",
  password:  "YOUR_PASSWORD",
  clientId:  `smartroom_web_${Math.random().toString(16).slice(3)}`,
};
```

| Field | Value |
|-------|-------|
| `brokerUrl` | `wss://<your-cluster>.s1.eu.hivemq.cloud:8884/mqtt` — note **8884**, not 1883 |
| `username` | HiveMQ Access Management username |
| `password` | HiveMQ Access Management password |
| `clientId` | Auto-generated — leave as-is |

Then start the development server:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## 3. Arduino Setup

### 3.1 Install Arduino Libraries

Install via **Arduino IDE → Sketch → Include Library → Manage Libraries**:

| Library | Author | Version |
|---------|--------|---------|
| PubSubClient | Nick O'Leary | 2.8.x |
| DHT sensor library | Adafruit | latest |
| Adafruit Unified Sensor | Adafruit | latest (dependency of DHT) |

### 3.2 Configure `SmartRoom.ino`

Open `SmartRoom.ino` and edit the configuration block at the top:

```c
#define WIFI_SSID       "YOUR_WIFI_NAME"
#define WIFI_PASSWORD   "YOUR_WIFI_PASSWORD"
#define MQTT_BROKER     "YOUR_CLUSTER.s1.eu.hivemq.cloud"
#define MQTT_PORT       8883
#define MQTT_USERNAME   "YOUR_USERNAME"
#define MQTT_PASSWORD   "YOUR_PASSWORD"
#define MQTT_CLIENT_ID  "smartroom_esp32"
```

Use the same username and password you set in HiveMQ. The broker hostname is your cluster URL **without** `wss://` or port.

### 3.3 Upload

1. Select board: **ESP32 Dev Module** (or your specific variant).
2. Select the correct COM/serial port.
3. Upload. Open Serial Monitor at **115200 baud** to confirm WiFi and MQTT connect.

---

## 4. Wiring Table

| ESP32 GPIO | Connected To | Notes |
|-----------|-------------|-------|
| GPIO 4 | DHT11/22 DATA | Pull-up resistor (4.7 kΩ) between DATA and 3.3 V |
| GPIO 5 | HC-SR04 TRIG | Direct connection, 3.3 V signal |
| GPIO 18 | HC-SR04 ECHO | **Voltage divider required** — see below |
| GPIO 26 | Relay CH1 IN | Controls room light |
| GPIO 27 | Relay CH2 IN | Controls room fan |
| GND | HC-SR04 GND, Relay GND, DHT GND | Common ground |
| 3.3 V | DHT VCC | DHT11/22 power |
| 5 V (VIN) | HC-SR04 VCC, Relay VCC | Ultrasonic and relay modules need 5 V |

### Echo Pin Voltage Divider (REQUIRED)

The HC-SR04 ECHO pin outputs **5 V**. GPIO 18 on the ESP32 is **3.3 V tolerant only**. Without a voltage divider you will damage the GPIO over time.

```
HC-SR04 ECHO ──[ 1 kΩ ]──┬── GPIO 18
                          │
                        [ 2 kΩ ]
                          │
                         GND
```

This divides 5 V → 3.3 V (within 1% of the rail).

---

## 5. MQTT Topic Reference

| Key | Topic | Direction | Payload |
|-----|-------|-----------|---------|
| temperature | `home/temperature` | ESP32 → Web | Float string, e.g. `"28.4"` |
| humidity | `home/humidity` | ESP32 → Web | Float string, e.g. `"65.2"` |
| distance | `home/distance` | ESP32 → Web | Float string, e.g. `"82.3"` |
| status | `home/status` | ESP32 → Web | Plain string |
| lightState | `home/light/state` | ESP32 → Web | `"ON"` or `"OFF"` (retained) |
| fanState | `home/fan/state` | ESP32 → Web | `"ON"` or `"OFF"` (retained) |
| lightControl | `home/light` | Web → ESP32 | `"ON"` or `"OFF"` |
| fanControl | `home/fan` | Web → ESP32 | `"ON"` or `"OFF"` |

Topic strings in `SmartRoom.ino` (`#define TOPIC_*`) and `lib/mqtt.ts` (`TOPICS`) are identical. Changing either requires updating both.

---

## 6. Automation Thresholds

| Constant | Value | Defined In |
|----------|-------|-----------|
| `PRESENCE_THRESHOLD_CM` | 120 cm | `lib/constants.ts`, `SmartRoom.ino` |
| `TEMP_FAN_THRESHOLD` | 30 °C | `lib/constants.ts`, `SmartRoom.ino` |

**Automation rules:**
- Distance < 120 cm → light ON (relay CH1)
- Temperature ≥ 30 °C → fan ON (relay CH2)
- Automation runs after every sensor read (every 3 seconds).
- Manual dashboard commands override automation, but automation overwrites the manual state on the next sensor cycle.

If you change a threshold, update the value in **both** `lib/constants.ts` and `SmartRoom.ino` and re-upload the firmware.

---

## 7. Dashboard Login

| Field | Value |
|-------|-------|
| Username | `admin` |
| Password | `smartroom405` |

Credentials are defined in `lib/constants.ts` → `DEMO_CREDENTIALS`. Auth state is stored in `sessionStorage` only — it clears when the browser tab closes.

---

## 8. Project Structure

```
smartroom/
├── app/
│   ├── layout.tsx          Root layout, metadata
│   ├── globals.css         CSS variables, Tailwind, utility classes
│   ├── page.tsx            Landing page
│   ├── login/page.tsx      Login page
│   └── dashboard/page.tsx  Dashboard (auth-guarded)
├── lib/
│   ├── mqtt.ts             MQTT_CONFIG, TOPICS, useMQTT hook
│   └── constants.ts        PRESENCE_THRESHOLD_CM, TEMP_FAN_THRESHOLD, DEMO_CREDENTIALS
├── next.config.js          Webpack fallbacks for net/tls/fs
├── tailwind.config.js      Color aliases + font families
├── SmartRoom.ino           ESP32 firmware
└── README.md               This file
```

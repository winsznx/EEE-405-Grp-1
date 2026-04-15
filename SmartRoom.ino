// =============================================================================
// SmartRoom.ino — ESP32 firmware for EEE 405 IoT project
// Dual control plane: HiveMQ Cloud (web dashboard) + Sinric Pro (Alexa voice)
// Reads DHT11/22 (temp + humidity) and HC-SR04 (distance/presence).
// Controls two relay channels: light (CH1) and fan (CH2).
// All state changes (MQTT, Alexa, automation) sync both HiveMQ and Sinric.
// =============================================================================

// ── Libraries ────────────────────────────────────────────────────────────────
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <DHT.h>
#include <SinricPro.h>
#include <SinricProSwitch.h>

// =============================================================================
// SECTION 1 — USER CONFIGURATION (fill in before upload)
// =============================================================================

#define WIFI_SSID       "YOUR_WIFI_NAME"
#define WIFI_PASSWORD   "YOUR_WIFI_PASSWORD"

// ── HiveMQ Cloud (web dashboard) ──
#define MQTT_BROKER     "YOUR_CLUSTER.s1.eu.hivemq.cloud"
#define MQTT_PORT       8883
#define MQTT_USERNAME   "YOUR_MQTT_USERNAME"
#define MQTT_PASSWORD   "YOUR_MQTT_PASSWORD"
#define MQTT_CLIENT_ID  "smartroom_esp32"

// ── Sinric Pro (Alexa voice control) ──
#define SINRIC_APP_KEY    "YOUR_SINRIC_APP_KEY"
#define SINRIC_APP_SECRET "YOUR_SINRIC_APP_SECRET"
#define SINRIC_LIGHT_ID   "YOUR_SINRIC_LIGHT_DEVICE_ID"
#define SINRIC_FAN_ID     "YOUR_SINRIC_FAN_DEVICE_ID"

// =============================================================================
// SECTION 2 — PIN MAP
// =============================================================================

#define PIN_DHT         4
#define PIN_TRIG        5
// ECHO pin voltage divider REQUIRED:
//   HC-SR04 ECHO outputs 5V; ESP32 GPIO 18 is 3.3V tolerant.
//   Without a divider you will damage the GPIO over time.
//   Wire: ECHO → 1kΩ → GPIO 18 → 2kΩ → GND  (divides 5V → 3.3V)
#define PIN_ECHO        18
#define PIN_RELAY_LIGHT 26
#define PIN_RELAY_FAN   27
#define DHT_TYPE        DHT11  // change to DHT22 if applicable

// =============================================================================
// SECTION 3 — MQTT TOPICS  (must match TOPICS in lib/mqtt.ts character-for-character)
// =============================================================================

#define TOPIC_TEMP      "home/temperature"
#define TOPIC_HUMID     "home/humidity"
#define TOPIC_DISTANCE  "home/distance"
#define TOPIC_STATUS    "home/status"
#define TOPIC_LIGHT_CMD "home/light"
#define TOPIC_FAN_CMD   "home/fan"
#define TOPIC_LIGHT_ST  "home/light/state"
#define TOPIC_FAN_ST    "home/fan/state"

// =============================================================================
// SECTION 4 — AUTOMATION THRESHOLDS  (must match lib/constants.ts)
// =============================================================================

#define PRESENCE_THRESHOLD_CM  120.0
#define TEMP_FAN_THRESHOLD     30.0

// =============================================================================
// SECTION 5 — TIMING
// =============================================================================

#define SENSOR_INTERVAL 3000

// ── Globals ───────────────────────────────────────────────────────────────────

WiFiClientSecure wifiClient;
PubSubClient     mqttClient(wifiClient);
DHT              dht(PIN_DHT, DHT_TYPE);

bool  lightOn       = false;
bool  fanOn         = false;
long  lastSensorMs  = -SENSOR_INTERVAL;

// Flag to prevent feedback loops between control planes
bool sinricOrigin = false;
bool mqttOrigin   = false;

// ── Forward declarations ──────────────────────────────────────────────────────

void connectWiFi();
void connectMQTT();
void mqttCallback(char* topic, byte* payload, unsigned int length);
void publishRetained(const char* topic, const char* payload);
float readDistance();
void runSensorCycle();
void runAutomation(float distanceCm, float temperatureC);
void setLight(bool on, const char* source);
void setFan(bool on, const char* source);
void setupSinricPro();

// =============================================================================
// Sinric Pro callbacks — called when Alexa issues a voice command
// =============================================================================

bool onLightPowerState(const String &deviceId, bool &state) {
  Serial.printf("SINRIC [light] = %s\n", state ? "ON" : "OFF");
  sinricOrigin = true;
  setLight(state, "sinric");
  sinricOrigin = false;
  return true;
}

bool onFanPowerState(const String &deviceId, bool &state) {
  Serial.printf("SINRIC [fan] = %s\n", state ? "ON" : "OFF");
  sinricOrigin = true;
  setFan(state, "sinric");
  sinricOrigin = false;
  return true;
}

// =============================================================================
// Unified state setters — single place for relay + MQTT publish + Sinric sync
// =============================================================================

void setLight(bool on, const char* source) {
  if (lightOn == on) return;
  lightOn = on;
  digitalWrite(PIN_RELAY_LIGHT, on ? HIGH : LOW);
  publishRetained(TOPIC_LIGHT_ST, on ? "ON" : "OFF");

  // Sync Sinric if the change didn't originate from Sinric
  if (!sinricOrigin) {
    SinricProSwitch &sw = SinricPro[SINRIC_LIGHT_ID];
    sw.sendPowerStateEvent(on);
  }
  Serial.printf("LIGHT → %s (via %s)\n", on ? "ON" : "OFF", source);
}

void setFan(bool on, const char* source) {
  if (fanOn == on) return;
  fanOn = on;
  digitalWrite(PIN_RELAY_FAN, on ? HIGH : LOW);
  publishRetained(TOPIC_FAN_ST, on ? "ON" : "OFF");

  // Sync Sinric if the change didn't originate from Sinric
  if (!sinricOrigin) {
    SinricProSwitch &sw = SinricPro[SINRIC_FAN_ID];
    sw.sendPowerStateEvent(on);
  }
  Serial.printf("FAN   → %s (via %s)\n", on ? "ON" : "OFF", source);
}

// =============================================================================
// setupSinricPro()
// =============================================================================

void setupSinricPro() {
  SinricProSwitch &lightSwitch = SinricPro[SINRIC_LIGHT_ID];
  lightSwitch.onPowerState(onLightPowerState);

  SinricProSwitch &fanSwitch = SinricPro[SINRIC_FAN_ID];
  fanSwitch.onPowerState(onFanPowerState);

  SinricPro.onConnected([]() { Serial.println("Sinric Pro connected."); });
  SinricPro.onDisconnected([]() { Serial.println("Sinric Pro disconnected."); });

  SinricPro.begin(SINRIC_APP_KEY, SINRIC_APP_SECRET);
}

// =============================================================================
// setup()
// =============================================================================

void setup() {
  Serial.begin(115200);

  pinMode(PIN_TRIG,        OUTPUT);
  pinMode(PIN_ECHO,        INPUT);
  pinMode(PIN_RELAY_LIGHT, OUTPUT);
  pinMode(PIN_RELAY_FAN,   OUTPUT);

  digitalWrite(PIN_RELAY_LIGHT, LOW);
  digitalWrite(PIN_RELAY_FAN,   LOW);

  dht.begin();
  connectWiFi();

  // ── HiveMQ TLS ──
  wifiClient.setInsecure();
  mqttClient.setServer(MQTT_BROKER, MQTT_PORT);
  mqttClient.setCallback(mqttCallback);
  mqttClient.setBufferSize(512);
  connectMQTT();

  // ── Sinric Pro ──
  setupSinricPro();
}

// =============================================================================
// loop()
// =============================================================================

void loop() {
  if (!mqttClient.connected()) {
    connectMQTT();
  }
  mqttClient.loop();
  SinricPro.handle();

  long now = millis();
  if (now - lastSensorMs >= SENSOR_INTERVAL) {
    lastSensorMs = now;
    runSensorCycle();
  }
}

// =============================================================================
// connectWiFi()
// =============================================================================

void connectWiFi() {
  Serial.printf("Connecting to WiFi: %s\n", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.printf("\nWiFi connected — IP: %s\n", WiFi.localIP().toString().c_str());
}

// =============================================================================
// connectMQTT()
// =============================================================================

void connectMQTT() {
  while (!mqttClient.connected()) {
    Serial.printf("Connecting to MQTT broker %s:%d ...\n", MQTT_BROKER, MQTT_PORT);
    if (mqttClient.connect(MQTT_CLIENT_ID, MQTT_USERNAME, MQTT_PASSWORD)) {
      Serial.println("MQTT connected.");
      mqttClient.subscribe(TOPIC_LIGHT_CMD);
      mqttClient.subscribe(TOPIC_FAN_CMD);
      publishRetained(TOPIC_LIGHT_ST, lightOn ? "ON" : "OFF");
      publishRetained(TOPIC_FAN_ST, fanOn ? "ON" : "OFF");
    } else {
      Serial.printf("MQTT connect failed (rc=%d). Retrying in 3 s.\n", mqttClient.state());
      delay(3000);
    }
  }
}

// =============================================================================
// mqttCallback() — handles commands from the web dashboard
// =============================================================================

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  char buf[64];
  unsigned int copyLen = (length < sizeof(buf) - 1) ? length : sizeof(buf) - 1;
  memcpy(buf, payload, copyLen);
  buf[copyLen] = '\0';

  String cmd = String(buf);
  cmd.trim();
  cmd.toUpperCase();

  Serial.printf("MQTT CMD [%s] = %s\n", topic, cmd.c_str());

  if (String(topic) == TOPIC_LIGHT_CMD) {
    if (cmd == "ON")       setLight(true,  "mqtt");
    else if (cmd == "OFF") setLight(false, "mqtt");
  } else if (String(topic) == TOPIC_FAN_CMD) {
    if (cmd == "ON")       setFan(true,  "mqtt");
    else if (cmd == "OFF") setFan(false, "mqtt");
  }
}

// =============================================================================
// publishRetained()
// =============================================================================

void publishRetained(const char* topic, const char* payload) {
  mqttClient.publish(topic, payload, true);
}

// =============================================================================
// readDistance()
// =============================================================================

float readDistance() {
  digitalWrite(PIN_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);

  long duration = pulseIn(PIN_ECHO, HIGH, 30000);
  if (duration == 0) return -1.0;
  return (duration * 0.0343) / 2.0;
}

// =============================================================================
// runSensorCycle()
// =============================================================================

void runSensorCycle() {
  float temperature = dht.readTemperature();
  float humidity    = dht.readHumidity();
  float distanceCm  = readDistance();

  char buf[32];

  if (!isnan(temperature)) {
    snprintf(buf, sizeof(buf), "%.1f", temperature);
    mqttClient.publish(TOPIC_TEMP, buf);
  }

  if (!isnan(humidity)) {
    snprintf(buf, sizeof(buf), "%.1f", humidity);
    mqttClient.publish(TOPIC_HUMID, buf);
  }

  if (distanceCm > 0) {
    snprintf(buf, sizeof(buf), "%.1f", distanceCm);
    mqttClient.publish(TOPIC_DISTANCE, buf);
  }

  runAutomation(distanceCm, temperature);
}

// =============================================================================
// runAutomation()
// =============================================================================

void runAutomation(float distanceCm, float temperatureC) {
  bool personDetected = (distanceCm > 0 && distanceCm < PRESENCE_THRESHOLD_CM);
  if (personDetected != lightOn) {
    setLight(personDetected, "auto");
  }

  bool tempHigh = (!isnan(temperatureC) && temperatureC >= TEMP_FAN_THRESHOLD);
  if (tempHigh != fanOn) {
    setFan(tempHigh, "auto");
  }

  String statusMsg = "";
  if (personDetected && tempHigh) {
    statusMsg = "Room occupied — light auto ON, fan auto ON";
  } else if (personDetected) {
    statusMsg = "Room occupied — light auto ON";
  } else if (tempHigh) {
    statusMsg = "Room clear — fan auto ON (temp)";
  } else {
    statusMsg = "Room clear — all auto OFF";
  }
  mqttClient.publish(TOPIC_STATUS, statusMsg.c_str());
}

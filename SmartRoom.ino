// =============================================================================
// SmartRoom.ino — ESP32 firmware for EEE 405 IoT project
// Connects to HiveMQ Cloud via TLS (port 8883) using PubSubClient.
// Reads DHT11/22 (temp + humidity) and HC-SR04 (distance/presence).
// Controls two relay channels: light (CH1) and fan (CH2).
// Publishes sensor data every SENSOR_INTERVAL ms; runs automation after each read.
// =============================================================================

// ── Libraries ────────────────────────────────────────────────────────────────
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <DHT.h>

// =============================================================================
// SECTION 1 — USER CONFIGURATION (fill in before upload)
// =============================================================================

#define WIFI_SSID       "YOUR_WIFI_NAME"
#define WIFI_PASSWORD   "YOUR_WIFI_PASSWORD"
#define MQTT_BROKER     "YOUR_CLUSTER.s1.eu.hivemq.cloud"
#define MQTT_PORT       8883
#define MQTT_USERNAME   "YOUR_USERNAME"
#define MQTT_PASSWORD   "YOUR_PASSWORD"
#define MQTT_CLIENT_ID  "smartroom_esp32"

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

#define PRESENCE_THRESHOLD_CM  120.0   // distance < this → person detected → light ON
#define TEMP_FAN_THRESHOLD     30.0    // temperature >= this → fan ON

// =============================================================================
// SECTION 5 — TIMING
// =============================================================================

#define SENSOR_INTERVAL 3000   // milliseconds between sensor reads

// ── Globals ───────────────────────────────────────────────────────────────────

WiFiClientSecure wifiClient;
PubSubClient     mqttClient(wifiClient);
DHT              dht(PIN_DHT, DHT_TYPE);

bool  lightOn       = false;
bool  fanOn         = false;
long  lastSensorMs  = -SENSOR_INTERVAL;   // fire immediately on first loop

// ── Forward declarations ──────────────────────────────────────────────────────

void connectWiFi();
void connectMQTT();
void mqttCallback(char* topic, byte* payload, unsigned int length);
void publishRetained(const char* topic, const char* payload);
float readDistance();
void runSensorCycle();
void runAutomation(float distanceCm, float temperatureC);

// =============================================================================
// setup()
// =============================================================================

void setup() {
  Serial.begin(115200);

  pinMode(PIN_TRIG,        OUTPUT);
  pinMode(PIN_ECHO,        INPUT);
  pinMode(PIN_RELAY_LIGHT, OUTPUT);
  pinMode(PIN_RELAY_FAN,   OUTPUT);

  // Relays are active-HIGH; start with both OFF
  digitalWrite(PIN_RELAY_LIGHT, LOW);
  digitalWrite(PIN_RELAY_FAN,   LOW);

  dht.begin();

  connectWiFi();

  // Skip TLS certificate verification — acceptable for EEE 405.
  // For production, replace with wifiClient.setCACert(ca_cert).
  wifiClient.setInsecure();

  mqttClient.setServer(MQTT_BROKER, MQTT_PORT);
  mqttClient.setCallback(mqttCallback);
  mqttClient.setBufferSize(512);

  connectMQTT();
}

// =============================================================================
// loop()
// =============================================================================

void loop() {
  if (!mqttClient.connected()) {
    connectMQTT();
  }
  mqttClient.loop();

  long now = millis();
  if (now - lastSensorMs >= SENSOR_INTERVAL) {
    lastSensorMs = now;
    runSensorCycle();
  }
}

// =============================================================================
// connectWiFi() — blocking until associated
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
// connectMQTT() — blocking reconnect loop with 3 s retry interval
// =============================================================================

void connectMQTT() {
  while (!mqttClient.connected()) {
    Serial.printf("Connecting to MQTT broker %s:%d ...\n", MQTT_BROKER, MQTT_PORT);
    if (mqttClient.connect(MQTT_CLIENT_ID, MQTT_USERNAME, MQTT_PASSWORD)) {
      Serial.println("MQTT connected.");
      // Re-subscribe to both command topics after every (re)connect
      mqttClient.subscribe(TOPIC_LIGHT_CMD);
      mqttClient.subscribe(TOPIC_FAN_CMD);
    } else {
      Serial.printf("MQTT connect failed (rc=%d). Retrying in 3 s.\n", mqttClient.state());
      delay(3000);
    }
  }
}

// =============================================================================
// mqttCallback() — handles incoming commands from the web dashboard
// =============================================================================

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  // Copy payload into a null-terminated string
  char buf[64];
  unsigned int copyLen = (length < sizeof(buf) - 1) ? length : sizeof(buf) - 1;
  memcpy(buf, payload, copyLen);
  buf[copyLen] = '\0';

  // Trim leading/trailing whitespace and convert to uppercase
  String cmd = String(buf);
  cmd.trim();
  cmd.toUpperCase();

  Serial.printf("CMD [%s] = %s\n", topic, cmd.c_str());

  if (String(topic) == TOPIC_LIGHT_CMD) {
    if (cmd == "ON") {
      lightOn = true;
      digitalWrite(PIN_RELAY_LIGHT, HIGH);
      publishRetained(TOPIC_LIGHT_ST, "ON");
    } else if (cmd == "OFF") {
      lightOn = false;
      digitalWrite(PIN_RELAY_LIGHT, LOW);
      publishRetained(TOPIC_LIGHT_ST, "OFF");
    }
    // Any other payload is ignored per spec
  } else if (String(topic) == TOPIC_FAN_CMD) {
    if (cmd == "ON") {
      fanOn = true;
      digitalWrite(PIN_RELAY_FAN, HIGH);
      publishRetained(TOPIC_FAN_ST, "ON");
    } else if (cmd == "OFF") {
      fanOn = false;
      digitalWrite(PIN_RELAY_FAN, LOW);
      publishRetained(TOPIC_FAN_ST, "OFF");
    }
  }
}

// =============================================================================
// publishRetained() — wrapper that always sets the retain flag
// =============================================================================

void publishRetained(const char* topic, const char* payload) {
  mqttClient.publish(topic, payload, true);  // retain = true
}

// =============================================================================
// readDistance() — HC-SR04 ultrasonic ranging, returns cm
// =============================================================================

float readDistance() {
  digitalWrite(PIN_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);

  long duration = pulseIn(PIN_ECHO, HIGH, 30000);  // 30 ms timeout
  if (duration == 0) return -1.0;                  // no echo / out of range
  return (duration * 0.0343) / 2.0;               // sound speed at ~20°C
}

// =============================================================================
// runSensorCycle() — reads all sensors and publishes, then runs automation
// =============================================================================

void runSensorCycle() {
  // ── DHT read ──
  float temperature = dht.readTemperature();
  float humidity    = dht.readHumidity();

  // ── Ultrasonic read ──
  float distanceCm  = readDistance();

  // ── Publish sensor values ──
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

  // ── Automation ──
  runAutomation(distanceCm, temperature);
}

// =============================================================================
// runAutomation() — presence and temperature rules; runs after every sensor read
// =============================================================================

void runAutomation(float distanceCm, float temperatureC) {
  // ── Rule 1: presence → light ──
  bool personDetected = (distanceCm > 0 && distanceCm < PRESENCE_THRESHOLD_CM);
  if (personDetected != lightOn) {
    lightOn = personDetected;
    digitalWrite(PIN_RELAY_LIGHT, lightOn ? HIGH : LOW);
    publishRetained(TOPIC_LIGHT_ST, lightOn ? "ON" : "OFF");
  }

  // ── Rule 2: temperature → fan ──
  bool tempHigh = (!isnan(temperatureC) && temperatureC >= TEMP_FAN_THRESHOLD);
  if (tempHigh != fanOn) {
    fanOn = tempHigh;
    digitalWrite(PIN_RELAY_FAN, fanOn ? HIGH : LOW);
    publishRetained(TOPIC_FAN_ST, fanOn ? "ON" : "OFF");
  }

  // ── Status message ──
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

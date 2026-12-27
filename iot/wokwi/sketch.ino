#include <WiFi.h>
#include <PubSubClient.h>
#include <DHT.h>

const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASSWORD = "";
const char* MQTT_SERVER = "broker.hivemq.com";
const int MQTT_PORT = 1883;

WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);
#define DHT_PIN 15
#define ANALOG_PIN 34
#define STATUS_LED_PIN 2
DHT dht(DHT_PIN, DHT22);

struct Ambulance {
  const char* id;
  float latitude;
  float longitude;
  float speed;
  int battery;
};

Ambulance ambulances[] = {
  {"AMB001",17.3850,78.4867,32.5,95},
  {"AMB002",17.3900,78.4800,28.0,88},
  {"AMB003",17.3750,78.4950,35.0,92},
  {"AMB004",17.3700,78.4740,31.0,90},
  {"AMB005",17.3760,78.4780,29.0,87},
  {"AMB006",17.3820,78.4820,33.0,91},
  {"AMB007",17.3880,78.4880,30.0,89},
  {"AMB008",17.3940,78.4920,34.0,93},
  {"AMB009",17.4000,78.4960,27.0,86},
  {"AMB010",17.4060,78.5000,32.0,94},
  {"AMB011",17.4120,78.5040,30.0,88},
  {"AMB012",17.4180,78.5080,35.0,92},
  {"AMB013",17.4240,78.5120,29.0,87},
  {"AMB014",17.4300,78.5160,33.0,90},
  {"AMB015",17.4360,78.5200,31.0,93},
  {"AMB016",17.4420,78.5240,28.0,85},
  {"AMB017",17.4480,78.5280,34.0,91},
  {"AMB018",17.4540,78.5320,30.0,89},
  {"AMB019",17.4600,78.5360,32.0,94},
  {"AMB020",17.4660,78.5400,29.0,86},
  {"AMB021",17.4720,78.5440,35.0,92},
  {"AMB022",17.4780,78.5480,31.0,90},
  {"AMB023",17.4840,78.5520,28.0,87},
  {"AMB024",17.4900,78.5560,33.0,93},
  {"AMB025",17.4960,78.5600,30.0,89}
};

const int ambulanceCount = sizeof(ambulances) / sizeof(ambulances[0]);
unsigned long previousPublish = 0;

void connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
  }
}

void connectMQTT() {
  while (!mqtt.connected()) {
    String clientId = "MediRoute-" + String((uint32_t)ESP.getEfuseMac(), HEX);
    if (!mqtt.connect(clientId.c_str())) {
      delay(3000);
    }
  }
}

void setup() {
  Serial.begin(115200);
  dht.begin();
  pinMode(STATUS_LED_PIN, OUTPUT);
  randomSeed(micros());
  connectWiFi();
  mqtt.setServer(MQTT_SERVER, MQTT_PORT);
  mqtt.setBufferSize(512);
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) connectWiFi();
  if (!mqtt.connected()) connectMQTT();
  mqtt.loop();

  if (millis() - previousPublish < 5000) return;
  previousPublish = millis();

  for (int i = 0; i < ambulanceCount; i++) {
    Ambulance& unit = ambulances[i];
    unit.latitude += 0.00015;
    unit.longitude += 0.00010;
    unit.speed = 25.0 + random(0, 150) / 10.0;
    unit.battery = unit.battery <= 10 ? 95 : unit.battery - 1;

    float temperature = dht.readTemperature();
    float humidity = dht.readHumidity();
    if (isnan(temperature)) temperature = 25.0;
    if (isnan(humidity)) humidity = 50.0;
    int analogValue = analogRead(ANALOG_PIN);
    digitalWrite(STATUS_LED_PIN, mqtt.connected() ? HIGH : LOW);

    char message[320];
    snprintf(
      message,
      sizeof(message),
      "{\"ambulance_id\":\"%s\",\"latitude\":%.6f,\"longitude\":%.6f,\"speed\":%.1f,\"battery\":%d,\"temperature\":%.1f,\"humidity\":%.1f,\"analog_input\":%d,\"source\":\"wokwi\"}",
      unit.id, unit.latitude, unit.longitude, unit.speed, unit.battery,
      temperature, humidity, analogValue
    );

    char topic[80];
    snprintf(topic, sizeof(topic), "mediroute/ambulance/%s/telemetry", unit.id);
    mqtt.publish(topic, message);
    mqtt.loop();
  }
}

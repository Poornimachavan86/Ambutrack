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

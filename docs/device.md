# Smart-bin device (sensor + GPS module)

A dustbin with a device adds itself to the system. Nobody types it in on the dashboard.

## How it works
1. The admin sets a shared secret in `backend/.env`: `SENSOR_API_KEY=some-long-random-text`. Without it the sensor endpoints are switched off.
2. On boot, the device waits for a GPS fix and calls `POST /sensors/register` with its own `device_id` and position.
   - First time: a new **active** dustbin is created (code `BIN-001`, `BIN-002`, ...) at the GPS position, starting at 0%. The admin gets a notification.
   - Later times: the same dustbin is returned, and its position is updated if it moved more than ~20 m.
3. Every few minutes the device sends `POST /sensors/readings` with `device_id`, the fill level (or the ultrasonic distance) and its GPS position.
   - The reading is stored as a real reading (`is_simulated = false`). At the threshold a collection task and an alert are created right away.
   - An unknown `device_id` that sends latitude/longitude registers itself too, so step 2 is optional.
4. The simulator never touches these bins. The dashboard marks them **Sensor** / **Live sensor**.

The admin can still rename the location, set capacity and waste type, or deactivate the bin on the Dustbins page.

## API
All calls need the header `X-Sensor-Key: <SENSOR_API_KEY>`.

```http
POST /sensors/register
{"device_id": "esp32-a1b2c3", "latitude": 31.520412, "longitude": 74.358701,
 "capacity_litres": 120, "waste_type": "General waste"}          // last two optional
-> {"dustbin_id": 7, "code": "BIN-007", "created": true}

POST /sensors/readings
{"device_id": "esp32-a1b2c3", "distance_cm": 31.0, "latitude": 31.520415, "longitude": 74.358702,
 "battery_pct": 87, "temperature_c": 33}                          // send fill_percentage or distance_cm
-> 201, the stored reading
```

`distance_cm` is the ultrasonic distance from the lid to the waste. The backend turns it into a fill percentage
from the bin's depth (a 120 L bin is about 93 cm deep).

## Hardware used in the example
- ESP32 dev board (Wi-Fi)
- NEO-6M GPS module (UART, 9600 baud): TX to GPIO16, RX to GPIO17
- HC-SR04 ultrasonic sensor on the lid, pointing down: TRIG to GPIO5, ECHO to GPIO18 (use a voltage divider: ECHO is 5 V)

Arduino libraries: TinyGPSPlus, ArduinoJson (and the ESP32 core, which has WiFi and HTTPClient).

## ESP32 sketch
```cpp
#include <WiFi.h>
#include <HTTPClient.h>
#include <TinyGPSPlus.h>
#include <ArduinoJson.h>

const char* WIFI_SSID = "your-wifi";
const char* WIFI_PASS = "your-password";
const char* API = "http://192.168.1.10:8000";        // backend URL (PC IP on the same Wi-Fi, or the deployed URL)
const char* SENSOR_KEY = "same-as-SENSOR_API_KEY";
const int TRIG = 5, ECHO = 18;
const unsigned long SEND_EVERY_MS = 5UL * 60UL * 1000UL;  // every 5 minutes

TinyGPSPlus gps;
HardwareSerial gpsSerial(2);
String deviceId;

float readDistanceCm() {
  digitalWrite(TRIG, LOW); delayMicroseconds(2);
  digitalWrite(TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long us = pulseIn(ECHO, HIGH, 30000);               // 0 = no echo
  return us == 0 ? -1 : us / 58.0;
}

void feedGps(unsigned long ms) {
  unsigned long start = millis();
  while (millis() - start < ms) while (gpsSerial.available()) gps.encode(gpsSerial.read());
}

int post(const char* path, JsonDocument& body) {
  HTTPClient http;
  http.begin(String(API) + path);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Sensor-Key", SENSOR_KEY);
  String json; serializeJson(body, json);
  int code = http.POST(json);
  Serial.printf("%s -> %d %s\n", path, code, http.getString().c_str());
  http.end();
  return code;
}

void setup() {
  Serial.begin(115200);
  pinMode(TRIG, OUTPUT); pinMode(ECHO, INPUT);
  gpsSerial.begin(9600, SERIAL_8N1, 16, 17);
  deviceId = "esp32-" + String((uint32_t)ESP.getEfuseMac(), HEX);   // unique per board

  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) delay(500);

  while (!gps.location.isValid()) feedGps(1000);                     // wait for the first GPS fix
  JsonDocument reg;
  reg["device_id"] = deviceId;
  reg["latitude"] = gps.location.lat();
  reg["longitude"] = gps.location.lng();
  post("/sensors/register", reg);                                    // adds the dustbin the first time
}

void loop() {
  feedGps(2000);
  float d = readDistanceCm();
  if (d > 0) {
    JsonDocument r;
    r["device_id"] = deviceId;
    r["distance_cm"] = d;
    if (gps.location.isValid()) {
      r["latitude"] = gps.location.lat();
      r["longitude"] = gps.location.lng();
    }
    post("/sensors/readings", r);
  }
  delay(SEND_EVERY_MS);
}
```

## Try it without hardware
```powershell
$h = @{ "X-Sensor-Key" = "your-key" }
Invoke-RestMethod -Method Post -Uri http://localhost:8000/sensors/register -Headers $h -ContentType "application/json" `
  -Body '{"device_id":"esp32-test01","latitude":31.5204,"longitude":74.3587}'
```
This creates a real dustbin in the database, so use it on a test database or delete the bin afterwards.

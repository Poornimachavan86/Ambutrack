# Wokwi ESP32 Arduino setup

This project uses Arduino C++ (`sketch.ino`). It is not a MicroPython project.

1. Create a new Wokwi ESP32 project.
2. Select **ESP32** and **Arduino framework/C++**, not MicroPython.
3. Load `diagram.json` and `sketch.ino`.
4. Add libraries from `libraries.txt` if Wokwi does not install them automatically.
5. Start the simulation.
6. If the serial terminal shows `>>>`, stop and reset the project firmware: the project is in MicroPython mode. Create a new Arduino ESP32 project or change the board firmware/framework in Wokwi, then re-load `diagram.json` and `sketch.ino`.

The diagram includes:

- ESP32 DevKit V1
- DHT22 on GPIO15
- Potentiometer output on GPIO34
- Status LED on GPIO2

The sketch publishes MQTT JSON to `mediroute/ambulance/<AMBULANCE_ID>/telemetry` on `broker.hivemq.com:1883`.

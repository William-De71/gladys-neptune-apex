# Neptune Apex

## Overview

This integration brings your **Neptune Systems Apex** aquarium controller into Gladys. It reads the Apex like its own web page does: the probes (temperature, pH, salinity, ORP), the reef chemistry of a Trident (alkalinity, calcium, magnesium, nitrate, phosphate), the power measured by an EB832, the switches (float, leak), the outputs (outlets, pumps, lights, alarms) and the feed cycles.

Typical uses: get a notification when the tank gets too warm, when the Apex raises an alarm or after a power failure; start a feed cycle from a scene; turn the light on when you show the tank to someone; keep the history of your probes in Gladys.

Everything stays on your network: Gladys talks to the Apex directly. Apex Fusion, the cloud of Neptune Systems, is not used.

## Prerequisites

- Gladys Assistant 5.3.0 or later.
- An Apex (Apex, Apex EL, Apex Jr, A3, or an Apex Classic) on the same network as Gladys, with a fixed IP address in your router.
- Its password (the one of its web page, `1234` until you change it) if you want to send commands. Most Apex serve their readings without it.

## Configuration

1. **Apex address**: the IP address or the name of the Apex, as you type it in your browser, for example `192.168.1.30` (add `:port` if you changed its web port).
2. **User name** and **Password**: the login of the Apex web page (`admin` by default). Without a password, Gladys reads the Apex but cannot drive it, and guesses the temperature unit from the values.
3. **Allow commands**: off by default. An Apex keeps living things alive: until you turn this on, Gladys only reads it. Then outputs and feed cycles can be changed from devices, scenes and widgets.
4. **Reading interval**: how often Gladys reads the Apex, 30 seconds by default (15 to 300).
5. **Temperature unit**: automatic follows the Apex; force Celsius or Fahrenheit if needed.
6. Press **Test the connection**: it reads the Apex, tries the login and says whether commands are allowed.

## Usage

### Devices

Open **Discover**:

- the **Apex** itself: one feature per probe or sensor it reports, named as on the Apex, and the **Feed cycle** (choose Feed A to D to start it, "No feed" to cancel it);
- one device per **output**, named as on the Apex: **Power** (switch it on or off: the output is then forced by hand) and **Mode** (Auto: its program runs it; Forced on; Forced off).

| Apex reading                    | Gladys feature                             |
| ------------------------------- | ------------------------------------------ |
| Temp                            | Temperature, °C or °F as set on the Apex   |
| pH                              | pH                                         |
| ORP                             | Redox, mV                                  |
| Cond (salinity)                 | Value, in the unit of the Apex (ppt or µS) |
| Alk, Ca, Mg, NO3, PO4 (Trident) | Value, the unit in the name (dKH, ppm)     |
| Amps, pwr, volts (EB832)        | Current, power, voltage                    |
| Switches (float, leak, door)    | Opening sensor: closed or open             |
| Others                          | Value                                      |

An output forced on or off stays so until you set it back to **Auto**, on the Apex or in Gladys.

### Dashboard widgets

![Generated illustration of the two widgets: the aquarium with its probe tiles, feeding, alarms and feed button, and the outputs of the Apex — not a screenshot](https://raw.githubusercontent.com/William-De71/gladys-neptune-apex/main/docs/assets/widgets.en.png)

- **Aquarium**: up to six probe tiles (temperature, pH, salinity, ORP, then the Trident), the feed cycle running and its time left, the alarms raised by the Apex and the last reading; with commands allowed, a **Feed** button (the cycle of the widget setting) or **Cancel feeding** while a cycle runs.
- **Apex outputs**: up to ten outputs, on or off, auto or forced by hand; the setting shows all of them, those forced by hand or those that are on.

### Scenes

Triggers:

- **Feed cycle started or ended**: from the Apex display, its app or its programs (not for a cycle Gladys started).
- **Alarm raised or cleared**: an alert output of the Apex (SndAlm, SndWrn, EmailAlm…) turns on or off.
- **Power back after a failure**: the Apex reports a new power failure, with its start, its end and its length in minutes.
- **Connection lost or back**: the Apex stops answering for 90 seconds at least, or answers again.

Actions (commands must be allowed): **Start a feed cycle** (A to D), **Cancel the feed cycle**, **Set the mode of an output** (Auto, Forced on, Forced off).

A probe reading is a device value: use the usual "Device value" condition to compare it.

Examples:

- When the temperature of the tank goes above 27 °C → send a message to your phone.
- When the Apex raises an alarm → flash a light and say `{{triggerEvent.data.output}}` in the living room.
- When you leave for the day → start Feed B (pumps paused while the food sinks).

### Transport

Local only: the integration reads `/cgi-bin/status.json` on the Apex, in plain HTTP on your network, like the Apex web page. Commands go through its REST API (`/rest`, a session opened with the password), or through its status form on an Apex Classic. No data leaves your network.

## Troubleshooting

- **"does not answer"**: check the address in a browser on the same network; give the Apex a fixed IP address in your router.
- **"refused the user name or the password"**: use the login of the Apex web page (not your Apex Fusion account).
- **"Commands are off"**: turn on "Allow commands" in the configuration, and fill the password.
- **"asked to wait"**: the Apex limits the logins; Gladys waits for the delay it asks, then tries again.
- **Wrong temperature unit**: give the password (the unit is read from the Apex), or force it in "Temperature unit"; then update the device in Discover.
- To report a problem: the versions of Gladys and of the integration, the result of "Test the connection" and the logs of the integration (Integrations → Neptune Apex).

# SmartRoom Enclosure — 3D Printable

Parametric FreeCAD design for the ESP32 smart home automation enclosure.

## What's Inside

| Component | Accommodation |
|---|---|
| ESP32 dev board | Mounted on vero board |
| 2-channel relay module | Mounted on vero board |
| Vero board (100x80 mm) | 4 mounting pillars with M2.5 screw holes |
| DHT11 sensor | Ventilation grid on right side wall |
| HC-SR04 ultrasonic | Two 16 mm holes on front face |

## Features

- Removable lid secured with 4x M3 screws
- Internal mounting pillars for perfboard (5 mm standoff)
- 24-hole ventilation grid for DHT11 airflow
- Twin ultrasonic sensor openings (16 mm dia)
- Rear cable exit slot (20x12 mm)
- Keyhole wall-mount slots on rear
- 3 mm wall thickness, filleted corners
- Label recess on lid top
- **Angled external fan bracket** (40 mm fan, 27° downward) on top-right edge — blows cooled air into the room
- **Fan cable pass-through** on right wall (6 mm hole)
- **Status LED hole** on front face (5 mm, below ultrasonic sensors)

## Dimensions

| Measurement | Value |
|---|---|
| External | 112 x 92 x 66 mm |
| Internal cavity | 106 x 86 x 55 mm |
| Wall thickness | 3 mm |
| Lid thickness | 5 mm |

## How to Generate

1. Open **FreeCAD** (0.21+)
2. Go to **Macro → Execute Macro**
3. Select `smartroom_enclosure.py`
4. Two parts appear: body (dark grey) + lid (green)
5. STL files are auto-exported to this directory:
   - `SmartRoom_Body.stl`
   - `SmartRoom_Lid.stl`

## Print Settings (PLA)

| Setting | Value |
|---|---|
| Layer height | 0.2 mm |
| Infill | 20% |
| Supports | Not required (designed to print flat) |
| Orientation | Body: open side up. Lid: flat side down. |
| Nozzle | 0.4 mm |

## Hardware

| Item | Quantity |
|---|---|
| M3 x 12 mm screws | 4 (lid) |
| M2.5 x 8 mm screws | 4 (board mounting) |
| M3 x 16 mm screws | 4 (fan mounting to bracket) |
| 40 x 40 x 10 mm fan | 1 (5V or 12V, user choice) |
| 5 mm LED + resistor | 1 (status indicator) |
| M3 nuts | 4 (optional, for wall mount) |

## Customization

All dimensions are parameterized at the top of `smartroom_enclosure.py`. Change any value and re-run — the entire design adapts:

```python
BOARD_W = 100.0    # vero board width
BOARD_D = 80.0     # vero board depth
INTERNAL_H = 50.0  # wiring clearance above board
WALL = 3.0         # wall thickness
US_HOLE_DIA = 16.0 # ultrasonic sensor holes
```

"""
SmartRoom Enclosure — Parametric FreeCAD Script
EEE 405 IoT & Embedded Systems

Generates a 3D-printable enclosure (body + lid) for:
  - ESP32 dev board
  - 2-channel relay module
  - Vero board (perfboard) with soldered components
  - DHT11 temperature/humidity sensor
  - HC-SR04 ultrasonic sensor
  - External 40 mm fan on angled side bracket (blows into room)
  - Status LED on front face

Run inside FreeCAD: Macro → Execute Macro → select this file
Exports STL files to the same directory as this script.

All dimensions in millimeters.
"""

import FreeCAD
import Part
import Mesh
import os
import math

# =============================================================================
# PARAMETERS — edit these to adapt the enclosure
# =============================================================================

# Vero board dimensions
BOARD_W = 100.0  # mm, width (X)
BOARD_D = 80.0   # mm, depth (Y)

# Internal clearance
INTERNAL_H = 50.0  # mm, height above board for wiring clearance

# Wall and structural
WALL = 3.0         # mm, wall thickness (suitable for PLA)
FILLET_R = 2.0     # mm, corner fillet radius
LID_H = 5.0        # mm, lid thickness
LID_LIP = 1.5      # mm, lid inset lip depth
TOLERANCE = 0.3    # mm, printer tolerance for lid fit

# Mounting pillars for vero board
PILLAR_H = 5.0     # mm, pillar height (lifts board off floor)
PILLAR_OD = 7.0    # mm, pillar outer diameter
PILLAR_ID = 2.5    # mm, screw hole diameter (M2.5)
PILLAR_INSET = 5.0 # mm, distance from board edge to pillar center

# Lid screw bosses
LID_BOSS_OD = 8.0  # mm, boss outer diameter
LID_BOSS_ID = 3.0  # mm, M3 screw hole
LID_BOSS_INSET = 6.0  # mm, inset from outer wall corner

# HC-SR04 ultrasonic openings (front face, Y=0 side)
US_HOLE_DIA = 16.0       # mm, each transducer
US_HOLE_SPACING = 26.0   # mm, center-to-center
US_HOLE_Z = 30.0         # mm, center height from enclosure bottom (external)

# DHT11 ventilation holes (side face, X=max side)
VENT_HOLE_DIA = 3.0
VENT_ROWS = 4
VENT_COLS = 6
VENT_SPACING = 5.0
VENT_Z_START = 15.0  # mm, first row center height from bottom (external)
VENT_Y_START = 20.0  # mm, first column center from front

# Cable exit hole (rear face, Y=max side)
CABLE_W = 20.0  # mm, width of cable slot
CABLE_H = 12.0  # mm, height of cable slot
CABLE_Z = 8.0   # mm, bottom edge height from enclosure bottom (external)

# Wall mount holes (on rear external flanges)
MOUNT_HOLE_DIA = 3.0
MOUNT_KEYHOLE_DIA = 6.0  # mm, wide part of keyhole

# ── External fan bracket (top-right edge, angled downward) ──
FAN_W = 40.0                # mm, fan width/height (40x40 fan)
FAN_HOLE_SPACING = 32.0     # mm, mount hole square spacing
FAN_HOLE_DIA = 3.0          # mm, M3 fan mount screw holes
BRACKET_ANGLE = 27.0        # degrees, downward tilt of bracket plate
BRACKET_PLATE_SIZE = 50.0   # mm, plate is 50x50 (40mm fan + 5mm border)
BRACKET_PLATE_T = 3.0       # mm, plate thickness (same as wall)

# Fan cable pass-through
WIRE_HOLE_DIA = 6.0         # mm, cable feed hole through right wall
WIRE_HOLE_Y = 80.0          # mm, Y position on right wall (past vents and gussets)
WIRE_HOLE_Z_OFFSET = 10.0   # mm, distance below top of body

# Status LED on front face
LED_HOLE_DIA = 5.0          # mm, 5mm LED
LED_HOLE_Z = 13.0           # mm, below ultrasonic holes

# =============================================================================
# DERIVED DIMENSIONS
# =============================================================================

# Internal cavity
INT_W = BOARD_W + 6.0   # 6 mm clearance around board
INT_D = BOARD_D + 6.0
INT_H = INTERNAL_H + PILLAR_H

# External box
EXT_W = INT_W + 2 * WALL
EXT_D = INT_D + 2 * WALL
EXT_H = INT_H + WALL + LID_H  # floor + cavity + lid

BODY_H = INT_H + WALL  # body without lid

# =============================================================================
# HELPER FUNCTIONS
# =============================================================================

def make_filleted_box(w, d, h, fillet):
    """Create a box with filleted vertical edges."""
    box = Part.makeBox(w, d, h)
    edges_to_fillet = []
    for i, edge in enumerate(box.Edges):
        # Fillet only vertical edges (parallel to Z)
        if edge.tangentAt(0).cross(FreeCAD.Vector(0, 0, 1)).Length < 0.01:
            edges_to_fillet.append(i + 1)
    if edges_to_fillet and fillet > 0:
        return box.makeFillet(fillet, [box.Edges[i - 1] for i in edges_to_fillet])
    return box


def make_cylinder_z(x, y, z, dia, h):
    """Cylinder centered at (x,y) starting at z, going up h."""
    cyl = Part.makeCylinder(dia / 2.0, h)
    cyl.translate(FreeCAD.Vector(x, y, z))
    return cyl


def make_cylinder_y(x, y, z, dia, depth):
    """Cylinder centered at (x,z) on a Y-face, going into +Y by depth."""
    cyl = Part.makeCylinder(dia / 2.0, depth, FreeCAD.Vector(x, y, z), FreeCAD.Vector(0, 1, 0))
    return cyl


def make_cylinder_x(x, y, z, dia, depth):
    """Cylinder centered at (y,z) on an X-face, going into +X by depth."""
    cyl = Part.makeCylinder(dia / 2.0, depth, FreeCAD.Vector(x, y, z), FreeCAD.Vector(1, 0, 0))
    return cyl


# =============================================================================
# BUILD FAN BRACKET (angled, attached to top-right edge of body)
# =============================================================================

def build_fan_bracket():
    """Angled fan bracket: plate + two side gussets.
       Plate attaches along top-right edge of body, tilts downward +BRACKET_ANGLE°.
       Fuses with body as a single printable solid."""

    angle_rad = math.radians(BRACKET_ANGLE)
    cos_a = math.cos(angle_rad)
    sin_a = math.sin(angle_rad)
    L = BRACKET_PLATE_SIZE
    T = BRACKET_PLATE_T

    # Plate centered along body Y
    bracket_y0 = (EXT_D - L) / 2.0
    bracket_y1 = bracket_y0 + L

    # ── Flat plate (50x50x3), before rotation ──
    plate = Part.makeBox(L, L, T)

    # Cut 40x40 square airflow opening in plate center
    cx = L / 2.0
    cy = L / 2.0
    opening = Part.makeBox(FAN_W, FAN_W, T + 0.2)
    opening.translate(FreeCAD.Vector(cx - FAN_W / 2, cy - FAN_W / 2, -0.1))
    plate = plate.cut(opening)

    # Cut 4 fan mount holes (32mm square spacing, M3)
    half_s = FAN_HOLE_SPACING / 2.0
    for dx in [-half_s, half_s]:
        for dy in [-half_s, half_s]:
            hole = make_cylinder_z(cx + dx, cy + dy, -0.1, FAN_HOLE_DIA, T + 0.2)
            plate = plate.cut(hole)

    # Rotate +BRACKET_ANGLE° about +Y axis at origin → +X end tips DOWN
    plate.rotate(FreeCAD.Vector(0, 0, 0), FreeCAD.Vector(0, 1, 0), BRACKET_ANGLE)

    # Translate: inner-bottom edge lands on enclosure top-right edge
    plate.translate(FreeCAD.Vector(EXT_W, bracket_y0, BODY_H))

    # ── Side gussets (triangular, for structural rigidity in PLA) ──
    far_x = EXT_W + L * cos_a
    far_z = BODY_H - L * sin_a

    def make_gusset(y_pos, thickness):
        p1 = FreeCAD.Vector(EXT_W, y_pos, BODY_H)       # anchor (top-right edge)
        p2 = FreeCAD.Vector(far_x, y_pos, far_z)         # outer-bottom of plate
        p3 = FreeCAD.Vector(EXT_W, y_pos, far_z)         # down the right wall
        wire = Part.makePolygon([p1, p2, p3, p1])
        face = Part.Face(wire)
        return face.extrude(FreeCAD.Vector(0, thickness, 0))

    g1 = make_gusset(bracket_y0, T)                     # front-side gusset
    g2 = make_gusset(bracket_y1 - T, T)                 # rear-side gusset

    bracket = plate.fuse(g1).fuse(g2)
    return bracket


# =============================================================================
# BUILD BODY
# =============================================================================

def build_body():
    # Outer shell
    outer = make_filleted_box(EXT_W, EXT_D, BODY_H, FILLET_R)

    # Inner cavity (hollow out)
    inner = Part.makeBox(INT_W, INT_D, INT_H + 1)  # +1 so it's open top
    inner.translate(FreeCAD.Vector(WALL, WALL, WALL))
    body = outer.cut(inner)

    # ── Lid lip (recessed ledge around top edge for lid to sit in) ──
    lip_w = INT_W + TOLERANCE
    lip_d = INT_D + TOLERANCE
    lip = Part.makeBox(lip_w, lip_d, LID_LIP)
    lip.translate(FreeCAD.Vector(
        WALL - TOLERANCE / 2,
        WALL - TOLERANCE / 2,
        BODY_H - LID_LIP
    ))
    body = body.cut(lip)

    # ── Board mounting pillars (4 corners of vero board) ──
    board_x0 = WALL + (INT_W - BOARD_W) / 2.0
    board_y0 = WALL + (INT_D - BOARD_D) / 2.0
    pillar_positions = [
        (board_x0 + PILLAR_INSET, board_y0 + PILLAR_INSET),
        (board_x0 + BOARD_W - PILLAR_INSET, board_y0 + PILLAR_INSET),
        (board_x0 + PILLAR_INSET, board_y0 + BOARD_D - PILLAR_INSET),
        (board_x0 + BOARD_W - PILLAR_INSET, board_y0 + BOARD_D - PILLAR_INSET),
    ]
    for px, py in pillar_positions:
        pillar = make_cylinder_z(px, py, WALL, PILLAR_OD, PILLAR_H)
        body = body.fuse(pillar)
        hole = make_cylinder_z(px, py, WALL - 0.1, PILLAR_ID, PILLAR_H + 0.2)
        body = body.cut(hole)

    # ── Lid screw bosses (4 corners inside body, near top) ──
    boss_positions = [
        (LID_BOSS_INSET, LID_BOSS_INSET),
        (EXT_W - LID_BOSS_INSET, LID_BOSS_INSET),
        (LID_BOSS_INSET, EXT_D - LID_BOSS_INSET),
        (EXT_W - LID_BOSS_INSET, EXT_D - LID_BOSS_INSET),
    ]
    boss_h = INT_H - 2.0  # boss height from floor to near-top
    for bx, by in boss_positions:
        boss = make_cylinder_z(bx, by, WALL, LID_BOSS_OD, boss_h)
        body = body.fuse(boss)
        hole = make_cylinder_z(bx, by, WALL - 0.1, LID_BOSS_ID, boss_h + 0.2)
        body = body.cut(hole)

    # ── HC-SR04 ultrasonic holes (front face, Y = 0) ──
    cx = EXT_W / 2.0
    for offset in [-US_HOLE_SPACING / 2.0, US_HOLE_SPACING / 2.0]:
        hole = make_cylinder_y(cx + offset, -0.1, US_HOLE_Z, US_HOLE_DIA, WALL + 0.2)
        body = body.cut(hole)

    # ── DHT11 ventilation grid (right side, X = EXT_W) ──
    for row in range(VENT_ROWS):
        for col in range(VENT_COLS):
            vy = VENT_Y_START + col * VENT_SPACING
            vz = VENT_Z_START + row * VENT_SPACING
            hole = make_cylinder_x(EXT_W - WALL - 0.1, vy, vz, VENT_HOLE_DIA, WALL + 0.2)
            body = body.cut(hole)

    # ── Cable exit slot (rear face, Y = EXT_D) ──
    cable_slot = Part.makeBox(CABLE_W, WALL + 0.2, CABLE_H)
    cable_slot.translate(FreeCAD.Vector(
        (EXT_W - CABLE_W) / 2.0,
        EXT_D - WALL - 0.1,
        CABLE_Z
    ))
    body = body.cut(cable_slot)

    # ── Wall mount keyholes (rear face, 2 slots) ──
    mount_y = EXT_D - WALL - 0.1
    mount_z = BODY_H - 10.0
    for mx in [EXT_W * 0.25, EXT_W * 0.75]:
        # Wide circle (top of keyhole)
        kh_wide = make_cylinder_y(mx, mount_y, mount_z, MOUNT_KEYHOLE_DIA, WALL + 0.2)
        body = body.cut(kh_wide)
        # Narrow slot (bottom of keyhole)
        kh_narrow = Part.makeBox(MOUNT_HOLE_DIA, WALL + 0.2, MOUNT_KEYHOLE_DIA)
        kh_narrow.translate(FreeCAD.Vector(
            mx - MOUNT_HOLE_DIA / 2.0,
            mount_y,
            mount_z - MOUNT_KEYHOLE_DIA
        ))
        body = body.cut(kh_narrow)

    # ── LED indicator hole (front face, below ultrasonic) ──
    led_hole = make_cylinder_y(EXT_W / 2.0, -0.1, LED_HOLE_Z, LED_HOLE_DIA, WALL + 0.2)
    body = body.cut(led_hole)

    # ── Fuse fan bracket onto body (single printable piece) ──
    bracket = build_fan_bracket()
    body = body.fuse(bracket)

    # ── Fan cable pass-through (right wall, near bracket, clear of vents+gussets) ──
    wire_hole = make_cylinder_x(
        EXT_W - WALL - 0.1, WIRE_HOLE_Y, BODY_H - WIRE_HOLE_Z_OFFSET,
        WIRE_HOLE_DIA, WALL + 0.2
    )
    body = body.cut(wire_hole)

    return body


# =============================================================================
# BUILD LID
# =============================================================================

def build_lid():
    # Main lid plate
    lid = make_filleted_box(EXT_W, EXT_D, LID_H, FILLET_R)

    # Inset lip (protrusion that sits inside the body)
    lip_w = INT_W - TOLERANCE
    lip_d = INT_D - TOLERANCE
    lip = Part.makeBox(lip_w, lip_d, LID_LIP)
    lip.translate(FreeCAD.Vector(
        WALL + TOLERANCE / 2,
        WALL + TOLERANCE / 2,
        -LID_LIP
    ))
    lid = lid.fuse(lip)

    # Screw through-holes (countersunk style — wider on top)
    boss_positions = [
        (LID_BOSS_INSET, LID_BOSS_INSET),
        (EXT_W - LID_BOSS_INSET, LID_BOSS_INSET),
        (LID_BOSS_INSET, EXT_D - LID_BOSS_INSET),
        (EXT_W - LID_BOSS_INSET, EXT_D - LID_BOSS_INSET),
    ]
    for bx, by in boss_positions:
        # Through hole
        hole = make_cylinder_z(bx, by, -LID_LIP - 0.1, LID_BOSS_ID, LID_H + LID_LIP + 0.2)
        lid = lid.cut(hole)
        # Countersink on top
        csink = make_cylinder_z(bx, by, LID_H - 1.5, LID_BOSS_ID * 2, 1.6)
        lid = lid.cut(csink)

    # Label recess on top (shallow rectangle for a label sticker)
    label_w = 50.0
    label_d = 15.0
    label_depth = 0.6
    label = Part.makeBox(label_w, label_d, label_depth)
    label.translate(FreeCAD.Vector(
        (EXT_W - label_w) / 2.0,
        (EXT_D - label_d) / 2.0,
        LID_H - label_depth
    ))
    lid = lid.cut(label)

    return lid


# =============================================================================
# MAIN — Build, display, and export
# =============================================================================

def main():
    doc = FreeCAD.newDocument("SmartRoom_Enclosure")

    # Build body
    body_shape = build_body()
    body_obj = doc.addObject("Part::Feature", "SmartRoom_Body")
    body_obj.Shape = body_shape
    body_obj.ViewObject.ShapeColor = (0.2, 0.2, 0.2)

    # Build lid (positioned above body for visualization)
    lid_shape = build_lid()
    lid_shape.translate(FreeCAD.Vector(0, 0, BODY_H + 10))  # 10mm gap for visibility
    lid_obj = doc.addObject("Part::Feature", "SmartRoom_Lid")
    lid_obj.Shape = lid_shape
    lid_obj.ViewObject.ShapeColor = (0.15, 0.6, 0.35)

    doc.recompute()

    # Export STL files
    script_dir = os.path.dirname(os.path.abspath(__file__)) if "__file__" in dir() else os.path.expanduser("~/smartroom/enclosure")
    os.makedirs(script_dir, exist_ok=True)

    # Export body
    body_mesh = doc.addObject("Mesh::Feature", "SmartRoom_Body_Mesh")
    body_mesh.Mesh = Mesh.Mesh(body_shape.tessellate(0.1))
    body_stl = os.path.join(script_dir, "SmartRoom_Body.stl")
    body_mesh.Mesh.write(body_stl)
    print(f"Exported: {body_stl}")

    # Export lid (reset position to origin for printing)
    lid_print = build_lid()  # fresh, at origin
    lid_mesh = doc.addObject("Mesh::Feature", "SmartRoom_Lid_Mesh")
    lid_mesh.Mesh = Mesh.Mesh(lid_print.tessellate(0.1))
    lid_stl = os.path.join(script_dir, "SmartRoom_Lid.stl")
    lid_mesh.Mesh.write(lid_stl)
    print(f"Exported: {lid_stl}")

    print(f"\nEnclosure dimensions: {EXT_W:.0f} x {EXT_D:.0f} x {EXT_H:.0f} mm")
    print(f"Internal cavity:     {INT_W:.0f} x {INT_D:.0f} x {INT_H:.0f} mm")
    print(f"Wall thickness:      {WALL:.0f} mm")
    print("Done. Two STL files ready for slicing.")

    FreeCAD.Gui.activeDocument().activeView().viewIsometric()
    FreeCAD.Gui.SendMsgToActiveView("ViewFit")


if __name__ == "__main__":
    main()

// The museum's measures, shared by the model (tools/museum.blend.py) and the game (src/museum.js). Metres, in the building's own frame: y up from the ground at the foot of its steps, the door faces +z, x to the right looking in.
// (Kept as strict JSON inside the braces: tools/museum.blend.py reads it from here.)
export const LAY = {
  "floor": 0.9,
  "hall": {
    "x0": -12.4,
    "x1": 12.4,
    "z0": -9.4,
    "z1": 5.4,
    "ceiling": 9.0
  },
  "walls": {
    "x0": -13,
    "x1": 13,
    "z0": -10,
    "z1": 6,
    "top": 9.4,
    "parapet": 10.4
  },
  "podium": {
    "x0": -13.6,
    "x1": 13.6,
    "z0": -10.6,
    "z1": 10.2
  },
  "steps": {
    "x0": -8.2,
    "x1": 8.2,
    "z0": 10.2,
    "z1": 13.2,
    "n": 5
  },
  "door": {
    "x0": -1.6,
    "x1": 1.6,
    "top": 5.4
  },
  "columns": {
    "z": 8.6,
    "x": [
      -7.5,
      -4.5,
      -1.5,
      1.5,
      4.5,
      7.5
    ],
    "r": 0.46
  },
  "skylight": {
    "x0": -5,
    "x1": 5,
    "z0": -7,
    "z1": 1,
    "top": 11.8
  },
  "fish": {
    "x": -12.25,
    "y": 2.85,
    "z": [
      3.6,
      2.3,
      1.0,
      -0.3,
      -1.6,
      -2.9,
      -4.2,
      -5.5,
      -6.8,
      -8.1
    ]
  },
  "relics": {
    "x": [
      7.9,
      10.7
    ],
    "z": [
      3.0,
      0.8,
      -1.4,
      -3.6,
      -5.8,
      -8.0
    ],
    "top": 1.95,
    "glass": 0.66,
    "w": 0.72
  },
  "letters": {
    "z": -9.25,
    "y": 2.75,
    "x": [
      -8.75,
      -6.25,
      -3.75,
      -1.25,
      1.25,
      3.75,
      6.25,
      8.75
    ],
    "w": 1.0,
    "h": 1.3
  },
  "sea": {
    "hung": [
      {
        "kind": "shark",
        "x": 0.0,
        "y": 6.4,
        "z": -3.2,
        "yaw": 0.5,
        "len": 3.0
      },
      {
        "kind": "ray",
        "x": -2.6,
        "y": 5.0,
        "z": -5.4,
        "yaw": -0.9,
        "len": 2.0
      },
      {
        "kind": "moray",
        "x": 2.8,
        "y": 4.4,
        "z": -0.6,
        "yaw": 2.2,
        "len": 1.4
      }
    ],
    "plinths": [
      {
        "kind": "octopus",
        "x": -5.8,
        "z": 0.6,
        "len": 0.9
      },
      {
        "kind": "squid",
        "x": 5.0,
        "z": -0.4,
        "len": 0.6
      },
      {
        "kind": "lobster",
        "x": -5.8,
        "z": -6.6,
        "len": 0.65
      },
      {
        "kind": "hermitcrab",
        "x": 5.0,
        "z": -6.6,
        "len": 0.55
      }
    ],
    "plinth": {
      "w": 1.1,
      "h": 0.75
    }
  },
  "desk": {
    "x": 4.4,
    "z": 3.4,
    "w": 2.6,
    "d": 0.75,
    "h": 1.05
  },
  "benches": [
    {
      "x": -0.2,
      "z": 2.6,
      "w": 2.4
    },
    {
      "x": 0.0,
      "z": -8.0,
      "w": 2.4
    }
  ]
};

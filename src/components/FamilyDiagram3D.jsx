import React, { useEffect, useMemo, useState } from "react";
import Scene3D from "./Scene3D";
import { CB_PALETTE, FAMILY_COLORS } from "../lib/palette";

const IDLE = "#d5d3de";
const PLAIN = "#8d8a99";
const ATTENTION = CB_PALETTE[4];
const STEP_MS = 800;

/** A centred slab. `steps` lists the moments at which the token is inside it. */
const slab = (y, h, w, color, steps) => ({ lo: [-w / 2, y, -w / 2], hi: [w / 2, y + h, w / 2], color, steps });

function dense(color) {
  const layers = Array.from({ length: 6 }, (_, i) => slab(0.4 + i * 0.42, 0.28, 2, color, [i + 1]));
  const input = slab(0, 0.14, 1, PLAIN, [0]);
  const output = slab(3, 0.14, 1, PLAIN, [7]);
  return {
    boxes: [input, ...layers, output],
    labels: [
      { text: "Token in", side: input },
      { text: "Every layer runs", side: layers[3] },
      { text: "Next token", side: output }
    ],
    steps: [
      "A token enters the stack.",
      ...layers.map((_, i) => `Layer ${i + 1} of 6. All of its weights are used.`),
      "The next token comes out. Every weight in the model was used."
    ]
  };
}

function moe(color, run) {
  const picked = [run % 8, (run * 3 + 5) % 8];
  if (picked[0] === picked[1]) picked[1] = (picked[1] + 1) % 8;
  const experts = Array.from({ length: 8 }, (_, i) => {
    const x = -1.5 + (i % 4) * 0.8;
    const z = i < 4 ? -0.7 : 0.1;
    return { lo: [x, 1.5, z], hi: [x + 0.6, 2.1, z + 0.6], color, steps: picked.includes(i) ? [3] : [], title: `Expert ${i + 1}` };
  });
  const input = slab(0, 0.14, 1, PLAIN, [0]);
  const attention = slab(0.4, 0.28, 2, ATTENTION, [1]);
  const router = slab(0.95, 0.2, 1.2, CB_PALETTE[0], [2]);
  const merge = slab(2.45, 0.2, 1.2, CB_PALETTE[0], [4]);
  const output = slab(3, 0.14, 1, PLAIN, [5]);
  return {
    boxes: [input, attention, router, ...experts, merge, output],
    labels: [
      { text: "Token in", side: input },
      { text: "Attention", side: attention },
      { text: "Router", side: router },
      { text: "8 experts, 2 run", side: { lo: experts[0].lo, hi: experts[7].hi } },
      { text: "Add results", side: merge },
      { text: "Next layer", side: output }
    ],
    steps: [
      "A token enters the layer.",
      "Attention looks at the other tokens.",
      `The router picks experts ${Math.min(...picked) + 1} and ${Math.max(...picked) + 1} for this token.`,
      "Only those two experts run. The other six stay in memory, idle.",
      "Their results are added together.",
      "On to the next layer, where the router picks again."
    ]
  };
}

function hybrid(color) {
  const boxes = [slab(0, 0.14, 1, PLAIN, [0])];
  const groups = [];
  let y = 0.35;
  for (let g = 0; g < 2; g++) {
    const from = y;
    for (let i = 0; i < 6; i++, y += 0.16) boxes.push(slab(y, 0.1, 2, color, [1 + g * 2]));
    groups.push({ lo: [-1, from, -1], hi: [1, y, 1] });
    boxes.push(slab(y + 0.04, 0.24, 2, ATTENTION, [2 + g * 2]));
    groups.push(boxes[boxes.length - 1]);
    y += 0.44;
  }
  const output = slab(y, 0.14, 1, PLAIN, [5]);
  return {
    boxes: [...boxes, output],
    labels: [
      { text: "Token in", side: boxes[0] },
      { text: "6 SSM layers", side: groups[0] },
      { text: "Attention", side: groups[1] },
      { text: "6 SSM layers", side: groups[2] },
      { text: "Attention", side: groups[3] },
      { text: "Next token", side: output }
    ],
    steps: [
      "A token enters the stack.",
      "Six state-space layers update a running summary. Cheap, however long the text is.",
      "One attention layer looks back at exact earlier tokens.",
      "Six more state-space layers.",
      "Attention again, for exact recall.",
      "The next token comes out. Most of the work was the cheap kind."
    ]
  };
}

function looped(color) {
  const passes = 4;
  const input = slab(0, 0.14, 1, PLAIN, [0]);
  const block = slab(0.9, 0.8, 2, color, [1, 2, 3, 4]);
  const output = slab(2.5, 0.14, 1, PLAIN, [passes + 1]);
  return {
    boxes: [input, block, output],
    arrows: [{ color: "#1b1930", points: [[-1, 1.55, 0], [-1.7, 1.55, 0], [-1.7, 1.05, 0], [-1, 1.05, 0]] }],
    labels: [
      { text: "Token in", side: input },
      { text: "One block, reused", side: block },
      { text: "Next token", side: output }
    ],
    steps: [
      "A token enters.",
      ...Array.from({ length: passes }, (_, i) => `Pass ${i + 1} of ${passes} through the same block, with the same weights.`),
      "The next token comes out. Four passes, one block of weights."
    ]
  };
}

function multimodal(color) {
  const inputs = [["Image", CB_PALETTE[1]], ["Audio", CB_PALETTE[2]], ["Text", PLAIN]].map(([text, c], i) => {
    const x = -1.5 + i * 1.1;
    return { text, box: { lo: [x, 0, -0.4], hi: [x + 0.8, 0.5, 0.4], color: c, steps: [0] } };
  });
  const join = slab(0.9, 0.14, 2.4, PLAIN, [1]);
  const layers = Array.from({ length: 4 }, (_, i) => slab(1.3 + i * 0.42, 0.28, 2, color, [i + 2]));
  const output = slab(3.05, 0.14, 1, PLAIN, [6]);
  return {
    boxes: [...inputs.map((i) => i.box), join, ...layers, output],
    labels: [
      ...inputs.map(({ text, box }) => ({ text, at: [box.lo[0] + 0.4, 0, -0.4], dy: 20 })),
      { text: "Same token space", side: join },
      { text: "One shared stack", side: layers[2] },
      { text: "Next token", side: output }
    ],
    steps: [
      "Each kind of input has its own encoder.",
      "The encoders turn everything into the same kind of token.",
      ...layers.map((_, i) => `Layer ${i + 1} of 4. Image, audio and text tokens go through together.`),
      "The next token comes out."
    ]
  };
}

const SCENES = { dense, moe, hybrid_attention_ssm: hybrid, looped, multimodal };
const PAD = { top: 16, right: 140, bottom: 30, left: 16 };
const START = { yaw: -0.6, pitch: 0.42 };

function paint(box, step, last) {
  const inside = step === last ? box.steps.length > 0 : box.steps.includes(step);
  if (inside) return box.color;
  return box.steps.some((s) => s < step) ? `color-mix(in srgb, ${box.color} 45%, white)` : IDLE;
}

/** Teaching diagram of one architecture family, with a token that walks through it. */
export default function FamilyDiagram3D({ familyId }) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [run, setRun] = useState(0);
  const scene = useMemo(() => SCENES[familyId](FAMILY_COLORS[familyId], run), [familyId, run]);
  const last = scene.steps.length - 1;
  const [step, setStep] = useState(last);

  useEffect(() => {
    if (still || step >= last) return undefined;
    const timer = setTimeout(() => setStep(step + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [still, step, last]);

  const boxes = useMemo(
    () => scene.boxes.map((b) => ({ ...b, color: paint(b, step, last) })),
    [scene, step, last]
  );

  const send = () => {
    if (still && step < last) {
      setStep(step + 1);
      return;
    }
    setRun(run + 1);
    setStep(0);
  };

  return (
    <div className="family-3d clay">
      <Scene3D
        boxes={boxes}
        labels={scene.labels}
        arrows={scene.arrows}
        height={420}
        pad={PAD}
        start={START}
        label={`3D diagram. ${scene.labels.map((l) => l.text).join(", ")}.`}
      />
      <div className="family-3d__bar">
        <button type="button" className="btn btn--accent" onClick={send}>
          {still && step < last ? "Next step" : "Send a token"}
        </button>
        <p className="family-3d__caption" aria-live="polite">{scene.steps[step]}</p>
      </div>
      <p className="scene-hint">Simplified. Real models stack many more layers. Drag to rotate.</p>
    </div>
  );
}

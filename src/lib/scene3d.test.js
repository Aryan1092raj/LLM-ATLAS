import { drawOrder, makeView, visibleFaces } from "./scene3d";

const YAWS = [-3, -1.2, -0.4, 0.4, 1.2, 3];

test("a small cube on a wide slab is drawn after the slab from every side", () => {
  const cube = { lo: [2, 1, 2], hi: [3, 2, 3] };
  const slab = { lo: [-3, 0, -3], hi: [3, 1, 3] };
  for (const yaw of YAWS) {
    expect(drawOrder([cube, slab], makeView({ yaw, pitch: 0.4 }).depth)).toEqual([slab, cube]);
  }
});

test("the nearer of two cubes is drawn last, and turning around swaps them", () => {
  const front = { lo: [0, 0, 0], hi: [1, 1, 1] };
  const back = { lo: [0, 0, 2], hi: [1, 1, 3] };
  expect(drawOrder([front, back], makeView({ yaw: 0.2, pitch: 0.4 }).depth)).toEqual([back, front]);
  expect(drawOrder([front, back], makeView({ yaw: 0.2 + Math.PI, pitch: 0.4 }).depth)).toEqual([front, back]);
});

test("seen from above, the top face is visible", () => {
  const top = visibleFaces({ lo: [0, 0, 0], hi: [1, 2, 1] }, makeView({ yaw: 0.5, pitch: 0.4 }).depth)[1];
  expect(top.points.every((p) => p[1] === 2)).toBe(true);
});

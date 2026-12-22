import test from 'node:test';
import assert from 'node:assert/strict';
import { SLOTS, guessSlot } from './slots.mjs';
import { decodePackedQuat, decodePackedVec3 } from './osgAnim.mjs';

test('слот определяется по именам архивов', () => {
  const cases = {
    'Sci_Fi_Costume-46b02899-textures.zip': 'hero', 'Peekaboo_Monster-48693c2d-textures.zip': 'monster', 'Robot_V8_0-c8170fea-textures.zip': 'robot',
    'Space_Station_Modular_Assets_Student_Work-538f1b24-textures.zip': 'station', 'NightClub_-_Futuristic_Pub_Ambience_Asset-3298ed9a-textures.zip': 'nightclub',
    'Sci-_Fi_Sphere_Collection_Metal_Part_One-62c0302c-textures.zip': 'spheres', 'Sci-_Fi_Props_Collection_One_Part_Four-e47bde19-textures.zip': 'props',
    'Sci-fi_Hallway_Tube-6987b3d3-textures (1).zip': 'tube', 'hero_actionforge.glb': 'hero_anims', 'readme.zip': null,
  };
  for (const [n, s] of Object.entries(cases)) assert.equal(guessSlot(n), s, n);
  assert.equal(new Set(SLOTS.map((s) => s.id)).size, SLOTS.length);
});

test('упакованный кватернион: накопление поворота вокруг X', () => {
  const n = 4, step = 65535 / 36; // по 10°
  const q = decodePackedQuat([...Array(n).fill(4019), ...Array(n).fill(0), ...Array(n).fill(step)], { ox: 0, oy: 0, oz: 0, ow: 1, nphi: 8040, epsilon: 0.1 });
  assert.equal(q.length, n + 1);
  assert.ok(Math.abs((2 * Math.asin(q[n][0]) * 180) / Math.PI - 40) < 0.05);
});

test('упакованный вектор: дельты от начала', () => {
  const v = decodePackedVec3([1, 2, 0, 0, 0, 0], { ox: 5, oy: 0, oz: 0, bx: 1, by: 0, bz: 0, hx: 0.5, hy: 0, hz: 0 });
  assert.deepEqual(v.map((p) => p[0]), [5, 6.5, 8.5]);
});

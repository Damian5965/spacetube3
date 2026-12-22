// Визуальный изгиб трубы: логика игры живёт в прямой трубе, а шейдер плавно
// уводит дальние точки в сторону. Работает для всех материалов Three.js сразу.
import * as THREE from 'three';

export const bend = { value: new THREE.Vector2() }; // в координатах камеры
export const worldBend = new THREE.Vector2();       // в мировых координатах, задаёт отсек

THREE.ShaderChunk.common += '\nuniform vec2 uBend;\n';
THREE.ShaderChunk.project_vertex = THREE.ShaderChunk.project_vertex.replace(
  'gl_Position =', 'mvPosition.xy += uBend * mvPosition.z * mvPosition.z;\ngl_Position =');
THREE.Material.prototype.onBeforeCompile = function (shader) { shader.uniforms.uBend = bend; };

const q = new THREE.Quaternion(), v = new THREE.Vector3();
export function updateBend(camera) {
  v.set(worldBend.x, worldBend.y, 0).applyQuaternion(q.copy(camera.quaternion).invert());
  bend.value.set(v.x, v.y);
}

/** Мировая точка → NDC с учётом изгиба. z > 1 означает «за камерой». */
export function projectBent(p, camera, out) {
  out.copy(p).applyMatrix4(camera.matrixWorldInverse);
  if (out.z > -0.1) return out.set(0, 0, 2);
  const k = out.z * out.z;
  out.x += bend.value.x * k; out.y += bend.value.y * k;
  return out.applyMatrix4(camera.projectionMatrix);
}

/** Точка на стене трубы под курсором: идём вдоль луча, снимая изгиб. */
export function unprojectToWall(ndc, camera, radius, out, max = 90) {
  const t = Math.tan((camera.fov * Math.PI) / 360), kx = ndc.x * t * camera.aspect, ky = ndc.y * t;
  for (let d = 2; d < max; d += 1) {
    out.set(kx * d - bend.value.x * d * d, ky * d - bend.value.y * d * d, -d).applyMatrix4(camera.matrixWorld);
    if (d > 6 && Math.hypot(out.x, out.y) > radius) return out;
  }
  return out;
}

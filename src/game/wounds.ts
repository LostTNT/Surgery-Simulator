import * as THREE from "three";
import { DecalGeometry } from "three/addons/geometries/DecalGeometry.js";
import { POCKET_CLEAR_THRESHOLD, type GameState } from "./simulation.ts";

type Surface = (x: number, y: number) => number;
export interface WoundObjects {
  update: (state: GameState, tip: THREE.Vector3) => void;
}
const SPURT = 90;
/**
 * Lasting consequences on the field: bruises where tissue was hurt, blood that
 * spurts with the heartbeat, and a pool that grows with the blood lost.
 */
export function buildWounds(
  scene: THREE.Scene,
  surface: Surface,
  cortex: THREE.Mesh,
): WoundObjects {
  const group = new THREE.Group();
  scene.add(group);
  const mask = document.createElement("canvas");
  mask.width = mask.height = 64;
  const ctx = mask.getContext("2d")!,
    gradient = ctx.createRadialGradient(32, 32, 4, 32, 32, 31);
  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.55, "#bbbbbb");
  gradient.addColorStop(1, "#000000");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const alpha = new THREE.CanvasTexture(mask);
  const bruiseMat = new THREE.MeshBasicMaterial({
    color: 0x3e0714,
    alphaMap: alpha,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    side: THREE.DoubleSide,
  });
  const bruises: THREE.Mesh[] = [];
  const seen = new Set<string>();
  // A small height map keeps the wet edge on the folds without raycasting
  // every vertex every frame. Refresh it when the source moves.
  const resolution = 20;
  const heights = new Float32Array((resolution + 1) ** 2);
  function cortexHeight(x: number, y: number) {
    const u = (x / 0.8 + 1) * resolution / 2;
    const v = (y / 0.8 + 1) * resolution / 2;
    const i = Math.floor(v) * (resolution + 1) + Math.floor(u);
    const j = i + resolution + 1;
    const mix = THREE.MathUtils.lerp;
    return mix(mix(heights[i], heights[i+1], u%1), mix(heights[j], heights[j+1], u%1), v%1);
  }
  const wet = new THREE.MeshPhysicalMaterial({
    color: 0x710410, roughness: 0.24, clearcoat: 0.65,
    clearcoatRoughness: 0.13, envMapIntensity: 0.34,
  });
  const poolGeo = new THREE.RingGeometry(0, 1, 64, 10);
  const flat = poolGeo.attributes.position.clone();
  const pool = new THREE.Mesh(poolGeo, wet.clone());
  pool.material.transparent = true;
  pool.material.depthWrite = false;
  pool.frustumCulled = false;
  pool.renderOrder = 5;
  group.add(pool);
  const spurt = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), wet, SPURT);
  spurt.frustumCulled = false;
  spurt.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(spurt);
  const stamp = new THREE.Object3D();
  const velocity = new THREE.Vector3(), up = new THREE.Vector3(0, 0, 1);
  const drops = Array.from({length: SPURT}, (_, i) => ({
    age: -1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    radius: 0.008 + 0.012 * Math.sin(i * 332.4) ** 2, landed: false,
  }));
  let previous = 0, pulse = 0, volume = 0, cursor = 0, carry = 0;
  let built = "";
  let lastBleed: [number, number] | null = null;
  function clear() {
    for (const b of bruises) {
      b.geometry.dispose();
      b.removeFromParent();
    }
    bruises.length = 0;
    seen.clear();
    lastBleed = null;
    previous = pulse = volume = carry = cursor = 0;
    for (const drop of drops) drop.age = -1;
  }
  return {
    update(state, tip) {
      group.visible = !state.drain;
      if (state.drain) return;
      const key = `${state.entry}:${state.caseId}`;
      if (key !== built) {
        built = key;
        clear();
      }
      for (const e of state.events) {
        if (e.type !== "injury" || !e.position) continue;
        const id = `${e.time}|${e.detail}`;
        if (seen.has(id)) continue;
        seen.add(id);
        if (bruises.length >= 14) continue;
        const [x, y] = e.position;
        const bruise = new THREE.Mesh(
          new DecalGeometry(
            cortex,
            new THREE.Vector3(x, y, surface(x, y)),
            new THREE.Euler(0, 0, 0),
            new THREE.Vector3(0.3, 0.26, 1.6),
          ),
          bruiseMat,
        );
        bruise.renderOrder = 4;
        group.add(bruise);
        bruises.push(bruise);
      }
      const bp = state.bleedPosition;
      const dt = Math.min(0.1, Math.max(0, state.elapsed - previous));
      previous = state.elapsed;
      if (bp && (!lastBleed || Math.hypot(bp[0]-lastBleed[0], bp[1]-lastBleed[1]) > 0.04)) {
        lastBleed = [bp[0], bp[1]];
        for (let j = 0; j <= resolution; j++) {
          for (let i = 0; i <= resolution; i++) {
            heights[j*(resolution+1)+i] = surface(bp[0]+(i/resolution-0.5)*1.6, bp[1]+(j/resolution-0.5)*1.6);
          }
        }
        volume = 0;
        for (const drop of drops) drop.age = -1;
      }
      spurt.visible = pool.visible = !!lastBleed;
      if (!lastBleed) return;
      const [cx, cy] = lastBleed;
      // The raised anatomy is above the cortical raycast. Approximate the
      // same ellipsoids as the renderer, shrinking them during resection.
      const raised = state.tumor ? state.pockets.filter(p => p.remaining > POCKET_CLEAR_THRESHOLD).map(p => {
        const r = p.radius * (0.28 + 0.72 * p.remaining ** 0.6);
        return { x: p.x-cx, y: p.y-cy, z: surface(p.x,p.y)+0.22*r,
          rx: r*0.82, ry: r*0.7, rz: r*0.4 };
      }) : [];
      if (state.aneurysm) {
        const [x,y] = state.aneurysm.dome;
        raised.push({x:x-cx, y:y-cy, z:surface(x,y)+0.13, rx:0.18, ry:0.18,
          rz:state.aneurysm.phase === "clipped" ? 0.12 : 0.18});
      }
      function sample(x: number, y: number) {
        let height = cortexHeight(x,y);
        for (const part of raised) {
          const h = 1 - ((part.x-x)/part.rx)**2 - ((part.y-y)/part.ry)**2;
          if (h > 0) height = Math.max(height, part.z+part.rz*Math.sqrt(h));
        }
        return height;
      }
      const flow = bp ? state.bleeding : 0;
      const distance = Math.hypot(tip.x-cx, tip.y-cy);
      const suction = state.action && state.tool === "suction" ? Math.max(0, 1-distance/0.6) : 0;
      volume = THREE.MathUtils.clamp(volume + dt*(flow*0.16 - suction*0.94), 0, 1);
      pulse = (pulse + dt * state.vitals.hr / 60) % 1;
      const beat = Math.exp(-85 * (pulse - 0.22) ** 2);
      const radius = 0.065 + 0.44*Math.sqrt(volume) + beat*flow*0.022;
      pool.position.set(cx, cy, 0);
      pool.material.opacity = Math.min(0.91, volume*24 + flow);
      pool.visible = pool.material.opacity > 0;
      if (pool.visible && dt) {
        const pos = poolGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const a = Math.atan2(flat.getY(i), flat.getX(i));
          const t = Math.hypot(flat.getX(i), flat.getY(i));
          const rim = 1 + t*(0.12*Math.sin(5*a)+0.08*Math.sin(9*a+1)+0.04*Math.sin(17*a));
          const x = radius*flat.getX(i)*rim + (tip.x-cx)*suction*t*0.42;
          const y = radius*flat.getY(i)*rim*0.86 + (tip.y-cy)*suction*t*0.42;
          pos.setXYZ(i, x, y, sample(x,y)+0.009+0.023*(1-t*t)+0.003*Math.sin(t*22-state.elapsed*9));
        }
        pos.needsUpdate = true;
        poolGeo.computeVertexNormals();
      }
      // Emit on the systolic peak. Once airborne, each drop keeps its launch
      // velocity and falls independently, even after the source is sealed.
      carry += dt * flow * (42 + 175*beat);
      while (carry >= 1) {
        carry--;
        const d = drops[cursor++ % SPURT];
        const spread = Math.sin(cursor*37.13);
        const power = Math.sqrt(flow)*(0.55+beat);
        d.age = d.x = d.y = 0;
        d.landed = false;
        d.z = sample(0,0)+0.04;
        d.vx = power*(0.4+0.52*spread);
        d.vy = power*(-0.22+0.47*Math.cos(cursor*7.7));
        d.vz = power*(1.7+0.34*Math.sin(cursor*9));
      }
      let count = 0;
      for (const d of drops) {
        if (d.age < 0) continue;
        d.age += dt;
        if (!d.landed) {
          d.x += d.vx*dt; d.y += d.vy*dt;
          d.z += d.vz*dt - 4.9*dt*dt;
          d.vz -= 9.8*dt;
          if (Math.max(Math.abs(d.x), Math.abs(d.y)) >= 0.79) { d.age = -1; continue; }
          const ground = sample(d.x, d.y);
          if (d.z <= ground) {
            d.landed = true;
            d.z = ground + 0.007;
            d.age = 0;
          }
        }
        if (d.landed && (d.age > 5 || suction > 0.35)) { d.age = -1; continue; }
        if (d.landed) d.z = sample(d.x,d.y)+0.007;
        stamp.position.set(cx+d.x,cy+d.y,d.z);
        const r = d.radius;
        if (d.landed) {
          stamp.quaternion.identity();
          stamp.scale.set(2.1,1.6,0.5).multiplyScalar(r*Math.min(1,5-d.age));
        } else {
          velocity.set(d.vx,d.vy,d.vz);
          stamp.scale.set(r,r,r*(1+velocity.length()*0.8));
          stamp.quaternion.setFromUnitVectors(up, velocity.normalize());
        }
        stamp.updateMatrix();
        spurt.setMatrixAt(count++,stamp.matrix);
      }
      spurt.count = count;
      spurt.instanceMatrix.needsUpdate = true;
    },
  };
}

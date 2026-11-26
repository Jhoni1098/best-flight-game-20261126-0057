// Chase-view renderer: sky, sun and drifting clouds, a mountain ridge on the
// horizon, a ray-cast ground (fields, river, road, town, the Pinefield strip),
// glowing target rings, the Kestrel in frame, and a lit instrument panel.
import { VIEW, RUNWAY, RINGS, RING_RADIUS, PLANE } from './config.js';
import { groundPacked, ridgeHeight } from './terrain.js';
import { altitudeAgl, targetRing } from './flight.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_LANDED = 'landed';

const W = VIEW.width, H = VIEW.height;
const CX = W / 2, CY = H / 2;
const FOCAL = (H / 2) / Math.tan(VIEW.fov / 2);
const HAZE = [178, 205, 224];

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }

const CLOUDS = [];
for (let i = 0; i < 16; i += 1) {
  const a = (i * 2.39996) % (Math.PI * 2); // golden-angle spread
  CLOUDS.push({
    bx: Math.sin(a), bz: Math.cos(a), dist: 900 + (i * 137) % 900,
    y: 480 + (i * 53) % 260, size: 60 + (i * 29) % 90, speed: 0.5 + (i % 3) * 0.3,
  });
}

export function createRenderer(canvas) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const groundImg = ctx.createImageData(W, H);
  const groundBuf = new Uint32Array(groundImg.data.buffer);

  function camera(state) {
    const h = state.heading, p = state.pitch * 0.7;
    const fx = Math.sin(h), fz = Math.cos(h);
    const camX = state.x - fx * 26;
    const camZ = state.z - fz * 26;
    const camY = state.y + 7;
    const cp = Math.cos(p), sp = Math.sin(p);
    const fwd = [fx * cp, sp, fz * cp];
    const right = [fz, 0, -fx];
    const up = [-fx * sp, cp, -fz * sp];
    return { x: camX, y: camY, z: camZ, h, p, fwd, right, up };
  }

  function project(cam, px, py, pz) {
    const rx = px - cam.x, ry = py - cam.y, rz = pz - cam.z;
    const f = rx * cam.fwd[0] + ry * cam.fwd[1] + rz * cam.fwd[2];
    if (f < 4) return null;
    const r = rx * cam.right[0] + ry * cam.right[1] + rz * cam.right[2];
    const u = rx * cam.up[0] + ry * cam.up[1] + rz * cam.up[2];
    return { x: CX + (r / f) * FOCAL, y: CY - (u / f) * FOCAL, d: f };
  }

  function drawSky(cam, time) {
    const horizonY = CY + Math.tan(cam.p) * FOCAL;
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#2f6db3');
    grad.addColorStop(0.45, '#7fb2dd');
    grad.addColorStop(0.62, '#cfe4ef');
    grad.addColorStop(1, '#e8ddc0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    // Sun, fixed in the west sky.
    const sunDir = [-0.62, 0.42, -0.35];
    const sd = project(cam, cam.x + sunDir[0] * 3000, cam.y + sunDir[1] * 3000, cam.z + sunDir[2] * 3000);
    if (sd) {
      const glow = ctx.createRadialGradient(sd.x, sd.y, 4, sd.x, sd.y, 130);
      glow.addColorStop(0, 'rgba(255, 246, 200, 0.95)');
      glow.addColorStop(0.25, 'rgba(255, 224, 140, 0.55)');
      glow.addColorStop(1, 'rgba(255, 224, 140, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sd.x - 140, sd.y - 140, 280, 280);
      ctx.fillStyle = '#fff6c8';
      ctx.beginPath(); ctx.arc(sd.x, sd.y, 26, 0, Math.PI * 2); ctx.fill();
    }
    // Drifting clouds, placed on a ring around the camera.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (const c of CLOUDS) {
      const drift = time * 0.00001 * c.speed;
      const bx = c.bx * Math.cos(drift) - c.bz * Math.sin(drift);
      const bz = c.bx * Math.sin(drift) + c.bz * Math.cos(drift);
      const px = cam.x + bx * c.dist, pz = cam.z + bz * c.dist;
      const s = project(cam, px, c.y, pz);
      if (!s || s.y > H + 80) continue;
      const r = (c.size / s.d) * FOCAL;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, r, r * 0.36, 0, 0, Math.PI * 2);
      ctx.ellipse(s.x - r * 0.5, s.y + r * 0.1, r * 0.6, r * 0.26, 0, 0, Math.PI * 2);
      ctx.ellipse(s.x + r * 0.5, s.y + r * 0.08, r * 0.65, r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Mountain ridge on the horizon, two layers for depth.
    drawRidge(cam, 1650, 'rgba(96, 116, 142, 0.9)', horizonY);
    drawRidge(cam, 1150, 'rgba(70, 92, 112, 0.9)', horizonY);
    return horizonY;
  }

  function drawRidge(cam, dist, colour, horizonY) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let sx = 0; sx <= W; sx += 16) {
      const bearing = cam.h + Math.atan((sx - CX) / FOCAL);
      const rh = ridgeHeight(bearing, dist, cam.x, cam.z);
      const elev = Math.atan((rh - cam.y) / dist);
      const sy = CY - Math.tan(cam.p + elev) * FOCAL;
      ctx.lineTo(sx, Math.min(H, sy));
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
    void horizonY;
  }

  function drawGround(cam, horizonY) {
    const top = Math.max(0, Math.ceil(horizonY));
    if (top >= H) return;
    const data = groundBuf;
    for (let y = top; y < H; y += 2) {
      const alpha = Math.atan((CY - (y + 1)) / FOCAL); // ray angle above forward
      // Depression below horizontal; clamped so the rows nearest the horizon
      // still sample the far ground instead of leaving a bare band.
      const dep = Math.max(0.002, -(cam.p + alpha));
      const dist = Math.min(4200, cam.y / Math.tan(dep));
      // World points at the row's left and right screen edges.
      const bL = cam.h + Math.atan((0 - CX) / FOCAL);
      const bR = cam.h + Math.atan((W - CX) / FOCAL);
      const dL = dist / Math.cos(bL - cam.h), dR = dist / Math.cos(bR - cam.h);
      const x0 = cam.x + Math.sin(bL) * dL, z0 = cam.z + Math.cos(bL) * dL;
      const x1 = cam.x + Math.sin(bR) * dR, z1 = cam.z + Math.cos(bR) * dR;
      const fog = clamp((dist - 320) / 1500, 0, 0.75);
      const rowBase = y * W, rowBase2 = (y + 1) * W;
      for (let x = 0; x < W; x += 2) {
        const t = x / W;
        const packed = groundPacked(lerp(x0, x1, t), lerp(z0, z1, t));
        const r = packed & 255, g = (packed >> 8) & 255, b = (packed >> 16) & 255;
        const fr = Math.round(lerp(r, HAZE[0], fog));
        const fg = Math.round(lerp(g, HAZE[1], fog));
        const fb = Math.round(lerp(b, HAZE[2], fog));
        const px = (255 << 24) | (fb << 16) | (fg << 8) | fr;
        const i = rowBase + x, j = rowBase2 + x;
        data[i] = px; data[i + 1] = px; data[j] = px; data[j + 1] = px;
      }
    }
    ctx.putImageData(groundImg, 0, 0, 0, top, W, H - top);
  }

  function drawRings(cam, state) {
    const list = RINGS.map((ring, i) => ({ ring, i, passed: state.passedRings[i] }))
      .filter(({ ring }) => {
        const rx = ring.x - cam.x, rz = ring.z - cam.z;
        return rx * cam.fwd[0] + rz * cam.fwd[2] > 0;
      })
      .sort((a, b) => {
        const da = Math.hypot(a.ring.x - cam.x, a.ring.z - cam.z);
        const db = Math.hypot(b.ring.x - cam.x, b.ring.z - cam.z);
        return db - da;
      });
    for (const { ring, i, passed } of list) {
      const s = project(cam, ring.x, ring.y, ring.z);
      if (!s) continue;
      const radius = (RING_RADIUS / s.d) * FOCAL;
      if (radius < 3 || radius > 900) continue;
      const isNext = i === state.nextRing;
      ctx.save();
      ctx.lineWidth = Math.max(2, radius * 0.09);
      ctx.strokeStyle = passed ? 'rgba(80, 220, 120, 0.9)' : isNext ? '#ffb62e' : 'rgba(255, 182, 46, 0.55)';
      ctx.shadowColor = passed ? '#32d96a' : '#ff9d00';
      ctx.shadowBlur = isNext ? 22 : 8;
      ctx.beginPath();
      ctx.arc(s.x, s.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.lineWidth = Math.max(1, radius * 0.03);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(s.x, s.y, radius * 0.86, 0, Math.PI * 2);
      ctx.stroke();
      if (isNext) {
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${Math.max(13, Math.min(26, radius * 0.35))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(`RING ${i + 1}`, s.x, s.y - radius - 10);
      }
      ctx.restore();
    }
  }

  function drawRunwayLights(cam) {
    ctx.fillStyle = 'rgba(190, 220, 255, 0.95)';
    for (let z = RUNWAY.z0; z <= RUNWAY.z1; z += 120) {
      for (const side of [-1, 1]) {
        const s = project(cam, RUNWAY.x + side * RUNWAY.halfWidth, 2, z);
        if (!s || s.d > 1600) continue;
        const r = clamp(90 / s.d, 1, 5);
        ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function drawAircraft(state, time) {
    const bob = Math.sin(time * 0.004) * 2;
    const px = CX, py = H * 0.68 + bob - state.pitch * 30;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(state.roll * 0.85);
    // Wings (seen from behind and above).
    ctx.fillStyle = '#e8e4d8';
    ctx.beginPath();
    ctx.moveTo(-168, -6); ctx.lineTo(-30, -26); ctx.lineTo(30, -26); ctx.lineTo(168, -6);
    ctx.lineTo(150, 10); ctx.lineTo(-150, 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c8442a';
    ctx.fillRect(-168, -6, 26, 14); ctx.fillRect(142, -6, 26, 14);
    // Fuselage, nose away from the viewer.
    ctx.fillStyle = '#efe8d4';
    ctx.beginPath();
    ctx.moveTo(-16, -78); ctx.lineTo(16, -78); ctx.lineTo(26, 58); ctx.lineTo(12, 78); ctx.lineTo(-12, 78); ctx.lineTo(-26, 58);
    ctx.closePath(); ctx.fill();
    // Orange cheatline down the fuselage.
    ctx.fillStyle = '#d95d2b';
    ctx.beginPath();
    ctx.moveTo(-7, -40); ctx.lineTo(7, -40); ctx.lineTo(10, 52); ctx.lineTo(-10, 52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#efe8d4';
    ctx.beginPath(); ctx.ellipse(0, -58, 11, 15, 0, 0, Math.PI * 2); ctx.fill();
    // Tailplane and fin.
    ctx.fillStyle = '#e8e4d8';
    ctx.beginPath();
    ctx.moveTo(-72, 52); ctx.lineTo(-14, 44); ctx.lineTo(14, 44); ctx.lineTo(72, 52);
    ctx.lineTo(64, 64); ctx.lineTo(-64, 64); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d95d2b';
    ctx.beginPath();
    ctx.moveTo(-8, 78); ctx.lineTo(8, 78); ctx.lineTo(20, 30); ctx.lineTo(-20, 30); ctx.closePath(); ctx.fill();
    // Navigation lights: red left, green right, white tail strobe.
    const strobe = (time % 900) < 120;
    ctx.fillStyle = '#ff2e2e';
    ctx.beginPath(); ctx.arc(-166, 2, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2eff5e';
    ctx.beginPath(); ctx.arc(166, 2, 5, 0, Math.PI * 2); ctx.fill();
    if (strobe) {
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#fff'; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(0, 80, 5, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  function drawFlightPathMarker(cam, state) {
    const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
    const s = project(cam, state.x + fx * 220, state.y + Math.sin(state.pitch) * 220, state.z + fz * 220);
    if (!s) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x - 10, s.y); ctx.lineTo(s.x + 10, s.y);
    ctx.moveTo(s.x, s.y - 10); ctx.lineTo(s.x, s.y + 10);
    ctx.stroke();
    ctx.restore();
  }

  function gauge(cx0, cy0, r, label, value, max, unit, colour) {
    ctx.save();
    ctx.translate(cx0, cy0);
    ctx.fillStyle = 'rgba(10, 16, 24, 0.85)';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5ee6a8';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, r - 2, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i <= 10; i += 1) {
      const a = -Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      ctx.strokeStyle = '#8fb8a0';
      ctx.lineWidth = i % 5 === 0 ? 2.5 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r - 8), Math.sin(a) * (r - 8));
      ctx.lineTo(Math.cos(a) * (r - 14), Math.sin(a) * (r - 14));
      ctx.stroke();
    }
    const a = -Math.PI * 0.75 + (clamp(value / max, 0, 1)) * Math.PI * 1.5;
    ctx.strokeStyle = colour;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * (r - 16), Math.sin(a) * (r - 16)); ctx.stroke();
    ctx.fillStyle = '#e8fff2';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, 0, r * 0.42);
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(unit, 0, r * 0.68);
    ctx.restore();
  }

  function attitudeIndicator(cx0, cy0, r, state) {
    ctx.save();
    ctx.translate(cx0, cy0);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
    ctx.rotate(-state.roll);
    const off = clamp(state.pitch, -0.5, 0.5) * r * 1.4;
    ctx.fillStyle = '#3f8fd2';
    ctx.fillRect(-r, -r + off, r * 2, r);
    ctx.fillStyle = '#8a5a32';
    ctx.fillRect(-r, off, r * 2, r);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(-r, off - 1.5, r * 2, 3);
    ctx.restore();
    ctx.save();
    ctx.translate(cx0, cy0);
    ctx.strokeStyle = '#5ee6a8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, r - 2, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffb62e'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, 0); ctx.lineTo(-r * 0.15, 0); ctx.lineTo(0, -r * 0.12);
    ctx.lineTo(r * 0.15, 0); ctx.lineTo(r * 0.45, 0); ctx.stroke();
    ctx.fillStyle = '#e8fff2';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ATT', 0, r * 0.72);
    ctx.restore();
  }

  function drawHud(state, screen, best, time) {
    const altFt = Math.round(altitudeAgl(state) * 3.28084);
    const spdKt = Math.round(state.speed * 1.94384);
    const hdg = ((Math.round(state.heading * 180 / Math.PI) % 360) + 360) % 360;
    // Top bar.
    ctx.fillStyle = 'rgba(8, 14, 22, 0.55)';
    ctx.fillRect(0, 0, W, 64);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fe8c0';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('ALT', 20, 20); ctx.fillText('SPD', 150, 20); ctx.fillText('HDG', 280, 20);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, monospace';
    ctx.fillText(`${altFt} ft`, 20, 48);
    ctx.fillText(`${spdKt} kt`, 150, 48);
    ctx.fillText(`${String(hdg).padStart(3, '0')}°`, 280, 48);
    // Compass tape.
    ctx.save();
    ctx.beginPath(); ctx.rect(400, 10, 480, 44); ctx.clip();
    ctx.fillStyle = 'rgba(8, 14, 22, 0.4)';
    ctx.fillRect(400, 10, 480, 44);
    const points = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW']];
    for (let d = -180; d <= 180; d += 15) {
      const deg = ((hdg + d) % 360 + 360) % 360;
      const x = 640 + d * 3.2;
      const label = points.find(([v]) => v === deg)?.[1] ?? (deg % 45 === 0 ? String(deg) : '');
      ctx.strokeStyle = '#cfe8d8';
      ctx.beginPath(); ctx.moveTo(x, 18); ctx.lineTo(x, label ? 30 : 24); ctx.stroke();
      if (label) {
        ctx.fillStyle = '#e8fff2';
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, x, 48);
      }
    }
    ctx.restore();
    ctx.fillStyle = '#ffb62e';
    ctx.beginPath(); ctx.moveTo(640, 10); ctx.lineTo(634, 2); ctx.lineTo(646, 2); ctx.closePath(); ctx.fill();
    // Right side: score, rings, time, fuel.
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9fe8c0';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('SCORE', W - 210, 20); ctx.fillText('RINGS', W - 110, 20); ctx.fillText('TIME', W - 20, 20);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, monospace';
    ctx.fillText(String(state.score), W - 210, 48);
    ctx.fillText(`${state.rings}/6`, W - 110, 48);
    const mm = Math.floor(state.time / 60), ss = Math.floor(state.time % 60);
    ctx.fillText(`${mm}:${String(ss).padStart(2, '0')}`, W - 20, 48);
    // Fuel bar under the top bar, right.
    ctx.fillStyle = 'rgba(8, 14, 22, 0.55)';
    ctx.fillRect(W - 260, 70, 240, 16);
    ctx.fillStyle = state.fuel < 25 ? '#ff5a3c' : '#5ee6a8';
    ctx.fillRect(W - 258, 72, 236 * (state.fuel / 100), 12);
    ctx.fillStyle = '#e8fff2';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`FUEL ${Math.round(state.fuel)}%`, W - 140, 82);
    // Warning lamps.
    const lamps = [];
    if (state.stalled) lamps.push(['STALL', '#ff3b30', (time % 500) < 250]);
    if (state.fuel < 25) lamps.push(['LOW FUEL', '#ffb62e', true]);
    if (state.fuel <= 0) lamps.push(['ENGINE OUT', '#ff3b30', (time % 500) < 250]);
    lamps.forEach(([text, colour, on], i) => {
      if (!on) return;
      ctx.fillStyle = colour;
      ctx.fillRect(20 + i * 110, 74, 100, 22);
      ctx.fillStyle = '#111';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(text, 70 + i * 110, 89);
    });
    // Mission message banner.
    if (state.messageTime > 0 && state.message) {
      ctx.fillStyle = 'rgba(8, 14, 22, 0.7)';
      const mw = ctx.measureText(state.message).width + 40;
      ctx.fillRect(CX - mw / 2, 100, mw, 34);
      ctx.fillStyle = '#ffe9a8';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(state.message, CX, 123);
    }
    // Ring flash.
    if (state.ringFlash > 0) {
      ctx.strokeStyle = `rgba(255, 182, 46, ${state.ringFlash})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, W - 10, H - 10);
    }
    // Bottom instrument panel.
    ctx.fillStyle = 'rgba(10, 14, 20, 0.88)';
    ctx.beginPath();
    ctx.roundRect(0, H - 118, W, 118, [18, 18, 0, 0]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(94, 230, 168, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, H - 118); ctx.lineTo(W, H - 118); ctx.stroke();
    attitudeIndicator(90, H - 59, 46, state);
    gauge(210, H - 59, 46, 'ALT', altFt, 1500, `${altFt}`, '#5ee6a8');
    gauge(330, H - 59, 46, 'SPD', spdKt, 200, `${spdKt}`, '#6ec6ff');
    // Throttle lever.
    ctx.fillStyle = '#0a1018';
    ctx.fillRect(430, H - 98, 26, 76);
    ctx.strokeStyle = '#5ee6a8'; ctx.lineWidth = 2;
    ctx.strokeRect(430, H - 98, 26, 76);
    const leverY = H - 30 - state.throttle * 68;
    ctx.fillStyle = '#ffb62e';
    ctx.fillRect(424, leverY, 38, 10);
    ctx.fillStyle = '#e8fff2';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('THR', 443, H - 106);
    ctx.fillText(`${Math.round(state.throttle * 100)}%`, 443, H - 8);
    // Mission line.
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fe8c0';
    ctx.font = 'bold 13px system-ui, sans-serif';
    const ring = targetRing(state);
    const mission = state.landed ? 'DELIVERED — Pinefield Strip'
      : ring ? `NEXT: RING ${state.nextRing + 1} — ${Math.round(Math.hypot(ring.x - state.x, ring.y - state.y, ring.z - state.z))} m ahead`
        : 'ALL RINGS FLOWN — LAND ON THE STRIP (NORTH END OF THE VALLEY)';
    ctx.fillText('MISSION', 500, H - 92);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(mission, 500, H - 66);
    ctx.fillStyle = '#9fe8c0';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('Arrows / WASD fly  ·  W/S throttle  ·  drag mouse to steer  ·  P pause  ·  M mute', 500, H - 34);
    ctx.fillStyle = '#7fae96';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`BEST ${best}`, 500, H - 12);
    void screen; void time;
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(6, 10, 16, 0.62)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(10, 16, 24, 0.92)';
    const bw = 640, bh = 96 + lines.length * 30;
    ctx.beginPath();
    ctx.roundRect(CX - bw / 2, 150, bw, bh, 16);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText(title, CX, 205);
    ctx.fillStyle = '#e8fff2';
    ctx.font = '17px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, CX, 245 + i * 30));
  }

  function draw(state, screen, best, time) {
    const cam = camera(state);
    const horizonY = drawSky(cam, time);
    drawGround(cam, horizonY);
    drawRings(cam, state);
    drawRunwayLights(cam);
    drawFlightPathMarker(cam, state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawAircraft(state, time);
    drawHud(state, screen, best, time);
    if (screen === SCREEN_TITLE) {
      overlay('RIDGELINE COURIER', [
        'Fly the Kestrel bush plane down the valley, through six rings,',
        'and put her down on the Pinefield dirt strip.',
        '',
        'Arrows / WASD — pitch & bank   ·   W / S — throttle',
        'Drag the mouse to steer   ·   P — pause   ·   M — mute',
        '',
        'Press SPACE or click to fly',
      ], '#ffb62e');
    } else if (screen === SCREEN_PAUSED) {
      overlay('PAUSED', ['The Kestrel holds her altitude. Press P to keep flying.'], '#6ec6ff');
    } else if (screen === SCREEN_OVER) {
      overlay('DOWN IN THE VALLEY', [
        `Score ${state.score}  ·  Rings ${state.rings}/6  ·  Time ${Math.floor(state.time)}s`,
        `Best ${Math.max(best, state.score)}`,
        '',
        'Press SPACE to fly again',
      ], '#ff5a3c');
    } else if (screen === SCREEN_LANDED) {
      overlay('DELIVERED — PINEFIELD', [
        `Score ${state.score}  ·  Rings ${state.rings}/6  ·  Time ${Math.floor(state.time)}s`,
        `Best ${Math.max(best, state.score)}`,
        '',
        'Press SPACE to fly the valley again',
      ], '#5ee6a8');
    }
  }

  return { draw };
}

export const PLANE_CONST = PLANE;

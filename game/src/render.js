// Fernfall Vale — everything the eye sees, drawn from code: the grass, the
// pines, the pond, the stone circle, the forager, the wolves, and the night
// itself, with light cut out around the player and every campfire.
import { BUILD, FIELD, PLAYER, SHOTS, WOLF } from './config.js';
import { clamp } from './random.js';
import { lightLevel } from './world.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const camera = { x: 0, y: 0 };
  let hurtFlash = 0;
  let lastHp = 100;

  function updateCamera(state) {
    const p = state.player;
    camera.x = clamp(p.x - SHOTS.width / 2, 0, FIELD.width - SHOTS.width);
    camera.y = clamp(p.y - SHOTS.height / 2, 0, FIELD.height - SHOTS.height);
  }

  function skyTint(state) {
    const light = lightLevel(state);
    if (light > 0.8) return { r: 255, g: 255, b: 255, a: 0 };
    if (light > 0.45) return { r: 255, g: 170, b: 90, a: (0.8 - light) * 0.35 };
    return { r: 8, g: 12, b: 42, a: 0.5 - light * 0.3 };
  }

  function drawGround(state) {
    // Meadow green, with a slow variation across the vale.
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, '#7da65c');
    g.addColorStop(0.5, '#6f9a52');
    g.addColorStop(1, '#5d8a48');
    ctx.fillStyle = g;
    ctx.fillRect(camera.x, camera.y, SHOTS.width, SHOTS.height);
    // Tufts and flowers, placed by a fixed hash so the ground never shimmers.
    const x0 = Math.floor(camera.x / 90);
    const x1 = Math.ceil((camera.x + SHOTS.width) / 90);
    const y0 = Math.floor(camera.y / 90);
    const y1 = Math.ceil((camera.y + SHOTS.height) / 90);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gy = y0; gy <= y1; gy++) {
        const h = ((gx * 73856093) ^ (gy * 19349663)) >>> 0;
        const cx = gx * 90 + (h % 70);
        const cy = gy * 90 + ((h >> 7) % 70);
        if (h % 5 === 0) {
          ctx.fillStyle = h % 10 === 0 ? '#e8e3a8' : '#c9d97a';
          ctx.beginPath();
          ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(46, 90, 38, 0.5)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + 3, cy - 8);
          ctx.moveTo(cx + 6, cy);
          ctx.lineTo(cx + 8, cy - 7);
          ctx.stroke();
        }
      }
    }
    // The pond, south-west.
    ctx.fillStyle = '#4d8fb5';
    ctx.beginPath();
    ctx.ellipse(FIELD.pondX, FIELD.pondY, FIELD.pondRX, FIELD.pondRY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(FIELD.pondX - 40, FIELD.pondY - 30, 120, 40, -0.2, 0, Math.PI * 2);
    ctx.fill();
    // The old stone circle at the vale's heart.
    ctx.fillStyle = '#b9b3a4';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sx = FIELD.circleX + Math.cos(a) * 95;
      const sy = FIELD.circleY + Math.sin(a) * 95;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(a + 0.4);
      ctx.fillRect(-7, -22, 14, 44);
      ctx.restore();
    }
    ctx.fillStyle = '#8f887a';
    ctx.beginPath();
    ctx.arc(FIELD.circleX, FIELD.circleY, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6f695c';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('· the old stones ·', FIELD.circleX, FIELD.circleY + 58);
  }

  function drawTree(t) {
    if (t.fallen) {
      ctx.fillStyle = '#7a5c38';
      ctx.beginPath();
      ctx.ellipse(t.x, t.y + 4, 20, 7, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c9a06a';
      ctx.beginPath();
      ctx.arc(t.x - 14, t.y + 2, 6, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const sway = Math.sin(t.sway + performance.now() / 1600) * 2;
    ctx.fillStyle = '#6b4a2c';
    ctx.fillRect(t.x - 5, t.y - 6, 10, 26);
    if (t.kind === 'pine') {
      ctx.fillStyle = '#2e6b34';
      for (let i = 0; i < 3; i++) {
        const w = 46 - i * 12;
        const y = t.y - 14 - i * 22;
        ctx.beginPath();
        ctx.moveTo(t.x - w / 2 + sway * (i + 1) * 0.3, y + 22);
        ctx.lineTo(t.x + sway * (i + 1) * 0.3, y - 16);
        ctx.lineTo(t.x + w / 2 + sway * (i + 1) * 0.3, y + 22);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.fillStyle = '#4d8a3d';
      ctx.beginPath();
      ctx.arc(t.x - 14 + sway, t.y - 30, 20, 0, Math.PI * 2);
      ctx.arc(t.x + 14 + sway, t.y - 32, 22, 0, Math.PI * 2);
      ctx.arc(t.x + sway, t.y - 48, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6fae4e';
      ctx.beginPath();
      ctx.arc(t.x - 8, t.y - 40, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hit flash: a pale ring while the tree is being chopped.
    if (t.hp < t.maxHp && !t.fallen) {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(t.x, t.y - 20, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawRock(r) {
    ctx.fillStyle = '#8d9299';
    ctx.beginPath();
    ctx.moveTo(r.x - 18, r.y + 10);
    ctx.lineTo(r.x - 10, r.y - 14);
    ctx.lineTo(r.x + 8, r.y - 16);
    ctx.lineTo(r.x + 18, r.y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#b7bcc2';
    ctx.beginPath();
    ctx.moveTo(r.x - 10, r.y - 14);
    ctx.lineTo(r.x + 8, r.y - 16);
    ctx.lineTo(r.x + 2, r.y - 4);
    ctx.closePath();
    ctx.fill();
    if (r.hp < r.maxHp) {
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.moveTo(r.x - 8, r.y - 10);
      ctx.lineTo(r.x + 6, r.y + 4);
      ctx.stroke();
    }
  }

  function drawBush(b) {
    ctx.fillStyle = '#3f7a33';
    ctx.beginPath();
    ctx.arc(b.x - 12, b.y, 14, 0, Math.PI * 2);
    ctx.arc(b.x + 12, b.y, 14, 0, Math.PI * 2);
    ctx.arc(b.x, b.y - 10, 16, 0, Math.PI * 2);
    ctx.fill();
    if (b.berries > 0) {
      ctx.fillStyle = '#c94f6d';
      for (let i = 0; i < b.berries; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        ctx.beginPath();
        ctx.arc(b.x + Math.cos(a) * 11, b.y - 6 + Math.sin(a) * 7, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawMushroom(m) {
    ctx.fillStyle = '#e8dcc0';
    ctx.fillRect(m.x - 2, m.y - 6, 4, 8);
    ctx.fillStyle = '#c96a3b';
    ctx.beginPath();
    ctx.arc(m.x, m.y - 6, 8, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#f4ead2';
    ctx.beginPath();
    ctx.arc(m.x - 3, m.y - 9, 1.6, 0, Math.PI * 2);
    ctx.arc(m.x + 3, m.y - 11, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFern(f) {
    ctx.strokeStyle = '#5da244';
    ctx.lineWidth = 2.5;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.quadraticCurveTo(f.x + i * 6, f.y - 12, f.x + i * 9, f.y - 18 - Math.abs(i));
      ctx.stroke();
    }
  }

  function drawFire(f, time) {
    const flick = Math.sin(time * 9 + f.x) * 3 + Math.sin(time * 23 + f.y) * 1.5;
    if (f.fuel > 0) {
      const glow = ctx.createRadialGradient(f.x, f.y, 10, f.x, f.y, BUILD.fireLightRadius);
      glow.addColorStop(0, 'rgba(255, 190, 80, 0.35)');
      glow.addColorStop(1, 'rgba(255, 190, 80, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(f.x, f.y, BUILD.fireLightRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#7d7d7d';
    ctx.beginPath();
    ctx.arc(f.x - 12, f.y + 8, 7, 0, Math.PI * 2);
    ctx.arc(f.x + 12, f.y + 8, 7, 0, Math.PI * 2);
    ctx.arc(f.x, f.y + 12, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(f.x - 14, f.y + 2, 28, 5);
    ctx.fillRect(f.x - 14, f.y + 2, 5, 5);
    if (f.fuel > 0) {
      ctx.fillStyle = '#ff9d2e';
      ctx.beginPath();
      ctx.moveTo(f.x - 10, f.y + 2);
      ctx.quadraticCurveTo(f.x - 6 + flick, f.y - 26, f.x, f.y - 34 + flick);
      ctx.quadraticCurveTo(f.x + 6 - flick, f.y - 26, f.x + 10, f.y + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.moveTo(f.x - 5, f.y + 2);
      ctx.quadraticCurveTo(f.x - 2, f.y - 14, f.x, f.y - 20 + flick * 0.5);
      ctx.quadraticCurveTo(f.x + 2, f.y - 14, f.x + 5, f.y + 2);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#555';
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('cold ashes — feed it wood (F)', f.x, f.y - 22);
    }
  }

  function drawShelter(s) {
    ctx.fillStyle = '#8a6b3f';
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.beginPath();
    ctx.moveTo(-34, 14);
    ctx.lineTo(0, -26);
    ctx.lineTo(34, 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a8844f';
    ctx.beginPath();
    ctx.moveTo(-26, 14);
    ctx.lineTo(0, -16);
    ctx.lineTo(26, 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5d4a2c';
    ctx.fillRect(-34, 12, 68, 6);
    ctx.restore();
    ctx.fillStyle = '#e8e0c8';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('lean-to · rest here at night', s.x, s.y + 34);
  }

  function drawSpikes(s) {
    ctx.fillStyle = '#6b4a2c';
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        if ((i + j) % 2 === 0) continue;
        ctx.beginPath();
        ctx.moveTo(s.x + i * 12 - 4, s.y + j * 12 + 8);
        ctx.lineTo(s.x + i * 12, s.y + j * 12 - 10);
        ctx.lineTo(s.x + i * 12 + 4, s.y + j * 12 + 8);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawWolf(w, time) {
    const bob = Math.sin(time * 10 + w.x) * 2;
    ctx.fillStyle = '#6f6f78';
    ctx.beginPath();
    ctx.ellipse(w.x, w.y + bob, 22, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    const dir = Math.atan2(w.y - 0, w.x - 0);
    void dir;
    // Head toward the forager.
    ctx.fillStyle = '#7d7d88';
    ctx.beginPath();
    ctx.arc(w.x + 20, w.y - 4 + bob, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w.x + 14, w.y - 12 + bob);
    ctx.lineTo(w.x + 18, w.y - 22 + bob);
    ctx.lineTo(w.x + 22, w.y - 12 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w.x + 24, w.y - 12 + bob);
    ctx.lineTo(w.x + 28, w.y - 22 + bob);
    ctx.lineTo(w.x + 30, w.y - 10 + bob);
    ctx.closePath();
    ctx.fill();
    // Tail.
    ctx.strokeStyle = '#6f6f78';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(w.x - 20, w.y + bob);
    ctx.lineTo(w.x - 32, w.y - 8 + bob);
    ctx.stroke();
    // Eyes glow in the dark.
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(w.x + 22, w.y - 7 + bob, 2.2, 0, Math.PI * 2);
    ctx.arc(w.x + 26, w.y - 6 + bob, 2.2, 0, Math.PI * 2);
    ctx.fill();
    if (w.hp < WOLF.hp) {
      ctx.fillStyle = '#c0392b';
      ctx.fillRect(w.x - 14, w.y - 26 + bob, 28 * (w.hp / WOLF.hp), 4);
    }
  }

  function drawPlayer(state, time) {
    const p = state.player;
    const bob = p.moving ? Math.sin(time * 12) * 2 : Math.sin(time * 2) * 1;
    const aim = Math.atan2(p.aimY - p.y, p.aimX - p.x);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 14, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = '#3f6d4e';
    ctx.beginPath();
    ctx.moveTo(p.x - 12, p.y + 12);
    ctx.quadraticCurveTo(p.x - 14, p.y - 8, p.x, p.y - 12);
    ctx.quadraticCurveTo(p.x + 14, p.y - 8, p.x + 12, p.y + 12);
    ctx.closePath();
    ctx.fill();
    // Head + hood.
    ctx.fillStyle = '#2f5240';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 14 + bob * 0.4, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8c39a';
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(aim) * 3, p.y - 14 + bob * 0.4 + Math.sin(aim) * 3, 5.5, 0, Math.PI * 2);
    ctx.fill();
    // Hatchet, swinging.
    const swing = p.swing > 0 ? Math.sin((1 - p.swing / 0.38) * Math.PI) : 0;
    const armA = aim + (p.swing > 0 ? -1.2 + swing * 2.2 : 0.3);
    const hx = p.x + Math.cos(armA) * 18;
    const hy = p.y - 6 + Math.sin(armA) * 18;
    ctx.strokeStyle = '#8a6b3f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(aim) * 8, p.y - 6 + Math.sin(aim) * 8);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.arc(hx, hy, 5, 0, Math.PI * 2);
    ctx.fill();
    if (p.swing > 0) {
      ctx.strokeStyle = `rgba(255,255,255,${0.7 * swing})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 6, 46, aim - 1.1, aim + 1.1);
      ctx.stroke();
    }
  }

  function drawParticles(state) {
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / 0.6);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawGhost(state, input) {
    if (!input || !input.buildSelected) return;
    const kind = input.buildSelected;
    const x = input.mouseWX !== undefined ? input.mouseWX : input.mouseX + camera.x;
    const y = input.mouseWY !== undefined ? input.mouseWY : input.mouseY + camera.y;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    ctx.globalAlpha = 0.55;
    if (kind === 'campfire') {
      ctx.fillStyle = '#ff9d2e';
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'shelter') {
      ctx.fillStyle = '#8a6b3f';
      ctx.beginPath();
      ctx.moveTo(x - 34, y + 14);
      ctx.lineTo(x, y - 26);
      ctx.lineTo(x + 34, y + 14);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#6b4a2c';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(x + i * 12 - 4, y + 8);
        ctx.lineTo(x + i * 12, y - 10);
        ctx.lineTo(x + i * 12 + 4, y + 8);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(x, y, BUILD.clearRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const cost = BUILD[kind];
    const need = Object.entries(cost)
      .filter(([k]) => k !== 'label' && k !== 'key')
      .map(([k, v]) => `${v} ${k}`)
      .join(' + ');
    ctx.fillText(`${cost.label} — ${need} · click to place, Esc to cancel`, x, y - 44);
  }

  // The night overlay lives on its own canvas: the light holes are cut out
  // of the overlay with destination-out, which would eat the world itself
  // if it ran on the main canvas.
  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = SHOTS.width;
  nightCanvas.height = SHOTS.height;
  const nightCtx = nightCanvas.getContext('2d');

  function drawNight(state) {
    const tint = skyTint(state);
    if (tint.a <= 0.01) return;
    // Darkness with holes of light around the forager and each lit fire.
    nightCtx.clearRect(0, 0, SHOTS.width, SHOTS.height);
    nightCtx.fillStyle = `rgba(${tint.r}, ${tint.g}, ${tint.b}, ${tint.a})`;
    nightCtx.fillRect(0, 0, SHOTS.width, SHOTS.height);
    nightCtx.globalCompositeOperation = 'destination-out';
    const p = state.player;
    const cut = (x, y, r, a) => {
      const g = nightCtx.createRadialGradient(x, y, 10, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      nightCtx.fillStyle = g;
      nightCtx.beginPath();
      nightCtx.arc(x, y, r, 0, Math.PI * 2);
      nightCtx.fill();
    };
    cut(p.x - camera.x, p.y - camera.y, 250, 0.95);
    for (const f of state.fires) {
      if (f.fuel > 0) cut(f.x - camera.x, f.y - camera.y, BUILD.fireLightRadius + 60, 0.95);
    }
    nightCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(nightCanvas, 0, 0);
    // A warm wash over the lit ground.
    if (tint.a > 0.3) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const f of state.fires) {
        if (f.fuel <= 0) continue;
        const fx = f.x - camera.x;
        const fy = f.y - camera.y;
        const g = ctx.createRadialGradient(fx, fy, 8, fx, fy, 200);
        g.addColorStop(0, 'rgba(255, 170, 60, 0.26)');
        g.addColorStop(1, 'rgba(255, 170, 60, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(fx, fy, 200, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawTitle(state) {
    void state;
    ctx.fillStyle = 'rgba(10, 24, 14, 0.45)';
    ctx.fillRect(0, 0, SHOTS.width, SHOTS.height);
    const cx = SHOTS.width / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4ead2';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('Fernfall Vale', cx, 220);
    ctx.font = '22px Georgia, serif';
    ctx.fillStyle = '#d8e6c8';
    ctx.fillText('A survival game — gather by day, build by dusk, endure the night', cx, 262);
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillStyle = '#f4ead2';
    const lines = [
      'WASD / arrows — walk    ·    Mouse — aim, gather, fight',
      'Click a tree, rock, bush or fern to gather it',
      '1 Campfire · 2 Lean-to · 3 Spike trap — click to build',
      'C cook meat at a fire · E eat · F feed the fire · P pause · M mute',
      'Wolves hunt after dark. Firelight keeps them back.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, cx, 320 + i * 28));
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText('Click anywhere to begin', cx, 500);
  }

  function drawGameOver(state) {
    ctx.fillStyle = 'rgba(20, 8, 8, 0.6)';
    ctx.fillRect(0, 0, SHOTS.width, SHOTS.height);
    const cx = SHOTS.width / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4ead2';
    ctx.font = 'bold 52px Georgia, serif';
    ctx.fillText('The vale claims you', cx, 240);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(`You survived ${state.day - 1} ${state.day - 1 === 1 ? 'day' : 'days'} · gathered ${state.stats.gathered} · repelled ${state.stats.wolvesRepelled} wolves · score ${state.score}`, cx, 290);
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText('Press R to try the vale again', cx, 340);
  }

  function draw(state, screen, input, time) {
    if (state.player.hp < lastHp) hurtFlash = 1;
    lastHp = state.player.hp;
    hurtFlash = Math.max(0, hurtFlash - 0.03);
    updateCamera(state);
    ctx.save();
    ctx.translate(-camera.x, -camera.y);
    drawGround(state);
    const drawables = [];
    for (const t of state.trees) drawables.push({ y: t.y, fn: () => drawTree(t) });
    for (const r of state.rocks) drawables.push({ y: r.y, fn: () => drawRock(r) });
    for (const b of state.bushes) drawables.push({ y: b.y, fn: () => drawBush(b) });
    for (const m of state.mushrooms) if (!m.taken) drawables.push({ y: m.y, fn: () => drawMushroom(m) });
    for (const f of state.ferns) if (!f.taken) drawables.push({ y: f.y, fn: () => drawFern(f) });
    for (const f of state.fires) drawables.push({ y: f.y, fn: () => drawFire(f, time) });
    for (const s of state.shelters) drawables.push({ y: s.y, fn: () => drawShelter(s) });
    for (const s of state.spikes) drawables.push({ y: s.y, fn: () => drawSpikes(s) });
    for (const w of state.wolves) drawables.push({ y: w.y, fn: () => drawWolf(w, time) });
    drawables.push({ y: state.player.y, fn: () => drawPlayer(state, time) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) {
      if (d.y < camera.y - 120 || d.y > camera.y + SHOTS.height + 120) continue;
      if (d.fn) d.fn();
    }
    drawParticles(state);
    if (screen === 'play') drawGhost(state, input);
    ctx.restore();
    drawNight(state);
    // Hurt flash and low-health pulse (screen coordinates).
    if (hurtFlash > 0 || state.player.hp < 30) {
      const a = Math.max(hurtFlash * 0.35, state.player.hp < 30 ? 0.12 + 0.08 * Math.sin(time * 5) : 0);
      ctx.fillStyle = `rgba(180, 20, 20, ${a})`;
      ctx.fillRect(0, 0, SHOTS.width, SHOTS.height);
    }
    if (screen === 'title') drawTitle(state);
    if (screen === 'over') drawGameOver(state);
    if (screen === 'paused') {
      ctx.fillStyle = 'rgba(10, 20, 14, 0.55)';
      ctx.fillRect(0, 0, SHOTS.width, SHOTS.height);
      ctx.fillStyle = '#f4ead2';
      ctx.font = 'bold 44px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('Paused', SHOTS.width / 2, 330);
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillText('Press P to carry on', SHOTS.width / 2, 372);
    }
  }

  return { draw, camera };
}

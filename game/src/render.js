// Rendering Farreach Survey: the chart, the sites, the ship and the minimap.
//
// Everything is drawn with canvas paths — no images — so the game is one offline folder.
// Planets get a shaded disc, a terminator and (for the giants) bands and rings; the ship is a
// silhouette with a thruster flame you can see; a scan draws an expanding ring that answers.
// The camera follows the ship; the minimap shows the whole sector and what has been found.
import { WORLD_SIZE } from './galaxy.js';
import { createRandom } from './rng.js';

/** How far the camera may zoom out and in. */
export const ZOOM_MIN = 0.55;
export const ZOOM_MAX = 1.7;

/** Create a renderer bound to the main canvas and the minimap canvas. */
export function createRenderer(canvas, minimap) {
  const ctx = canvas.getContext('2d');
  const mapCtx = minimap.getContext('2d');
  let width = 0;
  let height = 0;
  let zoom = 1;
  const trail = [];

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  /** Move the zoom by wheel steps, clamped. */
  function zoomBy(steps) {
    zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom * (steps > 0 ? 1.12 : 0.89)));
  }

  /** World point under a screen pixel, given the camera centred on the ship. */
  function screenToWorld(ship, px, py) {
    return {
      x: ship.x + (px - width / 2) / zoom,
      y: ship.y + (py - height / 2) / zoom,
    };
  }

  function drawStars(galaxy, camX, camY, time) {
    for (const star of galaxy.stars) {
      // Two parallax layers: distant stars crawl, near stars track the camera.
      const layer = star.size > 1.5 ? 0.85 : 0.55;
      const x = (star.x - camX * layer) * zoom + width / 2;
      const y = (star.y - camY * layer) * zoom + height / 2;
      if (x < -4 || y < -4 || x > width + 4 || y > height + 4) continue;
      const alpha = 0.45 + 0.4 * Math.sin(time * 1.7 + star.twinkle);
      ctx.fillStyle = 'rgba(220,235,255,' + alpha.toFixed(3) + ')';
      ctx.fillRect(x, y, star.size, star.size);
    }
  }

  function drawSite(site, sx, sy, time) {
    const r = site.radius * zoom;
    if (site.kind === 'nebula') {
      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 1.6);
      glow.addColorStop(0, 'rgba(255,143,208,0.35)');
      glow.addColorStop(0.6, 'rgba(150,90,255,0.16)');
      glow.addColorStop(1, 'rgba(150,90,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Shaded disc: lit from the upper left, terminator to the lower right.
    const disc = ctx.createRadialGradient(sx - r * 0.4, sy - r * 0.4, r * 0.1, sx, sy, r);
    disc.addColorStop(0, '#ffffff');
    disc.addColorStop(0.25, site.color);
    disc.addColorStop(1, '#0a0f1e');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    if (site.kind === 'giant') {
      // Bands across the disc, clipped to it.
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      for (let i = -2; i <= 2; i += 1) ctx.fillRect(sx - r, sy + i * r * 0.32 - r * 0.07, r * 2, r * 0.14);
      ctx.restore();
      // A tilted ring.
      ctx.strokeStyle = 'rgba(255,240,200,0.55)';
      ctx.lineWidth = Math.max(1.5, r * 0.06);
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 1.55, r * 0.42, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (site.kind === 'comet') {
      const tail = ctx.createLinearGradient(sx, sy, sx + r * 3.4, sy - r * 1.6);
      tail.addColorStop(0, 'rgba(174,242,255,0.5)');
      tail.addColorStop(1, 'rgba(174,242,255,0)');
      ctx.fillStyle = tail;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r * 0.5);
      ctx.lineTo(sx + r * 3.4, sy - r * 1.8);
      ctx.lineTo(sx + r * 3.4, sy - r * 1.2);
      ctx.lineTo(sx, sy + r * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    if (site.kind === 'home' || site.kind === 'depot' || site.kind === 'beacon') {
      // A station ring and a blinking beacon light.
      ctx.strokeStyle = site.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.18, 0, Math.PI * 2);
      ctx.stroke();
      const blink = 0.5 + 0.5 * Math.sin(time * 3 + site.x);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.4 + blink * 0.6).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(sx, sy - r * 1.18, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (site.kind === 'derelict') {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(0.7);
      ctx.fillStyle = 'rgba(20,26,40,0.85)';
      ctx.fillRect(-r * 0.9, -r * 0.22, r * 1.8, r * 0.44);
      ctx.restore();
    }
    // Name plate: charted sites are named; unscanned ones still show (the chart is public),
    // with a marker once surveyed.
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = site.scanned ? '#9affc4' : '#dbe7ff';
    ctx.fillText((site.scanned ? '✓ ' : '') + site.name, sx, sy + r + 20);
  }

  function drawAsteroid(rock, sx, sy) {
    const random = createRandom(rock.seed);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rock.angle);
    ctx.fillStyle = '#5a6274';
    ctx.strokeStyle = '#8b95ab';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const points = 8;
    for (let i = 0; i < points; i += 1) {
      const a = (i / points) * Math.PI * 2;
      const rr = rock.radius * zoom * (0.72 + random() * 0.4);
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawPod(pod, sx, sy, time) {
    const bob = Math.sin(time * 2 + pod.bob) * 3;
    ctx.fillStyle = '#ffd97a';
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy + bob, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7a5a00';
    ctx.font = '700 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('S', sx, sy + bob + 3);
  }

  function drawShip(ship, time) {
    const sx = width / 2;
    const sy = height / 2;
    // Engine trail: the drift you can see.
    trail.push({ x: ship.x, y: ship.y });
    if (trail.length > 46) trail.shift();
    ctx.strokeStyle = 'rgba(122,199,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < trail.length; i += 1) {
      const px = (trail[i].x - ship.x) * zoom + sx;
      const py = (trail[i].y - ship.y) * zoom + sy;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      const flame = (ship.boosting ? 30 : 19) + Math.sin(time * 31) * 4;
      const grad = ctx.createLinearGradient(-14, 0, -14 - flame, 0);
      grad.addColorStop(0, ship.boosting ? '#ffd97a' : '#ffb37a');
      grad.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-13, -5);
      ctx.lineTo(-14 - flame, 0);
      ctx.lineTo(-13, 5);
      ctx.closePath();
      ctx.fill();
    }
    if (ship.retro) {
      ctx.fillStyle = 'rgba(174,242,255,0.8)';
      ctx.beginPath();
      ctx.moveTo(16, -4);
      ctx.lineTo(26, 0);
      ctx.lineTo(16, 4);
      ctx.closePath();
      ctx.fill();
    }
    // Hull silhouette: a survey cutter with swept wings and a sensor spine.
    ctx.fillStyle = ship.invulnerable > 0 && Math.floor(time * 14) % 2 === 0 ? '#ff8f8f' : '#e8eefc';
    ctx.strokeStyle = '#7ac7ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(4, -6);
    ctx.lineTo(-12, -15);
    ctx.lineTo(-9, -5);
    ctx.lineTo(-15, 0);
    ctx.lineTo(-9, 5);
    ctx.lineTo(-12, 15);
    ctx.lineTo(4, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2b6cb0';
    ctx.beginPath();
    ctx.arc(6, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMinimap(galaxy, ship, navTarget) {
    const size = minimap.width;
    const scale = size / WORLD_SIZE;
    mapCtx.fillStyle = 'rgba(6,10,22,0.92)';
    mapCtx.fillRect(0, 0, size, size);
    mapCtx.strokeStyle = 'rgba(122,199,255,0.5)';
    mapCtx.strokeRect(0.5, 0.5, size - 1, size - 1);
    for (const site of galaxy.sites) {
      mapCtx.fillStyle = site.scanned ? '#9affc4' : site.color;
      mapCtx.beginPath();
      mapCtx.arc(site.x * scale, site.y * scale, Math.max(2.5, site.radius * scale), 0, Math.PI * 2);
      mapCtx.fill();
    }
    if (navTarget) {
      mapCtx.strokeStyle = '#ffd97a';
      mapCtx.beginPath();
      mapCtx.arc(navTarget.x * scale, navTarget.y * scale, 5, 0, Math.PI * 2);
      mapCtx.stroke();
    }
    // The ship as a bright wedge.
    mapCtx.save();
    mapCtx.translate(ship.x * scale, ship.y * scale);
    mapCtx.rotate(ship.angle);
    mapCtx.fillStyle = '#ffffff';
    mapCtx.beginPath();
    mapCtx.moveTo(6, 0);
    mapCtx.lineTo(-4, -4);
    mapCtx.lineTo(-4, 4);
    mapCtx.closePath();
    mapCtx.fill();
    mapCtx.restore();
  }

  /**
   * Draw one frame. `view` carries { galaxy, ship, time, scan: {site, progress} | null,
   * navTarget, prompt } — the prompt text is drawn by the HUD in the page, not here.
   */
  function draw(view) {
    const { galaxy, ship, time } = view;
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, width, height);
    drawStars(galaxy, ship.x, ship.y, time);

    const toScreen = (x, y) => ({
      x: (x - ship.x) * zoom + width / 2,
      y: (y - ship.y) * zoom + height / 2,
    });

    // Sector border.
    const cornerA = toScreen(0, 0);
    const cornerB = toScreen(WORLD_SIZE, WORLD_SIZE);
    ctx.strokeStyle = 'rgba(122,199,255,0.35)';
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(cornerA.x, cornerA.y, cornerB.x - cornerA.x, cornerB.y - cornerA.y);
    ctx.setLineDash([]);

    for (const site of galaxy.sites) {
      const p = toScreen(site.x, site.y);
      if (p.x < -320 || p.y < -320 || p.x > width + 320 || p.y > height + 320) continue;
      drawSite(site, p.x, p.y, time);
    }
    for (const pod of galaxy.pods) {
      if (pod.taken) continue;
      const p = toScreen(pod.x, pod.y);
      if (p.x < -20 || p.y < -20 || p.x > width + 20 || p.y > height + 20) continue;
      drawPod(pod, p.x, p.y, time);
    }
    for (const rock of galaxy.asteroids) {
      const p = toScreen(rock.x, rock.y);
      if (p.x < -60 || p.y < -60 || p.x > width + 60 || p.y > height + 60) continue;
      drawAsteroid(rock, p.x, p.y);
    }

    if (view.navTarget) {
      const p = toScreen(view.navTarget.x, view.navTarget.y);
      ctx.strokeStyle = '#ffd97a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10 + Math.sin(time * 4) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x - 14, p.y);
      ctx.lineTo(p.x + 14, p.y);
      ctx.moveTo(p.x, p.y - 14);
      ctx.lineTo(p.x, p.y + 14);
      ctx.stroke();
      // Heading tick from the ship toward the marker.
      ctx.strokeStyle = 'rgba(255,217,122,0.4)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(width / 2, height / 2);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (view.scan) {
      // The scan ring expands from the ship and the site answers with a matching pulse.
      const radius = 40 + view.scan.progress * 300;
      ctx.strokeStyle = 'rgba(154,255,196,' + (1 - view.scan.progress).toFixed(3) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, radius, 0, Math.PI * 2);
      ctx.stroke();
      const p = toScreen(view.scan.site.x, view.scan.site.y);
      ctx.strokeStyle = 'rgba(154,255,196,0.8)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, view.scan.site.radius * zoom + 12 + Math.sin(time * 8) * 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    drawShip(ship, time);
    drawMinimap(galaxy, ship, view.navTarget);
  }

  return { draw, zoomBy, screenToWorld };
}

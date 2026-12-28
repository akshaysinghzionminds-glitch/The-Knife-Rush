import * as THREE from 'three';

function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export interface TexturePack {
  grass: THREE.CanvasTexture;
  courtyardStone: THREE.CanvasTexture;
  wallStone: THREE.CanvasTexture;
  crateWood: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  facadeBrick: THREE.CanvasTexture;
  facadeGlass: THREE.CanvasTexture;
  facadeLimestone: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function buildFacadeTexture(
  base: string,
  windowDark: string,
  windowLit: string,
  mullion: string,
  rows: number,
  cols: number,
  brickLines: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  if (brickLines) {
    for (let y = 0; y < 512; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(0, y, 512, 2);
      const off = (y / 16) % 2 === 0 ? 0 : 24;
      for (let x = -24; x < 512; x += 48) {
        ctx.fillStyle = 'rgba(0,0,0,0.06)';
        ctx.fillRect(x + off, y, 2, 16);
      }
    }
  } else {
    // Subtle architectural stone / curtain-wall panel grid
    ctx.strokeStyle = mullion;
    ctx.lineWidth = 3;
    for (let y = 0; y <= 512; y += 512 / rows) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
  }

  const cellW = 512 / cols;
  const cellH = 512 / rows;
  const padX = brickLines ? cellW * 0.22 : cellW * 0.08;
  const padY = brickLines ? cellH * 0.2 : cellH * 0.14;
  const winW = cellW - padX * 2;
  const winH = cellH - padY * 2;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const wx = col * cellW + padX;
      const wy = r * cellH + padY;
      const lit = Math.random() < 0.26;
      // Window frame recess
      ctx.fillStyle = mullion;
      ctx.fillRect(wx - 3, wy - 3, winW + 6, winH + 6);

      // Pane gradient for realistic sky reflection
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + winH);
      if (lit) {
        grad.addColorStop(0, windowLit);
        grad.addColorStop(1, '#c9934b');
      } else {
        grad.addColorStop(0, '#4f6c8c');
        grad.addColorStop(0.5, windowDark);
        grad.addColorStop(1, '#182230');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, winW, winH);

      // Mullion cross
      ctx.fillStyle = mullion;
      ctx.fillRect(wx + winW / 2 - 1.5, wy, 3, winH);
      if (!brickLines) {
        ctx.fillRect(wx, wy + winH * 0.58, winW, 3);
      } else {
        // Stone sill
        ctx.fillStyle = '#d6cfc2';
        ctx.fillRect(wx - 4, wy + winH + 2, winW + 8, 5);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): TexturePack {
  // 1. Courtyard Grass
  const [gc, gctx] = makeCanvas(512);
  gctx.fillStyle = '#486e43';
  gctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4000; i++) {
    const shade = Math.random();
    gctx.fillStyle = shade > 0.65 ? '#55804f' : shade > 0.3 ? '#3e613a' : '#375734';
    gctx.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 4, 2 + Math.random() * 4);
  }
  const grass = new THREE.CanvasTexture(gc);
  grass.colorSpace = THREE.SRGBColorSpace;
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
  grass.repeat.set(28, 28);
  grass.anisotropy = maxAnisotropy;

  // 2. Plaza Interlocking Cobblestone Pavers
  const [sc, sctx] = makeCanvas(512);
  sctx.fillStyle = '#9aa0a6';
  sctx.fillRect(0, 0, 512, 512);
  const tile = 64;
  for (let y = 0; y < 512; y += tile) {
    const off = (y / tile) % 2 === 0 ? 0 : tile * 0.5;
    for (let x = -tile; x < 512; x += tile) {
      const jitter = Math.round((Math.random() - 0.5) * 18);
      const r = 158 + jitter;
      const g = 154 + jitter;
      const b = 148 + jitter;
      sctx.fillStyle = `rgb(${r},${g},${b})`;
      sctx.fillRect(x + off + 2, y + 2, tile - 4, tile - 4);
      // Slight bevel highlight
      sctx.fillStyle = 'rgba(255,255,255,0.08)';
      sctx.fillRect(x + off + 2, y + 2, tile - 4, 3);
      for (let k = 0; k < 10; k++) {
        sctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
        sctx.fillRect(x + off + 4 + Math.random() * (tile - 8), y + 4 + Math.random() * (tile - 8), 3, 3);
      }
    }
  }
  const courtyardStone = new THREE.CanvasTexture(sc);
  courtyardStone.colorSpace = THREE.SRGBColorSpace;
  courtyardStone.wrapS = courtyardStone.wrapT = THREE.RepeatWrapping;
  courtyardStone.repeat.set(9, 9);
  courtyardStone.anisotropy = maxAnisotropy;

  // 3. Masonry Stone Trim / Low Wall
  const [wc, wctx] = makeCanvas(512);
  wctx.fillStyle = '#a89d8a';
  wctx.fillRect(0, 0, 512, 512);
  const rows = 8;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : 48;
    for (let x = -64; x < 512; x += 96) {
      const v = Math.round((Math.random() - 0.5) * 18);
      wctx.fillStyle = `rgb(${182 + v},${174 + v},${162 + v})`;
      wctx.fillRect(x + offset + 3, r * rowH + 3, 90, rowH - 6);
    }
  }
  const wallStone = new THREE.CanvasTexture(wc);
  wallStone.colorSpace = THREE.SRGBColorSpace;
  wallStone.wrapS = wallStone.wrapT = THREE.RepeatWrapping;
  wallStone.repeat.set(4, 1);
  wallStone.anisotropy = maxAnisotropy;

  // 4. Crate Wood Planks + Cross Brace
  const [cc, cctx] = makeCanvas(256);
  cctx.fillStyle = '#805a37';
  cctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const v = Math.round((Math.random() - 0.5) * 14);
    cctx.fillStyle = `rgb(${132 + v},${92 + v},${54 + v})`;
    cctx.fillRect(0, y + 1, 256, 30);
    cctx.fillStyle = 'rgba(0,0,0,0.22)';
    cctx.fillRect(0, y, 256, 2);
  }
  cctx.strokeStyle = '#593b21';
  cctx.lineWidth = 22;
  cctx.strokeRect(11, 11, 234, 234);
  cctx.lineWidth = 14;
  cctx.beginPath();
  cctx.moveTo(20, 20);
  cctx.lineTo(236, 236);
  cctx.stroke();
  const crateWood = new THREE.CanvasTexture(cc);
  crateWood.colorSpace = THREE.SRGBColorSpace;
  crateWood.anisotropy = maxAnisotropy;

  // 5. Realistic Weathered Asphalt
  const [ac, actx] = makeCanvas(512);
  actx.fillStyle = '#33373d';
  actx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const v = 38 + Math.floor(Math.random() * 34);
    actx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    actx.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 2, 2 + Math.random() * 2);
  }
  const asphalt = new THREE.CanvasTexture(ac);
  asphalt.colorSpace = THREE.SRGBColorSpace;
  asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping;
  asphalt.repeat.set(16, 16);
  asphalt.anisotropy = maxAnisotropy;

  // 6. Concrete Sidewalk Slabs
  const [sw, swctx] = makeCanvas(256);
  swctx.fillStyle = '#bdb9b0';
  swctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const v = Math.round((Math.random() - 0.5) * 14);
      swctx.fillStyle = `rgb(${186 + v},${182 + v},${174 + v})`;
      swctx.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  const sidewalk = new THREE.CanvasTexture(sw);
  sidewalk.colorSpace = THREE.SRGBColorSpace;
  sidewalk.wrapS = sidewalk.wrapT = THREE.RepeatWrapping;
  sidewalk.repeat.set(8, 8);
  sidewalk.anisotropy = maxAnisotropy;

  // 7. Three Distinct Realistic Building Facades
  const facadeBrick = buildFacadeTexture('#8d5240', '#233042', '#ffd894', '#3b2e28', 6, 4, true, maxAnisotropy);
  const facadeGlass = buildFacadeTexture('#3e5268', '#1c2f47', '#f5dca4', '#263442', 8, 5, false, maxAnisotropy);
  const facadeLimestone = buildFacadeTexture('#c9bfa9', '#253549', '#ffe1a6', '#7d7567', 5, 4, true, maxAnisotropy);

  // 8. Soft Radial Contact Shadow
  const [shc, shctx] = makeCanvas(128);
  const grad = shctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.52)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.2)');
  grad.addColorStop(1, 'rgba(0,0,0,0.0)');
  shctx.fillStyle = grad;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shc);

  return {
    grass,
    courtyardStone,
    wallStone,
    crateWood,
    asphalt,
    sidewalk,
    facadeBrick,
    facadeGlass,
    facadeLimestone,
    contactShadow,
    dispose: () => {
      grass.dispose();
      courtyardStone.dispose();
      wallStone.dispose();
      crateWood.dispose();
      asphalt.dispose();
      sidewalk.dispose();
      facadeBrick.dispose();
      facadeGlass.dispose();
      facadeLimestone.dispose();
      contactShadow.dispose();
    },
  };
}

export function createSignSprite(text: string, accent = '#f59e0b'): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 128);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(24, 24, 464, 80, 12);
  ctx.fill();
  ctx.stroke();

  ctx.font = '700 42px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(text, 256, 65);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.8, 0.7, 1);
  sprite.renderOrder = 10;
  return sprite;
}

export function createStreakSprite(streak: number, name = '', accentOverride?: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 112;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 384, 112);

  const tierColor =
    accentOverride ??
    (streak >= 5
      ? '#ef4444'
      : streak >= 3
        ? '#f59e0b'
        : streak >= 1
          ? '#38bdf8'
          : '#64748b');

  if (name) {
    ctx.font = '700 26px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
    ctx.fillText(name.slice(0, 18), 194, 24);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(name.slice(0, 18), 192, 22);
  }

  const label = streak >= 1 ? `STREAK: ${streak}` : 'STREAK: 0';
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.strokeStyle = tierColor;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(56, 44, 272, 54, 12);
  ctx.fill();
  ctx.stroke();

  ctx.font = '800 32px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = streak >= 3 ? '#fef08a' : '#f8fafc';
  ctx.fillText(streak >= 3 ? `★ ${label} ★` : label, 192, 72);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.35, 0.68, 1);
  sprite.renderOrder = 11;
  return sprite;
}

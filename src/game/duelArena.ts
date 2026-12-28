import * as THREE from 'three';

export interface DuelAABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

/**
 * Isolated floating Duel Arena "room" located far from the sunlit City Lobby
 * so entering Duel mode teleports combatants into a dedicated symmetrical arena.
 */
export const DUEL_ROOM_CENTER = new THREE.Vector3(0, 0, -240);
export const DUEL_ROOM_HALF = 27.0;

export class DuelArenaRoom {
  public readonly group = new THREE.Group();
  public readonly colliders: DuelAABB[] = [];
  private readonly beacons: THREE.Mesh[] = [];
  private pulseTime = 0;

  constructor() {
    this.group.position.copy(DUEL_ROOM_CENTER);

    const floorMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.55,
      metalness: 0.25,
    });
    const innerTileMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.35,
      metalness: 0.45,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.42,
      metalness: 0.5,
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#d97706',
      emissiveIntensity: 0.6,
      roughness: 0.22,
      metalness: 0.8,
    });
    const cyanNeonMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 1.35,
      roughness: 0.15,
      metalness: 0.4,
    });
    const magentaNeonMat = new THREE.MeshStandardMaterial({
      color: '#e879f9',
      emissive: '#c026d3',
      emissiveIntensity: 1.15,
      roughness: 0.15,
      metalness: 0.4,
    });

    // Solid main arena platform
    const size = DUEL_ROOM_HALF * 2;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(size, 2.2, size), floorMat);
    deck.position.set(0, -1.1, 0);
    deck.receiveShadow = true;
    this.group.add(deck);

    // Lower floating monolith hull underneath for dramatic sky-island feel
    const hull = new THREE.Mesh(
      new THREE.CylinderGeometry(DUEL_ROOM_HALF * 0.92, DUEL_ROOM_HALF * 0.42, 10, 8),
      innerTileMat
    );
    hull.position.set(0, -7.2, 0);
    this.group.add(hull);

    // Checkered tactical arena lane inlays
    const laneCross1 = new THREE.Mesh(new THREE.PlaneGeometry(size - 4, 4.2), innerTileMat);
    laneCross1.rotation.x = -Math.PI / 2;
    laneCross1.position.y = 0.02;
    laneCross1.receiveShadow = true;
    this.group.add(laneCross1);

    const laneCross2 = new THREE.Mesh(new THREE.PlaneGeometry(4.2, size - 4), innerTileMat);
    laneCross2.rotation.x = -Math.PI / 2;
    laneCross2.position.y = 0.02;
    laneCross2.receiveShadow = true;
    this.group.add(laneCross2);

    // Center duel circle ring
    const centerRing = new THREE.Mesh(new THREE.RingGeometry(4.5, 5.2, 48), cyanNeonMat);
    centerRing.rotation.x = -Math.PI / 2;
    centerRing.position.y = 0.04;
    this.group.add(centerRing);

    const outerRing = new THREE.Mesh(new THREE.RingGeometry(15.2, 15.65, 64), goldTrimMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.03;
    this.group.add(outerRing);

    // Raised octagonal duel dais at dead center (low walkable accent visually)
    const centerPlate = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.65, 0.08, 24), innerTileMat);
    centerPlate.position.y = 0.02;
    centerPlate.receiveShadow = true;
    this.group.add(centerPlate);

    // Perimeter glowing containment walls
    const wallH = 2.8;
    const wallThick = 1.2;
    const rails: Array<[number, number, number, number]> = [
      [0, -DUEL_ROOM_HALF - wallThick * 0.5, size + wallThick * 2, wallThick],
      [0, DUEL_ROOM_HALF + wallThick * 0.5, size + wallThick * 2, wallThick],
      [-DUEL_ROOM_HALF - wallThick * 0.5, 0, wallThick, size],
      [DUEL_ROOM_HALF + wallThick * 0.5, 0, wallThick, size],
    ];
    for (const [rx, rz, rw, rd] of rails) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(rw, wallH, rd), wallMat);
      w.position.set(rx, wallH * 0.5, rz);
      w.castShadow = true;
      w.receiveShadow = true;
      this.group.add(w);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.05, 0.22, rd + 0.05), cyanNeonMat);
      strip.position.set(rx, wallH + 0.05, rz);
      this.group.add(strip);
      this.beacons.push(strip);
    }

    // 4 Symmetric Tactical Cover Pillars + Corner Beacon Towers
    const pillarOffsets: Array<[number, number]> = [
      [-10.5, -10.5],
      [10.5, -10.5],
      [-10.5, 10.5],
      [10.5, 10.5],
    ];
    for (const [px, pz] of pillarOffsets) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 4.4, 2.8), wallMat);
      pillar.position.set(px, 2.2, pz);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.group.add(pillar);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 3.2), goldTrimMat);
      cap.position.set(px, 4.5, pz);
      this.group.add(cap);

      const band = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.22, 2.96), magentaNeonMat);
      band.position.set(px, 1.35, pz);
      this.group.add(band);

      this.colliders.push({
        minX: DUEL_ROOM_CENTER.x + px - 1.4,
        maxX: DUEL_ROOM_CENTER.x + px + 1.4,
        minY: 0,
        maxY: 4.8,
        minZ: DUEL_ROOM_CENTER.z + pz - 1.4,
        maxZ: DUEL_ROOM_CENTER.z + pz + 1.4,
      });
    }

    // 4 Mid-wall Duel Cover Barriers
    const barrierSpecs: Array<[number, number, number, number]> = [
      [0, -17.5, 5.4, 1.3],
      [0, 17.5, 5.4, 1.3],
      [-17.5, 0, 1.3, 5.4],
      [17.5, 0, 1.3, 5.4],
    ];
    for (const [bx, bz, bw, bd] of barrierSpecs) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, 2.1, bd), innerTileMat);
      b.position.set(bx, 1.05, bz);
      b.castShadow = true;
      b.receiveShadow = true;
      this.group.add(b);

      const top = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.14, 0.16, bd + 0.14), cyanNeonMat);
      top.position.set(bx, 2.16, bz);
      this.group.add(top);

      this.colliders.push({
        minX: DUEL_ROOM_CENTER.x + bx - bw * 0.5,
        maxX: DUEL_ROOM_CENTER.x + bx + bw * 0.5,
        minY: 0,
        maxY: 2.3,
        minZ: DUEL_ROOM_CENTER.z + bz - bd * 0.5,
        maxZ: DUEL_ROOM_CENTER.z + bz + bd * 0.5,
      });
    }

    // 4 Tall Corner Stadium Floodlight Pylons
    const corners: Array<[number, number]> = [
      [-DUEL_ROOM_HALF, -DUEL_ROOM_HALF],
      [DUEL_ROOM_HALF, -DUEL_ROOM_HALF],
      [-DUEL_ROOM_HALF, DUEL_ROOM_HALF],
      [DUEL_ROOM_HALF, DUEL_ROOM_HALF],
    ];
    for (const [cx, cz] of corners) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(2.2, 16, 2.2), innerTileMat);
      tower.position.set(cx, 8, cz);
      this.group.add(tower);

      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), cx * cz > 0 ? cyanNeonMat : goldTrimMat);
      orb.position.set(cx, 17.5, cz);
      this.group.add(orb);
      this.beacons.push(orb);
    }

    // Overhead dramatic sky halo ring framing the Duel Room
    const halo = new THREE.Mesh(new THREE.TorusGeometry(DUEL_ROOM_HALF * 0.85, 0.35, 10, 48), goldTrimMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 18.5, 0);
    this.group.add(halo);
    this.beacons.push(halo);

    // Local Arena Lighting
    const arenaLight = new THREE.PointLight('#38bdf8', 2.4, 80, 1.4);
    arenaLight.position.set(0, 14, 0);
    this.group.add(arenaLight);

    const warmRim = new THREE.PointLight('#f59e0b', 1.6, 70, 1.5);
    warmRim.position.set(16, 8, -16);
    this.group.add(warmRim);

    const coolRim = new THREE.PointLight('#c084fc', 1.6, 70, 1.5);
    coolRim.position.set(-16, 8, 16);
    this.group.add(coolRim);

    // Hidden when players are in the City Lobby
    this.group.visible = false;
  }

  public setActive(active: boolean): void {
    this.group.visible = active;
  }

  public update(dt: number): void {
    if (!this.group.visible) return;
    this.pulseTime += dt;
    for (let i = 0; i < this.beacons.length; i++) {
      const m = this.beacons[i];
      if (i >= 4 && i < 8) {
        m.rotation.y += dt * 1.4;
        m.position.y = 17.5 + Math.sin(this.pulseTime * 2.5 + i) * 0.45;
      } else if (i === this.beacons.length - 1) {
        m.rotation.z += dt * 0.08;
      }
    }
  }

  /**
   * Returns 10 evenly spaced spawn positions around the Duel Arena ring
   * (slot 0 for the player, slots 1..9 for the 9 FFA bots).
   */
  public getSpawnPositions(): Array<{ pos: THREE.Vector3; yaw: number }> {
    const out: Array<{ pos: THREE.Vector3; yaw: number }> = [];
    const count = 10;
    const radius = 15.4;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const x = DUEL_ROOM_CENTER.x + Math.sin(angle) * radius;
      const z = DUEL_ROOM_CENTER.z + Math.cos(angle) * radius;
      const yaw = Math.atan2(x - DUEL_ROOM_CENTER.x, z - DUEL_ROOM_CENTER.z);
      out.push({ pos: new THREE.Vector3(x, 0, z), yaw });
    }
    return out;
  }
}

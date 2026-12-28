import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { sound } from './audio';
import { BattleRoyaleArena, GunEmplacements } from './battleRoyale';
import { CityEnvironment } from './city';
import {
  ABILITIES,
  AbilityId,
  BOT_ARMOR_HEALTH,
  BOT_ATTACK_RANGE,
  BOT_MAX_HEALTH,
  CHARACTERS,
  CHEST_DEFS,
  CRATE_DROP_CHANCE,
  CUSTOM_CHAR_NAME,
  CharacterDef,
  DIFFICULTIES,
  DUPLICATE_REFUND,
  DifficultyConfig,
  DifficultyId,
  GAME_MODES,
  GameModeId,
  HEAL_HP_COST,
  InventoryEntry,
  KILLS_PER_STORM,
  KNIFE_TYPES,
  MAX_COINS,
  MAX_MEDKITS,
  MEDKIT_COST,
  MEDKIT_DROP_CHANCE,
  MEDKIT_HEAL_AMOUNT,
  PLAYER_DASH_SPEED,
  PLAYER_DASH_TIME,
  PLAYER_EYE_HEIGHT,
  PLAYER_GRAVITY,
  PLAYER_JUMP_VELOCITY,
  PLAYER_MAX_HEALTH,
  PLAYER_RADIUS,
  PLAYER_SLIDE_COOLDOWN,
  PLAYER_SLIDE_SPEED,
  PLAYER_SLIDE_TIME,
  PLAYER_SPEED,
  PLAYER_THROW_COOLDOWN,
  RARITY_COLORS,
  RARITY_NAMES,
  SKILL_MAX_USES,
  SKILL_ROLL_COST,
  SKINS,
  STORM_DAMAGE,
  STORM_RADIUS,
  SaveData,
  TRAINER_LINES,
  abilityForRarity,
  applyPlayerDamageUpgrade,
  computeChestPullOdds,
  evaluateAutoRepair,
  getArmorMax,
  getArmorRepairCost,
  getArmorUpgradeCost,
  getBulkUpgradeCost,
  getCharacter,
  getDamageUpgradeCost,
  getDuplicateKnifeRefund,
  getGunUpgradeCost,
  getWaveClearBonus,
  getWaveKillReward,
  knifeName,
  loadSave,
  normalizeCustomCharacter,
  persistSave,
  pickEnemySkin,
  randomCharacter,
  rollChestDrop,
  rollRandomAbility,
  rollRarity,
  sameKnife,
} from './gameData';
import { DUEL_ROOM_CENTER, DUEL_ROOM_HALF, DuelArenaRoom } from './duelArena';
import { createKnifeVisual, createPedestal, RobloxRig3D } from './models';
import { createProceduralTextures, createSignSprite, createStreakSprite, TexturePack } from './textures';
import type { AdminCommand } from './multiplayer';

export interface HudSnapshot {
  health: number;
  maxHealth: number;
  armorHp: number;
  armorMax: number;
  armorLevel: number;
  damageLevel: number;
  gunLevel: number;
  gunsAlive: number;
  gunsTotal: number;
  gunsRepairCost: number;
  coins: number;
  inWave: boolean;
  battleActive: boolean;
  waveNumber: number;
  waveKillReward: number;
  nextWaveIn: number;
  difficulty: DifficultyId | null;
  gameMode: GameModeId | null;
  inDuelRoom: boolean;
  duelStreak: number;
  duelFriendName: string;
  botsLeft: number;
  enemiesKilled: number;
  enemiesTarget: number;
  stormCharges: number;
  killProgress: number;
  killsPerStorm: number;
  equippedAbility: AbilityId | '';
  abilityUsesLeft: number;
  abilityMaxUses: number;
  abilityCooldown: number;
  slideCooldown: number;
  promptText: string;
  statusText: string;
  warningText: string;
  toastText: string;
  toastColor: string;
  dialogueSpeaker: string;
  dialogueText: string;
  bannerText: string;
  shadeColor: string;
  menuOpen: boolean;
  menuTitle: string;
  lockerOpen: boolean;
  lockerInfo: string;
  shopOpen: boolean;
  shopMessage: string;
  adminOpen: boolean;
  adminMessage: string;
  adminAuthorized: boolean;
  isSuperAdmin: boolean;
  adminPermissions: AdminCommand[];
  pointerLocked: boolean;
  hitMarker: number;
  muted: boolean;
  medkits: number;
  armorNeedsRepair: boolean;
  turretsNeedRepair: boolean;
  totalRepairCostR: number;
  skillCutscene: {
    id: AbilityId;
    name: string;
    subtitle: string;
    color: string;
    accent: string;
    progress: number;
    duration: number;
    isPreview: boolean;
  } | null;
  lastUnboxedKnife: {
    entry: InventoryEntry;
    chestRarity: number;
    rolledRarity: number;
    pityTriggered: 'none' | 'epic' | 'legendary' | 'mythic';
    rarityPct: number;
    oneInRarity: string;
    exactItemPct: number;
    oneInExactItem: string;
    extraLines: string[];
    showCutscene: boolean;
    timestamp: number;
  } | null;
  lastRolledSkill: {
    rolledId: AbilityId;
    timestamp: number;
  } | null;
  save: SaveData;
}

interface AABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

interface BotEntity {
  id: number;
  name: string;
  group: THREE.Group;
  rig: RobloxRig3D;
  health: number;
  maxHealth: number;
  armor: number;
  armored: boolean;
  speed: number;
  damage: number;
  attackCooldown: number;
  attackTimer: number;
  dead: boolean;
  deathScale: number;
  hitFlash: number;
  streak: number;
  streakSprite: THREE.Sprite | null;
  spawnSlot?: number;
}

interface KnifeEntity {
  mesh: THREE.Group;
  visual: THREE.Group;
  vel: THREE.Vector3;
  gravityScale: number;
  spin: number;
  damage: number;
  stuck: boolean;
  life: number;
  attachedBot: BotEntity | null;
  localOffset: THREE.Vector3;
}

interface SmokeEntity {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  radius: number;
  remaining: number;
  active: boolean;
  followPlayer: boolean;
  pos: THREE.Vector3;
  dps?: number;
  tickAcc?: number;
  baseOpacity?: number;
}

interface StormRingEntity {
  group: THREE.Group;
  elapsed: number;
  duration: number;
}

interface MedkitEntity {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  life: number;
  bobPhase: number;
}

interface SkillCutsceneState {
  id: AbilityId;
  name: string;
  subtitle: string;
  color: string;
  accent: string;
  elapsed: number;
  duration: number;
  fovBoost: number;
  rollAmt: number;
  isPreview: boolean;
}

interface NpcZone {
  pos: THREE.Vector3;
  kind: 'crates' | 'talk' | 'gun';
  prompt: string;
  gunIndex?: number;
  speaker?: string;
  lines?: string[];
  cityZone?: { hidden?: boolean };
}

const ARENA_HALF = 62.0;
const START_POS = new THREE.Vector3(0, 0, 12);
const MOUSE_SENS = 0.0028;

// Pre-allocated scratch math helpers (zero GC inside tick)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function detectSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  if (!gl) return true;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createSafeRenderer(): THREE.WebGLRenderer {
  try {
    return new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    });
  } catch {
    return new THREE.WebGLRenderer({
      antialias: false,
      precision: 'mediump',
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    });
  }
}

export class KnifeArenaEngine {
  private readonly container: HTMLElement;
  private readonly onSnapshot: (snap: HudSnapshot) => void;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly textures: TexturePack;

  // Scene groups
  private readonly wavesGroup = new THREE.Group();
  private readonly remoteGroup = new THREE.Group();
  private readonly handGroup = new THREE.Group();
  private viewmodelMesh: THREE.Group | null = null;
  private showcaseRig: RobloxRig3D;
  private city: CityEnvironment | null = null;
  private brArena: BattleRoyaleArena | null = null;
  private duelArena: DuelArenaRoom | null = null;
  private guns: GunEmplacements | null = null;
  private dustPoints: THREE.Points | null = null;
  private readonly remotePlayers = new Map<
    string,
    {
      group: THREE.Group;
      rig: RobloxRig3D;
      label: THREE.Sprite;
      characterName: string;
      labelText: string;
      targetPos: THREE.Vector3;
      targetYaw: number;
    }
  >();

  // Colliders & NPCs
  private readonly colliders: AABB[] = [];
  private readonly npcs: NpcZone[] = [];

  // Entities
  private nextBotId = 1;
  private bots: BotEntity[] = [];
  private knives: KnifeEntity[] = [];
  private smokes: SmokeEntity[] = [];
  private stormRings: StormRingEntity[] = [];
  private medkitsWorld: MedkitEntity[] = [];
  private skillCutscene: SkillCutsceneState | null = null;

  // Saved state
  private save: SaveData;

  // Player state
  private playerPos = START_POS.clone();
  private playerVel = new THREE.Vector3();
  private playerYaw = 0;
  private playerPitch = 0;
  private playerOnGround = true;
  private playerHealth = PLAYER_MAX_HEALTH;
  private slideTimer = 0;
  private slideCd = 0;
  private slideDir = new THREE.Vector3();
  private dashTimer = 0;
  private dashDir = new THREE.Vector3();
  private throwCd = 0;
  private viewmodelRecoil = 0;
  private bobTime = 0;

  // Wave & ability state
  private worldTime = 1.0;
  private inWave = false;
  private battleActive = false; // stays true between waves; only clears when player is defeated/lobby
  private waveNumber = 0;
  private nextWaveTimer = 0;
  private shakeTimer = 0;
  private currentDiff: DifficultyId | null = null;
  private gameMode: GameModeId | null = null;
  private inDuelRoom = false;
  private duelFriendName = '';
  private duelStreak = 0;
  private duelRespawnQueue: Array<{ timer: number; slot?: number }> = [];
  private diffSettings: DifficultyConfig = DIFFICULTIES.Normal;
  private toSpawn = 0;
  private enemiesKilled = 0;
  private enemiesTarget = 0;
  private spawnAcc = 0;
  private stormCharges = 0;
  private killProgress = 0;
  private abilityCd = 0;
  private cutscene = false;
  private asuraTimers: number[] = [];
  private asuraActiveLeft = 0;
  private asuraRunning = false;

  // UI/HUD state
  private menuOpen = false;
  private menuTitle = 'Pick one of the 4 modes to jump into battle';
  private lockerOpen = false;
  private lockerInfo = 'Open a crate to unlock knives, skins, abilities, and characters.';
  private lastUnboxedKnife: HudSnapshot['lastUnboxedKnife'] = null;
  private lastRolledSkill: HudSnapshot['lastRolledSkill'] = null;
  private shopOpen = false;
  private shopMessage = 'Spend coins to upgrade Armor & Damage (Lv.1 → ∞) or repair & heal.';
  private adminOpen = false;
  private adminMessage = 'Owner Admin Access verified — grant coins, crates, skins, skills & admins.';
  private adminAuthorized = false;
  private isSuperAdmin = false;
  private adminPermissions: AdminCommand[] = [];
  private externalModalOpen = false;
  private statusText = '';
  private statusTimer = 0;
  private warningText = '';
  private warningTimer = 0;
  private toastText = '';
  private toastColor = '#ffffff';
  private toastTimer = 0;
  private dialogueSpeaker = '';
  private dialogueText = '';
  private dialogueTimer = 0;
  private bannerText = '';
  private shadeColor = 'rgba(0,0,0,0)';
  private hitMarker = 0;
  private damageFlash = 0;

  // Input state
  private readonly keys = new Set<string>();
  private pointerLocked = false;
  private isDragging = false;
  private dragMoved = false;
  private activeDragPointerId: number | null = null;
  private activeDragIsTouch = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchJumpQueued = false;
  private touchSlideQueued = false;

  // Loop
  private frameId = 0;
  private lastTime = 0;
  private disposed = false;
  private contextLost = false;
  private lastSnapshotTime = 0;

  constructor(container: HTMLElement, onSnapshot: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.save = loadSave();

    this.renderer = createSafeRenderer();
    this.isSoftwareGl = detectSoftwareRenderer(this.renderer.getContext());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#8cb4dc');
    this.scene.fog = new THREE.FogExp2('#9ebee0', 0.0046);

    // Zero-dependency studio PMREM reflections so metallic & Fade blades gleam on every device
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    } catch {
      // Fallback to direct hemisphere + sun + rim lights
    }

    this.camera = new THREE.PerspectiveCamera(
      75,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      340
    );
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // First-person viewmodel mount
    this.handGroup.position.set(0.32, -0.28, -0.52);
    this.camera.add(this.handGroup);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.showcaseRig = new RobloxRig3D(this.textures.contactShadow);

    this.buildLighting();
    this.buildWorld();
    this.scene.add(this.wavesGroup);

    this.refreshViewmodel();
    this.refreshShowcase();
    this.resetPlayer();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitSnapshot(true);

    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private buildLighting(): void {
    const hemi = new THREE.HemisphereLight('#d4e7ff', '#6b6a64', 0.9);
    hemi.position.set(0, 50, 0);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#ffe8bd', 1.75);
    sun.position.set(34, 48, 28);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 140;
    const d = 52;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight('#93c5fd', 0.55);
    rim.position.set(-28, 18, -32);
    this.scene.add(rim);

    // Realistic atmospheric gradient sky dome with warm horizon & sun halo
    const skyGeo = new THREE.SphereGeometry(260, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#2563a8') },
        midColor: { value: new THREE.Color('#8ec2ee') },
        horizonColor: { value: new THREE.Color('#eef2f6') },
        sunDir: { value: new THREE.Vector3(34, 48, 28).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
          col = mix(col, topColor, smoothstep(0.28, 0.85, h));
          float sunDot = max(dot(dir, sunDir), 0.0);
          col += vec3(1.0, 0.9, 0.68) * pow(sunDot, 22.0) * 0.42;
          col += vec3(1.0, 0.98, 0.92) * smoothstep(0.996, 0.9992, sunDot) * 1.1;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Subtle sunlit floating dust motes across the city
    const dustCount = this.isSoftwareGl ? 70 : 180;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 115;
      dustPos[i * 3 + 1] = 0.8 + Math.random() * 14;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 115;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: '#fff6db',
      size: 0.22,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.scene.add(this.dustPoints);
  }

  private buildWorld(): void {
    this.scene.add(this.remoteGroup);
    // Distant skyline silhouettes framing the city horizon for greater depth & realism
    const skylineMat = new THREE.MeshBasicMaterial({ color: '#6b85a3' });
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const dist = 132 + (i % 3) * 18;
      const w = 14 + ((i * 7) % 16);
      const h = 34 + ((i * 19) % 52);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), skylineMat);
      tower.position.set(Math.cos(ang) * dist, h * 0.5 - 1, Math.sin(ang) * dist);
      this.scene.add(tower);
    }

    // Full realistic 3D city with streets, buildings, vehicles, fountain, and 26 Roblox-build NPCs
    this.city = new CityEnvironment(this.textures);
    this.scene.add(this.city.group);
    for (const c of this.city.colliders) {
      this.colliders.push(c);
    }
    for (const z of this.city.npcZones) {
      this.npcs.push({
        pos: z.pos,
        kind: 'talk',
        prompt: z.prompt,
        speaker: z.name,
        lines: z.lines,
        cityZone: z,
      });
    }

    // Character Showcase Pedestal (-14, 0, -4) — solid collider
    const pedPos = new THREE.Vector3(-14, 0, -4);
    this.scene.add(createPedestal(pedPos));
    this.showcaseRig.root.position.set(pedPos.x, 0.4, pedPos.z);
    this.scene.add(this.showcaseRig.root);
    this.colliders.push({
      minX: pedPos.x - 1.15,
      maxX: pedPos.x + 1.15,
      minY: 0,
      maxY: 2.35,
      minZ: pedPos.z - 1.15,
      maxZ: pedPos.z + 1.15,
    });
    const pedSign = createSignSprite('YOUR CHARACTER', '#a78bfa');
    pedSign.position.set(pedPos.x, 3.0, pedPos.z);
    this.scene.add(pedSign);

    // Underground Battle Royale Reinforcement Arena (rises out of ground when enemies attack)
    this.brArena = new BattleRoyaleArena();
    this.scene.add(this.brArena.groundCrackGroup);
    this.scene.add(this.brArena.group);

    // Separate Floating Duel Arena Room (isolated at z = -240)
    this.duelArena = new DuelArenaRoom();
    this.scene.add(this.duelArena.group);

    // 6 Automated Defense Gun Emplacements across the map (infinitely upgradable)
    this.guns = new GunEmplacements(this.save.gunLevel);
    this.scene.add(this.guns.group);
    for (const c of this.guns.colliders) {
      this.colliders.push(c);
    }
    this.guns.interactPositions.forEach((gp, idx) => {
      this.npcs.push({
        pos: gp,
        kind: 'gun',
        gunIndex: idx,
        prompt: 'Press E / B to upgrade Defense Guns',
      });
    });
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  };

  private handleContextRestored = (): void => {
    if (this.disposed) return;
    this.contextLost = false;
    this.lastTime = performance.now();
    this.scheduleNextFrame();
  };

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitSnapshot(true);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    sound.unlock();

    if (code === 'KeyP') {
      if (this.menuOpen) {
        this.closeMenu();
      } else if (!this.cutscene) {
        this.openMenu('Choose a mode — endless waves will enter the city');
      }
      return;
    }

    if (code === 'KeyU') {
      if (this.shopOpen) {
        this.closeShop();
      } else if (!this.cutscene) {
        this.openShop();
      }
      return;
    }

    if (code === 'KeyG') {
      if (this.adminOpen) {
        this.closeAdmin();
      } else if (!this.adminAuthorized) {
        this.showToast('Admin Access is locked to the owner and granted admins.', '#f87171');
      } else if (!this.cutscene) {
        this.openAdmin();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyM') {
      if (this.adminOpen) {
        this.closeAdmin();
      } else if (this.shopOpen) {
        this.closeShop();
      } else if (this.lockerOpen) {
        this.closeLocker();
      } else if (this.menuOpen) {
        this.closeMenu();
      } else if (!this.cutscene) {
        this.openMenu('Paused — press P or choose a mode');
      }
      return;
    }

    if (this.isMenusOpen() || this.cutscene) return;

    this.keys.add(code);

    if (e.repeat) return;
    if (code === 'KeyF') {
      this.useStorm();
    } else if (code === 'KeyQ') {
      this.useAbility();
    } else if (code === 'KeyR') {
      this.repairAllWithR();
    } else if (code === 'KeyH') {
      this.useMedkit();
    } else if (code === 'KeyE' || code === 'KeyB') {
      this.interact();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.isMenusOpen() || this.cutscene) return;
    if (e.pointerType !== 'touch' && e.button !== 0) return;
    sound.unlock();
    if (this.pointerLocked) {
      this.throwKnife();
      return;
    }
    const isTouch = e.pointerType === 'touch';
    if (!isTouch) {
      // Attempt pointer lock for true FPS aim on desktop mouse, while supporting drag-to-look fallback
      try {
        this.renderer.domElement.requestPointerLock?.();
      } catch {
        // Fallback drag aim handles iframe restrictions
      }
    }
    if (this.activeDragPointerId !== null) return;
    this.isDragging = true;
    this.activeDragPointerId = e.pointerId;
    this.activeDragIsTouch = isTouch;
    this.dragMoved = false;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.isMenusOpen() || this.cutscene) return;
    if (this.pointerLocked) {
      this.playerYaw -= e.movementX * MOUSE_SENS;
      this.playerPitch = THREE.MathUtils.clamp(this.playerPitch - e.movementY * MOUSE_SENS, -1.32, 1.32);
    } else if (this.isDragging && this.activeDragPointerId === e.pointerId) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      const tapSlop = this.activeDragIsTouch ? 8 : 2;
      if (Math.abs(dx) + Math.abs(dy) > tapSlop) this.dragMoved = true;
      const sens = this.activeDragIsTouch ? MOUSE_SENS * 2.1 : MOUSE_SENS * 1.45;
      this.playerYaw -= dx * sens;
      this.playerPitch = THREE.MathUtils.clamp(this.playerPitch - dy * sens, -1.32, 1.32);
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.activeDragPointerId !== null && e.pointerId !== this.activeDragPointerId) return;
    if (this.isDragging && !this.dragMoved && !this.isMenusOpen() && !this.cutscene) {
      this.throwKnife();
    }
    this.isDragging = false;
    this.activeDragPointerId = null;
    this.activeDragIsTouch = false;
  };

  private isMenusOpen(): boolean {
    return this.menuOpen || this.lockerOpen || this.shopOpen || this.adminOpen || this.externalModalOpen;
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    this.frameId = requestAnimationFrame(this.tick);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync || gl.isContextLost()) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed || this.contextLost || gl.isContextLost()) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed || this.contextLost) return;
    const now = performance.now();
    const rawDelta = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDelta));

    this.showcaseRig.root.rotation.y += dt * 0.6;
    if (this.viewmodelMesh && typeof this.viewmodelMesh.userData.fxUpdate === 'function') {
      (this.viewmodelMesh.userData.fxUpdate as (t: number) => void)(now / 1000);
    }
    if (this.dustPoints) {
      this.dustPoints.rotation.y += dt * 0.015;
    }
    this.animateRemotePlayers(dt);
    if (this.city && !this.isMenusOpen()) {
      // Civilians stay strictly hidden for the entire battleActive session (even between waves!)
      this.city.update(dt * (this.cutscene ? 0.1 : 1), this.battleActive);
    }
    if (this.brArena) {
      this.brArena.update(dt, this.battleActive && !this.inDuelRoom);
    }
    if (this.duelArena) {
      this.duelArena.update(dt);
    }
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    // UI message timers
    if (this.statusTimer > 0) {
      this.statusTimer -= dt;
      if (this.statusTimer <= 0) this.statusText = '';
    }
    if (this.warningTimer > 0) {
      this.warningTimer -= dt;
      if (this.warningTimer <= 0) this.warningText = '';
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = '';
    }
    if (this.dialogueTimer > 0) {
      this.dialogueTimer -= dt;
      if (this.dialogueTimer <= 0) this.dialogueText = '';
    }
    if (this.hitMarker > 0) {
      this.hitMarker = Math.max(0, this.hitMarker - dt * 5);
    }
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 3.5);
    }

    if (!this.isMenusOpen()) {
      this.abilityCd = Math.max(0, this.abilityCd - dt);
      this.slideCd = Math.max(0, this.slideCd - dt);

      if (this.nextWaveTimer > 0 && this.currentDiff) {
        this.nextWaveTimer = Math.max(0, this.nextWaveTimer - dt);
        if (this.nextWaveTimer <= 0) {
          this.deployWave(this.currentDiff, this.waveNumber + 1);
        }
      }

      if (this.asuraRunning && !this.cutscene && this.inWave) {
        this.asuraActiveLeft -= dt;
        if (this.asuraActiveLeft <= 0) {
          this.asuraRunning = false;
          this.bannerText = '';
          this.shadeColor = 'rgba(0,0,0,0)';
          this.worldTime = 1.0;
        } else {
          this.bannerText = `ASURA  ${this.asuraActiveLeft.toFixed(1)}s`;
        }
      }

      if (this.skillCutscene) {
        this.skillCutscene.elapsed += dt;
        if (this.skillCutscene.id === 'asura') {
          const p = this.skillCutscene.elapsed / this.skillCutscene.duration;
          this.skillCutscene.subtitle =
            p < 0.33 ? 'UNSHEATHE THE BLADE' : p < 0.68 ? 'BIND THE WRIST TIGHT' : 'TIME SHATTERS';
        }
        if (this.skillCutscene.elapsed >= this.skillCutscene.duration) {
          const wasAsuraPreview = this.skillCutscene.isPreview;
          const endedId = this.skillCutscene.id;
          this.skillCutscene = null;
          if (!this.asuraRunning) {
            this.worldTime = 1.0;
            this.shadeColor = 'rgba(0,0,0,0)';
          }
          if (endedId === 'asura' && !wasAsuraPreview && this.cutscene) {
            // Asura cutscene finishes via its timer; safety sync here
          }
          this.emitSnapshot(true);
        }
      }

      if (!this.cutscene) {
        this.updatePlayer(dt);
        if (this.inWave && this.toSpawn > 0) {
          this.spawnAcc += dt * this.worldTime;
          if (this.spawnAcc >= this.diffSettings.interval) {
            this.spawnAcc = 0;
            this.spawnBatch();
          }
        }
        // Respawn defeated bots in Duel (9 bots + 1 you) and Blitz FFA modes
        if (this.inWave && (this.gameMode === 'duel' || this.gameMode === 'blitz') && this.duelRespawnQueue.length > 0) {
          for (let i = this.duelRespawnQueue.length - 1; i >= 0; i--) {
            this.duelRespawnQueue[i].timer -= dt;
            if (this.duelRespawnQueue[i].timer <= 0) {
              const req = this.duelRespawnQueue.splice(i, 1)[0];
              if (this.gameMode === 'duel' && this.duelArena) {
                const spawns = this.duelArena.getSpawnPositions();
                const slot = req.slot ?? (1 + Math.floor(Math.random() * 9));
                const sp = spawns[slot % spawns.length];
                this.spawnBot({ pos: sp.pos, yaw: sp.yaw, slot });
              } else {
                this.spawnBot();
              }
            }
          }
        }
        this.updateBots(dt);
        if (this.guns) {
          this.guns.update(dt, this.inWave, this.save.gunLevel, this.camera.position, this.bots, (target, dmg) => {
            const bot = target as BotEntity;
            if (!bot.dead) {
              this.damageBot(bot, dmg);
            }
          });
        }
        this.updateKnives(dt);
        this.updateSmokes(dt);
        this.updateStormRings(dt);
        this.updateMedkits(dt);
      }
    }

    this.syncCamera(dt);
    this.renderer.render(this.scene, this.camera);

    if (now - this.lastSnapshotTime >= 65) {
      this.emitSnapshot(false);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.scheduleNextFrame();
    }
  };

  private updatePlayer(dt: number): void {
    this.throwCd = Math.max(0, this.throwCd - dt);

    const keyZ = (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0);
    const keyX = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const moveZ = THREE.MathUtils.clamp(keyZ + this.touchMoveY, -1, 1);
    const moveX = THREE.MathUtils.clamp(keyX + this.touchMoveX, -1, 1);

    _forward.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    _right.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
    _v1.set(0, 0, 0).addScaledVector(_forward, -moveZ).addScaledVector(_right, moveX);
    if (_v1.lengthSq() > 1) _v1.normalize();

    if (!this.playerOnGround) {
      this.playerVel.y -= PLAYER_GRAVITY * dt;
      this.touchJumpQueued = false;
    } else if (this.keys.has('Space') || this.touchJumpQueued) {
      this.playerVel.y = PLAYER_JUMP_VELOCITY;
      this.playerOnGround = false;
      this.touchJumpQueued = false;
    }

    if (
      this.playerOnGround &&
      (this.keys.has('KeyC') || this.touchSlideQueued) &&
      this.slideTimer <= 0 &&
      this.slideCd <= 0 &&
      this.dashTimer <= 0
    ) {
      this.slideTimer = PLAYER_SLIDE_TIME;
      this.slideCd = PLAYER_SLIDE_COOLDOWN;
      this.slideDir.copy(_v1.lengthSq() > 0.1 ? _v1 : _forward);
    }
    this.touchSlideQueued = false;

    let vx = 0;
    let vz = 0;
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      vx = this.dashDir.x * PLAYER_DASH_SPEED;
      vz = this.dashDir.z * PLAYER_DASH_SPEED;
    } else if (this.slideTimer > 0) {
      this.slideTimer -= dt;
      vx = this.slideDir.x * PLAYER_SLIDE_SPEED;
      vz = this.slideDir.z * PLAYER_SLIDE_SPEED;
    } else {
      vx = _v1.x * PLAYER_SPEED;
      vz = _v1.z * PLAYER_SPEED;
    }

    const stepDist = Math.hypot(vx * dt, vz * dt);
    const substeps = Math.max(1, Math.min(8, Math.ceil(stepDist / 0.22)));
    const subDt = dt / substeps;
    for (let s = 0; s < substeps; s++) {
      this.playerPos.x += vx * subDt;
      this.playerPos.z += vz * subDt;
      this.resolveHorizontalCollisions(this.playerPos, PLAYER_RADIUS);
    }

    this.playerPos.y += this.playerVel.y * dt;
    if (this.playerPos.y <= 0) {
      this.playerPos.y = 0;
      this.playerVel.y = 0;
      this.playerOnGround = true;
    }

    // Gentle viewmodel bob
    const hSpeed = Math.hypot(vx, vz);
    if (this.playerOnGround && hSpeed > 0.5 && this.slideTimer <= 0) {
      this.bobTime += dt * hSpeed * 1.4;
    }
  }

  private resolveHorizontalCollisions(pos: THREE.Vector3, radius: number): void {
    if (this.inDuelRoom) {
      const cx = DUEL_ROOM_CENTER.x;
      const cz = DUEL_ROOM_CENTER.z;
      pos.x = THREE.MathUtils.clamp(pos.x, cx - DUEL_ROOM_HALF + radius, cx + DUEL_ROOM_HALF - radius);
      pos.z = THREE.MathUtils.clamp(pos.z, cz - DUEL_ROOM_HALF + radius, cz + DUEL_ROOM_HALF - radius);
      if (this.duelArena) {
        this.resolveBoxList(pos, radius, this.duelArena.colliders);
      }
      if (pos === this.playerPos) {
        for (const b of this.bots) {
          if (b.dead) continue;
          const minDist = radius + 0.48;
          const dx = pos.x - b.group.position.x;
          const dz = pos.z - b.group.position.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < minDist * minDist && dSq > 0.00001) {
            const d = Math.sqrt(dSq);
            const push = minDist - d;
            pos.x += (dx / d) * push;
            pos.z += (dz / d) * push;
          }
        }
      }
      return;
    }

    pos.x = THREE.MathUtils.clamp(pos.x, -ARENA_HALF + radius, ARENA_HALF - radius);
    pos.z = THREE.MathUtils.clamp(pos.z, -ARENA_HALF + radius, ARENA_HALF - radius);

    this.resolveBoxList(pos, radius, this.colliders);
    if (this.brArena) {
      this.resolveBoxList(pos, radius, this.brArena.getActiveColliders());
    }
    if (this.city) {
      this.resolveBoxList(pos, radius, this.city.dynamicColliders);
      const actors = this.city.getSolidCitizens();
      for (const a of actors) {
        const minDist = radius + a.radius;
        const dx = pos.x - a.x;
        const dz = pos.z - a.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist * minDist && dSq > 0.00001) {
          const d = Math.sqrt(dSq);
          const push = minDist - d;
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
        }
      }
    }
    // Keep player from passing through live enemy bots
    if (pos === this.playerPos) {
      for (const b of this.bots) {
        if (b.dead) continue;
        const minDist = radius + 0.48;
        const dx = pos.x - b.group.position.x;
        const dz = pos.z - b.group.position.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist * minDist && dSq > 0.00001) {
          const d = Math.sqrt(dSq);
          const push = minDist - d;
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
        }
      }
    }
  }

  private resolveBoxList(pos: THREE.Vector3, radius: number, boxes: AABB[]): void {
    for (const c of boxes) {
      if (pos.y + 1.8 < c.minY || pos.y > c.maxY) continue;
      const closestX = THREE.MathUtils.clamp(pos.x, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, c.minZ, c.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          // Inside box edge fallback
          const dl = Math.abs(pos.x - c.minX);
          const dr = Math.abs(c.maxX - pos.x);
          const dt = Math.abs(pos.z - c.minZ);
          const db = Math.abs(c.maxZ - pos.z);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) pos.x = c.minX - radius;
          else if (m === dr) pos.x = c.maxX + radius;
          else if (m === dt) pos.z = c.minZ - radius;
          else pos.z = c.maxZ + radius;
        }
      }
    }
  }

  private syncCamera(dt: number): void {
    const slideOffset = this.slideTimer > 0 ? -0.58 : 0;
    const targetEye = PLAYER_EYE_HEIGHT + slideOffset;
    const curY = this.camera.position.y;
    const desiredY = this.playerPos.y + targetEye;
    const shakeAmp = this.shakeTimer > 0 ? Math.min(0.28, this.shakeTimer * 0.14) : 0;
    const sx = shakeAmp > 0 ? (Math.random() - 0.5) * shakeAmp : 0;
    const sy = shakeAmp > 0 ? (Math.random() - 0.5) * shakeAmp : 0;
    this.camera.position.set(
      this.playerPos.x + sx,
      (Math.abs(curY - desiredY) > 1.5 ? desiredY : THREE.MathUtils.damp(curY, desiredY, 14, dt)) + sy,
      this.playerPos.z
    );
    const cutRoll = this.skillCutscene
      ? Math.sin((this.skillCutscene.elapsed / this.skillCutscene.duration) * Math.PI) * this.skillCutscene.rollAmt
      : 0;
    this.camera.rotation.set(this.playerPitch, this.playerYaw, (this.slideTimer > 0 ? 0.06 : 0) + cutRoll);

    // Dynamic FOV punch during dash/slide/skill cutscenes
    const cutFov = this.skillCutscene
      ? Math.sin((this.skillCutscene.elapsed / this.skillCutscene.duration) * Math.PI) * this.skillCutscene.fovBoost
      : 0;
    const targetFov = (this.dashTimer > 0 ? 86 : this.slideTimer > 0 ? 81 : 75) + cutFov;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 14, dt);
      this.camera.updateProjectionMatrix();
    }

    // Viewmodel recoil & walk sway — angled so curved Karambit claw & dripping blade shine clearly
    this.viewmodelRecoil = Math.max(0, this.viewmodelRecoil - dt * 3.8);
    const swayX = Math.cos(this.bobTime * 0.5) * 0.012;
    const swayY = Math.abs(Math.sin(this.bobTime)) * 0.016;
    this.handGroup.position.set(0.28 + swayX, -0.22 - swayY, -0.46 + this.viewmodelRecoil * 0.14);
    this.handGroup.rotation.set(-0.08 - this.viewmodelRecoil * 0.85, 0.42, -0.06);
  }

  private throwKnife(): void {
    const t = KNIFE_TYPES[this.save.equippedKnife.type] ?? KNIFE_TYPES[0];
    const s = SKINS[this.save.equippedKnife.skin] ?? SKINS[0];
    if (this.throwCd > 0) return;
    this.throwCd = PLAYER_THROW_COOLDOWN;
    this.viewmodelRecoil = 1.0;
    sound.playThrow();

    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const wrapper = new THREE.Group();
    const visual = createKnifeVisual(t, s);
    wrapper.add(visual);
    wrapper.position.copy(this.camera.position).addScaledVector(dir, 0.65);
    _lookTarget.copy(wrapper.position).add(dir);
    wrapper.lookAt(_lookTarget);
    // Knife blade points along local -Z, while Object3D.lookAt points local +Z toward target
    visual.rotation.y = Math.PI;
    this.wavesGroup.add(wrapper);

    this.knives.push({
      mesh: wrapper,
      visual,
      vel: dir.multiplyScalar(t.speed),
      gravityScale: t.gravity,
      spin: t.spin,
      damage: applyPlayerDamageUpgrade(t.damage, this.save.damageLevel),
      stuck: false,
      life: 8.0,
      attachedBot: null,
      localOffset: new THREE.Vector3(),
    });
  }

  private updateKnives(dt: number): void {
    for (let i = this.knives.length - 1; i >= 0; i--) {
      const k = this.knives[i];
      k.life -= dt;
      if (k.life <= 0) {
        this.wavesGroup.remove(k.mesh);
        this.knives.splice(i, 1);
        continue;
      }

      if (k.stuck) {
        if (k.attachedBot) {
          if (k.attachedBot.deathScale <= 0.05) {
            this.wavesGroup.remove(k.mesh);
            this.knives.splice(i, 1);
            continue;
          }
          k.mesh.position.copy(k.attachedBot.group.position).add(k.localOffset);
        }
        continue;
      }

      k.vel.y -= 9.8 * k.gravityScale * dt;
      _v1.copy(k.mesh.position); // from
      _v2.copy(_v1).addScaledVector(k.vel, dt); // to

      // Check segment against live bots first
      let hitBot: BotEntity | null = null;
      let bestT = 2;
      for (const b of this.bots) {
        if (b.dead) continue;
        // Capsule-cylinder intersection approximation in XZ + Y band
        const hitT = this.segmentHitsBot(_v1, _v2, b);
        if (hitT !== null && hitT < bestT) {
          bestT = hitT;
          hitBot = b;
        }
      }

      if (hitBot) {
        k.stuck = true;
        k.attachedBot = hitBot;
        k.mesh.position.lerpVectors(_v1, _v2, bestT);
        k.localOffset.copy(k.mesh.position).sub(hitBot.group.position);
        this.damageBot(hitBot, k.damage);
        sound.playStick(hitBot.armored && hitBot.armor > 0);
        this.hitMarker = 1.0;
        continue;
      }

      // Check ground
      if (_v2.y <= 0.04) {
        k.stuck = true;
        k.mesh.position.set(_v2.x, 0.05, _v2.z);
        sound.playStick(false);
        continue;
      }

      // Check arena bounds or cover boxes
      const outOfBounds = this.inDuelRoom
        ? Math.abs(_v2.x - DUEL_ROOM_CENTER.x) >= DUEL_ROOM_HALF + 0.3 ||
          Math.abs(_v2.z - DUEL_ROOM_CENTER.z) >= DUEL_ROOM_HALF + 0.3
        : Math.abs(_v2.x) >= ARENA_HALF + 0.3 || Math.abs(_v2.z) >= ARENA_HALF + 0.3;
      if (outOfBounds || this.pointInCollider(_v2)) {
        k.stuck = true;
        k.mesh.position.copy(_v2);
        sound.playStick(false);
        continue;
      }

      k.mesh.position.copy(_v2);
      _lookTarget.copy(_v2).add(k.vel);
      k.mesh.lookAt(_lookTarget);
      k.visual.rotation.x += k.spin * dt;
    }
  }

  private segmentHitsBot(a: THREE.Vector3, b: THREE.Vector3, bot: BotEntity): number | null {
    // Generous full-body cylinder hitbox from feet to top of head/crown + arms + armor chestplate
    const bx = bot.group.position.x;
    const bz = bot.group.position.z;
    const minY = bot.group.position.y - 0.15;
    const maxY = bot.group.position.y + 2.45;
    const radius = bot.armored ? 0.92 : 0.82;

    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;

    // Sample swept 3D segment against the vertical full-body cylinder
    const steps = 4;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = a.x + abx * t;
      const py = a.y + aby * t;
      const pz = a.z + abz * t;
      if (py < minY || py > maxY) continue;
      const dx = px - bx;
      const dz = pz - bz;
      if (dx * dx + dz * dz <= radius * radius) {
        return t;
      }
    }

    // Closest-point XZ fallback for very fast throws
    const denom = abx * abx + abz * abz;
    if (denom > 0.00001) {
      const t = THREE.MathUtils.clamp(((bx - a.x) * abx + (bz - a.z) * abz) / denom, 0, 1);
      const cx = a.x + abx * t;
      const cy = a.y + aby * t;
      const cz = a.z + abz * t;
      if (cy >= minY && cy <= maxY) {
        const dx = cx - bx;
        const dz = cz - bz;
        if (dx * dx + dz * dz <= radius * radius) return t;
      }
    }
    return null;
  }

  private pointInCollider(p: THREE.Vector3): boolean {
    if (this.inDuelRoom) {
      if (this.duelArena) {
        for (const c of this.duelArena.colliders) {
          if (p.x >= c.minX && p.x <= c.maxX && p.y >= c.minY && p.y <= c.maxY && p.z >= c.minZ && p.z <= c.maxZ) {
            return true;
          }
        }
      }
      return false;
    }
    for (const c of this.colliders) {
      if (p.x >= c.minX && p.x <= c.maxX && p.y >= c.minY && p.y <= c.maxY && p.z >= c.minZ && p.z <= c.maxZ) {
        return true;
      }
    }
    if (this.brArena) {
      for (const c of this.brArena.getActiveColliders()) {
        if (p.x >= c.minX && p.x <= c.maxX && p.y >= c.minY && p.y <= c.maxY && p.z >= c.minZ && p.z <= c.maxZ) {
          return true;
        }
      }
    }
    if (this.city) {
      for (const c of this.city.dynamicColliders) {
        if (p.x >= c.minX && p.x <= c.maxX && p.y >= c.minY && p.y <= c.maxY && p.z >= c.minZ && p.z <= c.maxZ) {
          return true;
        }
      }
    }
    return false;
  }

  private spawnBatch(): void {
    const n = Math.min(this.diffSettings.batch, this.toSpawn);
    for (let i = 0; i < n; i++) {
      this.spawnBot();
    }
    this.toSpawn -= n;
  }

  private updateBotStreakBadge(bot: BotEntity): void {
    if (bot.streakSprite) {
      bot.group.remove(bot.streakSprite);
      bot.streakSprite.material.map?.dispose();
      bot.streakSprite.material.dispose();
      bot.streakSprite = null;
    }
    if (this.gameMode === 'duel' || this.gameMode === 'blitz' || bot.streak > 0) {
      const sp = createStreakSprite(bot.streak, bot.name);
      sp.position.set(0, 2.85, 0);
      bot.group.add(sp);
      bot.streakSprite = sp;
    }
  }

  private spawnBot(opts?: { pos?: THREE.Vector3; yaw?: number; slot?: number }): void {
    let px = 0;
    let pz = 0;
    if (opts?.pos) {
      px = opts.pos.x;
      pz = opts.pos.z;
    } else {
      for (let attempt = 0; attempt < 10; attempt++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 22 + Math.random() * 14;
        const candX = THREE.MathUtils.clamp(this.playerPos.x + Math.cos(ang) * dist, -56, 56);
        const candZ = THREE.MathUtils.clamp(this.playerPos.z + Math.sin(ang) * dist, -56, 56);
        _v3.set(candX, 0.9, candZ);
        if (!this.pointInCollider(_v3)) {
          px = candX;
          pz = candZ;
          break;
        }
        px = candX;
        pz = candZ;
      }
    }
    const w = Math.max(1, this.waveNumber);
    const isBossMode = this.gameMode === 'boss';
    const isFfa = this.gameMode === 'duel' || this.gameMode === 'blitz';
    const waveArmorChance = isBossMode
      ? 1.0
      : isFfa
        ? 0.28
        : Math.min(0.95, this.diffSettings.armorChance + (w - 1) * 0.06);
    const armored = Math.random() < waveArmorChance;
    const waveHpScale = isBossMode ? 1.8 + (w - 1) * 0.45 : isFfa ? 1.0 : 1 + (w - 1) * 0.28;
    const waveArmorScale = isBossMode ? 1.6 + (w - 1) * 0.45 : isFfa ? 0.45 : 1 + (w - 1) * 0.3;
    const waveSpeed = Math.min(
      8.2,
      (isFfa ? 3.9 : this.diffSettings.speed) * (1 + (w - 1) * 0.04)
    );
    const waveDamage = Math.round(
      (isFfa ? 9 : isBossMode ? 14 : this.diffSettings.damage) * (1 + (w - 1) * 0.12)
    );

    const group = new THREE.Group();
    group.position.set(px, 0, pz);
    if (opts?.yaw !== undefined) group.rotation.y = opts.yaw;
    const rig = new RobloxRig3D(this.textures.contactShadow);
    // Dedicated distinct enemy skin per tier & wave (Boss Rush spawns elite/heavy skins)
    const enemySkin = pickEnemySkin(isBossMode ? Math.max(4, w) : w, armored, this.nextBotId);
    rig.build(enemySkin);
    rig.setArmor(armored);
    group.add(rig.root);
    this.wavesGroup.add(group);

    const maxHp = Math.round(BOT_MAX_HEALTH * waveHpScale);
    const bot: BotEntity = {
      id: this.nextBotId++,
      name: enemySkin.name,
      group,
      rig,
      health: maxHp,
      maxHealth: maxHp,
      armor: armored ? Math.round(BOT_ARMOR_HEALTH * waveArmorScale) : 0,
      armored,
      speed: waveSpeed,
      damage: waveDamage,
      attackCooldown: isFfa ? 1.05 : Math.max(0.45, this.diffSettings.cooldown * Math.pow(0.96, w - 1)),
      attackTimer: 0.45,
      dead: false,
      deathScale: 1,
      hitFlash: 0,
      streak: 0,
      streakSprite: null,
      spawnSlot: opts?.slot,
    };
    this.updateBotStreakBadge(bot);
    this.bots.push(bot);
  }

  private updateBots(dt: number): void {
    const s = this.worldTime;
    const isFfa = this.gameMode === 'duel' || this.gameMode === 'blitz';
    for (let i = this.bots.length - 1; i >= 0; i--) {
      const b = this.bots[i];
      if (!b) continue;
      if (b.dead) {
        b.deathScale = Math.max(0, b.deathScale - dt * 2.5);
        b.group.scale.setScalar(b.deathScale);
        if (b.deathScale <= 0.01) {
          if (b.streakSprite) {
            b.streakSprite.material.map?.dispose();
            b.streakSprite.material.dispose();
          }
          this.wavesGroup.remove(b.group);
          this.bots.splice(i, 1);
        }
        continue;
      }

      b.attackTimer -= dt * s;
      const pdx = this.playerPos.x - b.group.position.x;
      const pdz = this.playerPos.z - b.group.position.z;
      const playerDist = Math.hypot(pdx, pdz);

      // In Duel & Blitz FFA, bots fight EACH OTHER as well as the player!
      let targetBot: BotEntity | null = null;
      let targetBotDist = Infinity;
      if (isFfa) {
        for (const other of this.bots) {
          if (!other || other.dead || other.id === b.id) continue;
          const bd = Math.hypot(
            other.group.position.x - b.group.position.x,
            other.group.position.z - b.group.position.z
          );
          if (bd < targetBotDist) {
            targetBotDist = bd;
            targetBot = other;
          }
        }
      }

      // Enemies can also target and destroy nearby Defense Guns (city modes only)
      let targetTurret: { index: number; pos: THREE.Vector3; dist: number } | null = null;
      if (!this.inDuelRoom && this.guns) {
        const aliveTurrets = this.guns.getAliveTurrets();
        for (const t of aliveTurrets) {
          const td = Math.hypot(t.pos.x - b.group.position.x, t.pos.z - b.group.position.z);
          if (td < 16 && (td < playerDist * 0.9 || td < 8)) {
            if (!targetTurret || td < targetTurret.dist) {
              targetTurret = { index: t.index, pos: t.pos, dist: td };
            }
          }
        }
      }

      const chaseBot = Boolean(targetBot && targetBotDist < playerDist * 0.95);
      const dx = chaseBot && targetBot
        ? targetBot.group.position.x - b.group.position.x
        : targetTurret
          ? targetTurret.pos.x - b.group.position.x
          : pdx;
      const dz = chaseBot && targetBot
        ? targetBot.group.position.z - b.group.position.z
        : targetTurret
          ? targetTurret.pos.z - b.group.position.z
          : pdz;
      const dist = chaseBot ? targetBotDist : targetTurret ? targetTurret.dist : playerDist;
      const attackRange = targetTurret && !chaseBot ? 2.05 : BOT_ATTACK_RANGE;

      let moveSpeed = 0;
      if (this.isBotBlinded(b.group.position)) {
        moveSpeed = 0;
      } else if (dist > attackRange) {
        const nx = dx / Math.max(0.0001, dist);
        const nz = dz / Math.max(0.0001, dist);
        moveSpeed = b.speed * s;
        b.group.position.x += nx * moveSpeed * dt;
        b.group.position.z += nz * moveSpeed * dt;
        this.resolveHorizontalCollisions(b.group.position, 0.42);
        b.group.rotation.y = Math.atan2(-nx, -nz);
      } else {
        b.group.rotation.y = Math.atan2(-dx, -dz);
        if (b.attackTimer <= 0) {
          b.attackTimer = b.attackCooldown;
          b.rig.playSwing();
          if (chaseBot && targetBot && !targetBot.dead) {
            this.damageBot(targetBot, b.damage, b);
          } else if (targetTurret && !this.inDuelRoom && this.guns) {
            const destroyedNow = this.guns.damageTurret(targetTurret.index, b.damage);
            if (destroyedNow) {
              const repCost = this.guns.getRepairCostFor(targetTurret.index);
              if (repCost > 0 && this.save.coins >= repCost) {
                this.save.coins -= repCost;
                this.guns.repairTurret(targetTurret.index);
                sound.playStick(true);
                this.showToast(`AUTO-REPAIRED Defense Gun! (-${repCost.toLocaleString()} coins)`, '#38bdf8');
                persistSave(this.save);
                this.emitSnapshot(true);
              } else {
                this.showToast(`Defense Gun destroyed! Press [R] to repair (${repCost.toLocaleString()} coins)`, '#f87171');
              }
            }
          } else {
            this.damagePlayer(b.damage, b);
            if (!this.inWave || this.bots.length === 0) return;
          }
        }
      }

      // Solid separation between bots so enemies don't stack into one ghost model
      for (let j = Math.min(i - 1, this.bots.length - 1); j >= 0; j--) {
        const other = this.bots[j];
        if (!other || other.dead) continue;
        const sdx = b.group.position.x - other.group.position.x;
        const sdz = b.group.position.z - other.group.position.z;
        const sdSq = sdx * sdx + sdz * sdz;
        const minSep = 0.92;
        if (sdSq < minSep * minSep && sdSq > 0.0001) {
          const sd = Math.sqrt(sdSq);
          const push = (minSep - sd) * 0.5;
          b.group.position.x += (sdx / sd) * push;
          b.group.position.z += (sdz / sd) * push;
          other.group.position.x -= (sdx / sd) * push;
          other.group.position.z -= (sdz / sd) * push;
        }
      }

      b.rig.animate(dt * (s === 0 ? 0 : 1), moveSpeed, false, false);
    }
  }

  private isBotBlinded(pos: THREE.Vector3): boolean {
    for (const sm of this.smokes) {
      if (!sm.active) continue;
      const origin = sm.followPlayer ? this.playerPos : sm.pos;
      if (Math.hypot(pos.x - origin.x, pos.z - origin.z) < sm.radius) {
        return true;
      }
    }
    return false;
  }

  private damageBot(bot: BotEntity, amount: number, killerBot?: BotEntity): void {
    if (bot.dead) return;
    // Wave 1 unarmored enemies in Wave mode remain snappy 1-hit KO when hit by player
    if (!killerBot && this.gameMode === 'wave' && !bot.armored && this.waveNumber <= 1) {
      this.killBot(bot);
      return;
    }
    let rem = amount;
    if (bot.armor > 0) {
      const absorbed = Math.min(bot.armor, rem);
      bot.armor -= absorbed;
      rem -= absorbed;
      if (bot.armor <= 0) {
        bot.rig.setArmor(false);
        if (!killerBot) this.setStatus('Armor shattered!');
      }
    }
    if (rem > 0) bot.health -= rem;
    if (bot.health <= 0) this.killBot(bot, killerBot);
  }

  private killBot(bot: BotEntity, killerBot?: BotEntity): void {
    if (bot.dead) return;
    bot.dead = true;
    const isFfa = this.gameMode === 'duel' || this.gameMode === 'blitz';

    // Handle Bot-vs-Bot KO inside Duel / Blitz FFA
    if (killerBot && isFfa) {
      killerBot.streak += 1;
      killerBot.health = Math.min(killerBot.maxHealth, killerBot.health + 35);
      this.updateBotStreakBadge(killerBot);
      this.duelRespawnQueue.push({ timer: 2.2, slot: bot.spawnSlot });
      if (killerBot.streak >= 3) {
        this.showToast(`${killerBot.name} is on a ${killerBot.streak} STREAK!`, '#f87171');
      }
      this.emitSnapshot(true);
      return;
    }

    sound.playKill();
    if (!this.inWave) return;

    const modeMult = this.gameMode ? GAME_MODES[this.gameMode].rewardMult : 1.0;
    const baseReward = this.currentDiff ? getWaveKillReward(this.currentDiff, this.waveNumber) : 120;
    const reward = Math.round(baseReward * modeMult);
    this.save.coins += reward;
    this.enemiesKilled += 1;
    this.killProgress += 1;

    // Increment player Duel Streak in all combat modes (prominently in Duel & Blitz)
    this.duelStreak += 1;
    if (this.duelStreak > (this.save.bestDuelStreak ?? 0)) {
      this.save.bestDuelStreak = this.duelStreak;
    }

    if (this.killProgress >= KILLS_PER_STORM) {
      this.killProgress = 0;
      this.stormCharges += 1;
      this.setStatus('Knife Storm charged! Press F');
    }

    if (Math.random() < MEDKIT_DROP_CHANCE) {
      this.spawnMedkitPickup(bot.group.position);
    }

    if (isFfa) {
      this.duelRespawnQueue.push({ timer: 2.0, slot: bot.spawnSlot });
      const streakMsg = this.duelStreak >= 2 ? ` · ${this.duelStreak} DUEL STREAK!` : '';
      if (Math.random() < CRATE_DROP_CHANCE) {
        const r = rollRarity();
        this.save.crates.push(r);
        this.showToast(`+${reward} coins${streakMsg} · ${RARITY_NAMES[r]} crate!`, RARITY_COLORS[r]);
      } else {
        this.showToast(`+${reward} coins${streakMsg}`, this.duelStreak >= 3 ? '#fbbf24' : '#38bdf8');
      }
      persistSave(this.save);
      this.emitSnapshot(true);
      return;
    }

    if (Math.random() < CRATE_DROP_CHANCE) {
      const r = rollRarity();
      this.save.crates.push(r);
      this.showToast(`+${reward} coins · ${RARITY_NAMES[r]} crate dropped!`, RARITY_COLORS[r]);
    } else {
      this.showToast(`+${reward} coins`, '#fbbf24');
    }
    persistSave(this.save);
    this.emitSnapshot(true);

    const aliveCount = this.bots.filter((x) => !x.dead).length;
    if (aliveCount <= 0 && this.toSpawn <= 0 && this.currentDiff) {
      const bonus = Math.round(getWaveClearBonus(this.currentDiff, this.waveNumber) * modeMult);
      this.save.coins += bonus;
      persistSave(this.save);
      this.inWave = false;
      this.nextWaveTimer = 3.5;
      this.showToast(`WAVE ${this.waveNumber} CLEARED! +${bonus.toLocaleString()} bonus coins`, '#4ade80');
      this.setStatus(`Wave ${this.waveNumber + 1} starting soon — Press [U] to upgrade!`);
      this.emitSnapshot(true);
    }
  }

  private damagePlayer(amount: number, attackerBot?: BotEntity): void {
    if (this.playerHealth <= 0 || !this.inWave) return;
    let rem = amount;
    // Equipped player armor absorbs damage FIRST
    if (this.save.armorHp > 0) {
      const absorbed = Math.min(this.save.armorHp, rem);
      this.save.armorHp -= absorbed;
      rem -= absorbed;
      if (this.save.armorHp <= 0) {
        this.save.armorHp = 0;
        const maxArm = getArmorMax(this.save.armorLevel);
        const repairCost = maxArm > 0 ? getArmorRepairCost(0, maxArm) : 0;
        if (maxArm > 0 && this.save.coins >= repairCost) {
          this.save.coins -= repairCost;
          this.save.armorHp = maxArm;
          sound.playStick(true);
          this.showToast(`AUTO-REPAIRED ARMOR! (-${repairCost.toLocaleString()} coins)`, '#38bdf8');
        } else {
          this.showToast(`ARMOR BROKEN! Press [R] to repair (${repairCost.toLocaleString()} coins)`, '#f87171');
        }
      }
      persistSave(this.save);
    }
    if (rem > 0) {
      this.playerHealth = Math.max(0, this.playerHealth - rem);
    }
    this.damageFlash = 0.7;
    sound.playHurt();
    this.emitSnapshot(true);
    if (this.playerHealth <= 0) {
      if (this.gameMode === 'duel' || this.gameMode === 'blitz') {
        if (attackerBot) {
          attackerBot.streak += 1;
          this.updateBotStreakBadge(attackerBot);
        }
        this.duelStreak = 0;
        this.playerHealth = PLAYER_MAX_HEALTH;
        if (this.gameMode === 'duel' && this.duelArena) {
          const sp = this.duelArena.getSpawnPositions()[0];
          this.playerPos.copy(sp.pos);
          this.playerYaw = sp.yaw;
        } else {
          this.playerPos.copy(START_POS);
        }
        this.playerVel.set(0, 0, 0);
        this.showToast('Knocked out! Duel streak reset — respawned!', '#f87171');
        persistSave(this.save);
        this.emitSnapshot(true);
        return;
      }
      const reached = this.waveNumber;
      this.duelStreak = 0;
      this.stopWave();
      persistSave(this.save);
      this.openMenu(`Overrun on Wave ${reached}. Upgrade or pick a mode!`);
    }
  }

  // ================= Abilities & Storm =================

  public useStorm(): void {
    if (!this.inWave || this.stormCharges <= 0) return;
    this.stormCharges -= 1;
    sound.playStorm();

    const ring = new THREE.Group();
    ring.position.set(this.playerPos.x, this.playerPos.y + 0.9, this.playerPos.z);
    const t = KNIFE_TYPES[this.save.equippedKnife.type] ?? KNIFE_TYPES[0];
    const s = SKINS[this.save.equippedKnife.skin] ?? SKINS[0];
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12;
      const k = createKnifeVisual(t, s);
      k.position.set(Math.cos(a) * 3.0, 0, Math.sin(a) * 3.0);
      k.rotation.y = Math.PI * 0.5 - a;
      ring.add(k);
    }
    this.wavesGroup.add(ring);
    this.stormRings.push({ group: ring, elapsed: 0, duration: 1.0 });

    const stormDmg = applyPlayerDamageUpgrade(STORM_DAMAGE, this.save.damageLevel);
    for (const b of this.bots) {
      if (b.dead) continue;
      if (Math.hypot(b.group.position.x - this.playerPos.x, b.group.position.z - this.playerPos.z) <= STORM_RADIUS) {
        this.damageBot(b, stormDmg);
      }
    }
    this.emitSnapshot(true);
  }

  private updateStormRings(dt: number): void {
    for (let i = this.stormRings.length - 1; i >= 0; i--) {
      const r = this.stormRings[i];
      r.elapsed += dt;
      r.group.rotation.y = (r.elapsed / r.duration) * Math.PI * 4;
      r.group.position.set(this.playerPos.x, this.playerPos.y + 0.9, this.playerPos.z);
      if (r.elapsed >= r.duration) {
        this.wavesGroup.remove(r.group);
        this.stormRings.splice(i, 1);
      }
    }
  }

  public useAbility(): void {
    const ab = this.save.equippedAbility;
    if (!ab) {
      this.showToast('No skill equipped — roll a skill in Locker!', '#f87171');
      return;
    }
    const usesLeft = this.save.abilityUses[ab] ?? 0;
    if (usesLeft <= 0) {
      this.showToast('Skill depleted (10/10 uses)! Roll a new skill in Locker!', '#f87171');
      this.emitSnapshot(true);
      return;
    }
    if (this.abilityCd > 0) return;

    let started = false;
    if (ab === 'dash') {
      started = this.startDash();
    } else if (ab === 'blink') {
      started = this.useBlinkStep();
    } else if (ab === 'flash') {
      sound.playSmoke();
      this.spawnSmoke(5.0, 5.0, true, this.playerPos.clone());
      started = true;
    } else if (ab === 'frost') {
      this.useFrostNova();
      started = true;
    } else if (ab === 'smoke') {
      sound.playSmoke();
      _v3.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      const target = this.camera.position.clone().addScaledVector(_v3, 12);
      this.spawnSmoke(4.0, 8.0, false, new THREE.Vector3(THREE.MathUtils.clamp(target.x, -56, 56), 0, THREE.MathUtils.clamp(target.z, -56, 56)));
      started = true;
    } else if (ab === 'poison') {
      sound.playSmoke();
      _v3.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      const target = this.camera.position.clone().addScaledVector(_v3, 10);
      const dps = applyPlayerDamageUpgrade(42, this.save.damageLevel);
      this.spawnSmoke(
        5.5,
        8.0,
        false,
        new THREE.Vector3(THREE.MathUtils.clamp(target.x, -56, 56), 0, THREE.MathUtils.clamp(target.z, -56, 56)),
        '#84cc16',
        dps
      );
      this.showToast('Poison Cloud deployed!', '#a3e635');
      started = true;
    } else if (ab === 'thunder') {
      this.useThunderStrike();
      started = true;
    } else if (ab === 'heal') {
      this.useVitalSurge();
      started = true;
    } else if (ab === 'asura') {
      this.startAsura();
      started = true;
    } else if (ab === 'cosmic') {
      this.useCosmicNova();
      started = true;
    }

    if (started && ab !== 'asura') {
      this.triggerSkillCutscene(ab, false);
    }
    if (started) {
      this.abilityCd = ABILITIES[ab].cooldown;
      const nextUses = Math.max(0, usesLeft - 1);
      if (nextUses <= 0) {
        delete this.save.abilityUses[ab];
        this.save.ownedAbilities = this.save.ownedAbilities.filter((id) => id !== ab);
        this.save.equippedAbility = this.save.ownedAbilities[0] ?? '';
        this.showToast(`${ABILITIES[ab].name} used 10/10 times! Roll again in Locker!`, '#f87171');
        this.setStatus('Skill depleted — roll a new skill in Locker');
      } else {
        this.save.abilityUses[ab] = nextUses;
        if (nextUses <= 2) {
          this.showToast(`${ABILITIES[ab].name}: ${nextUses}/${SKILL_MAX_USES} uses left`, '#fbbf24');
        }
      }
      persistSave(this.save);
      this.emitSnapshot(true);
    }
  }

  private startDash(): boolean {
    if (this.dashTimer > 0 || this.slideTimer > 0) return false;
    const moveZ = THREE.MathUtils.clamp(((this.keys.has('KeyS') ? 1 : 0) - (this.keys.has('KeyW') ? 1 : 0)) + this.touchMoveY, -1, 1);
    const moveX = THREE.MathUtils.clamp(((this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0)) + this.touchMoveX, -1, 1);
    _forward.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    _right.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
    _v1.set(0, 0, 0).addScaledVector(_forward, -moveZ).addScaledVector(_right, moveX);
    if (_v1.lengthSq() < 0.05) _v1.copy(_forward);
    this.dashDir.copy(_v1.normalize());
    this.dashTimer = PLAYER_DASH_TIME;
    sound.playDash();
    return true;
  }

  private useBlinkStep(): boolean {
    _forward.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
    const steps = 18;
    const stepLen = 0.5;
    for (let i = 0; i < steps; i++) {
      this.playerPos.addScaledVector(_forward, stepLen);
      this.resolveHorizontalCollisions(this.playerPos, PLAYER_RADIUS);
    }
    this.spawnFxRing(this.playerPos, 2.8, '#38bdf8', 0.4);
    sound.playDash();
    return true;
  }

  private useFrostNova(): void {
    const dmg = applyPlayerDamageUpgrade(45, this.save.damageLevel);
    this.spawnFxRing(this.playerPos, 9.5, '#67e8f9', 0.65);
    sound.playStorm();
    for (const b of this.bots) {
      if (b.dead) continue;
      if (Math.hypot(b.group.position.x - this.playerPos.x, b.group.position.z - this.playerPos.z) <= 9.5) {
        this.damageBot(b, dmg);
        b.speed = Math.max(1.2, b.speed * 0.6);
      }
    }
    this.showToast('Frost Nova! Nearby enemies chilled', '#67e8f9');
  }

  private useThunderStrike(): void {
    const dmg = applyPlayerDamageUpgrade(130, this.save.damageLevel);
    sound.playAsura();
    this.shakeTimer = 0.35;
    const alive = this.bots
      .filter((b) => !b.dead)
      .sort(
        (a, b) =>
          Math.hypot(a.group.position.x - this.playerPos.x, a.group.position.z - this.playerPos.z) -
          Math.hypot(b.group.position.x - this.playerPos.x, b.group.position.z - this.playerPos.z)
      )
      .slice(0, 8);
    if (alive.length === 0) {
      this.spawnFxBeam(this.playerPos.clone().addScaledVector(_forward.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)), 6), '#facc15', 0.38);
    } else {
      for (const b of alive) {
        this.spawnFxBeam(b.group.position, '#facc15', 0.42);
        this.damageBot(b, dmg);
      }
    }
    this.showToast(`Thunder Strike hit ${alive.length} enemies!`, '#facc15');
  }

  private useVitalSurge(): void {
    this.playerHealth = PLAYER_MAX_HEALTH;
    const maxArm = getArmorMax(this.save.armorLevel);
    if (maxArm > 0) {
      this.save.armorHp = Math.min(maxArm, Math.round(this.save.armorHp + maxArm * 0.4));
    }
    this.spawnFxRing(this.playerPos, 4.2, '#4ade80', 0.6);
    sound.playCrateOpen(3);
    this.showToast('Vital Surge! HP full + 40% Armor restored', '#4ade80');
  }

  private useCosmicNova(): void {
    const dmg = applyPlayerDamageUpgrade(260, this.save.damageLevel);
    this.spawnFxRing(this.playerPos, 18.0, '#a855f7', 0.9);
    this.spawnFxRing(this.playerPos, 11.0, '#38bdf8', 0.7);
    this.shakeTimer = 0.85;
    this.shadeColor = 'rgba(124, 58, 237, 0.35)';
    window.setTimeout(() => {
      if (!this.asuraRunning && !this.cutscene) this.shadeColor = 'rgba(0,0,0,0)';
    }, 380);
    sound.playStorm();
    let hits = 0;
    for (const b of this.bots) {
      if (b.dead) continue;
      if (Math.hypot(b.group.position.x - this.playerPos.x, b.group.position.z - this.playerPos.z) <= 18.0) {
        this.spawnFxBeam(b.group.position, '#c084fc', 0.4);
        this.damageBot(b, dmg);
        hits += 1;
      }
    }
    this.showToast(`COSMIC NOVA unleashed (${hits} enemies hit)!`, '#c084fc');
  }

  private spawnFxRing(pos: THREE.Vector3, radius: number, color: string, duration: number): void {
    const geo = new THREE.RingGeometry(0.4, radius, 32);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, 0.16, pos.z);
    this.wavesGroup.add(mesh);
    this.smokes.push({
      mesh,
      mat,
      radius: 0,
      remaining: duration,
      active: false,
      followPlayer: false,
      pos: pos.clone(),
      baseOpacity: 0.78,
    });
  }

  private spawnFxBeam(pos: THREE.Vector3, color: string, duration: number): void {
    const geo = new THREE.CylinderGeometry(0.28, 0.55, 28, 8);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, 14, pos.z);
    this.wavesGroup.add(mesh);
    this.smokes.push({
      mesh,
      mat,
      radius: 0,
      remaining: duration,
      active: false,
      followPlayer: false,
      pos: pos.clone(),
      baseOpacity: 0.88,
    });
  }

  private spawnSmoke(
    radius: number,
    duration: number,
    followPlayer: boolean,
    pos: THREE.Vector3,
    color = '#dce2ec',
    dps = 0
  ): void {
    const baseOpacity = dps > 0 ? 0.44 : 0.56;
    const geo = new THREE.CylinderGeometry(radius, radius, 3.0, 20);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: baseOpacity,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, 1.5, pos.z);
    this.wavesGroup.add(mesh);
    this.smokes.push({
      mesh,
      mat,
      radius,
      remaining: duration,
      active: true,
      followPlayer,
      pos: pos.clone(),
      dps,
      tickAcc: 0,
      baseOpacity,
    });
  }

  private updateSmokes(dt: number): void {
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i];
      s.remaining -= dt;
      if (s.followPlayer) {
        s.mesh.position.set(this.playerPos.x, 1.5, this.playerPos.z);
      }
      if (s.active && s.dps && s.dps > 0) {
        s.tickAcc = (s.tickAcc ?? 0) + dt;
        if (s.tickAcc >= 0.45) {
          s.tickAcc = 0;
          const dmg = Math.round(s.dps * 0.45);
          for (const b of this.bots) {
            if (b.dead) continue;
            if (Math.hypot(b.group.position.x - s.pos.x, b.group.position.z - s.pos.z) <= s.radius) {
              this.damageBot(b, dmg);
            }
          }
        }
      }
      const op = s.baseOpacity ?? 0.56;
      if (s.remaining < 0.6) {
        s.active = false;
        s.mat.opacity = Math.max(0, (s.remaining / 0.6) * op);
      }
      if (s.remaining <= 0) {
        this.wavesGroup.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mat.dispose();
        this.smokes.splice(i, 1);
      }
    }
  }

  private clearAsuraTimers(): void {
    for (const id of this.asuraTimers) clearTimeout(id);
    this.asuraTimers = [];
  }

  private triggerSkillCutscene(id: AbilityId, isPreview: boolean): void {
    const meta: Record<AbilityId, { subtitle: string; color: string; accent: string; duration: number; fovBoost: number; rollAmt: number; slow: number }> = {
      dash: { subtitle: 'KINETIC BURST', color: '#f59e0b', accent: '#fef08a', duration: 0.65, fovBoost: 14, rollAmt: 0.08, slow: 0.8 },
      blink: { subtitle: 'PHASE SHIFT', color: '#06b6d4', accent: '#a5f3fc', duration: 0.72, fovBoost: 16, rollAmt: -0.09, slow: 0.55 },
      flash: { subtitle: 'TACTICAL STROBE', color: '#e2e8f0', accent: '#fde047', duration: 0.85, fovBoost: 8, rollAmt: 0.05, slow: 0.7 },
      frost: { subtitle: 'ABSOLUTE ZERO', color: '#38bdf8', accent: '#e0f2fe', duration: 1.15, fovBoost: -8, rollAmt: 0.06, slow: 0.28 },
      smoke: { subtitle: 'SHADOW SCREEN', color: '#94a3b8', accent: '#cbd5e1', duration: 0.75, fovBoost: 5, rollAmt: -0.04, slow: 0.85 },
      poison: { subtitle: 'VENOM PLAGUE', color: '#84cc16', accent: '#bef264', duration: 1.25, fovBoost: -7, rollAmt: 0.07, slow: 0.32 },
      thunder: { subtitle: 'SKY JUDGMENT', color: '#facc15', accent: '#38bdf8', duration: 1.25, fovBoost: 15, rollAmt: -0.1, slow: 0.22 },
      heal: { subtitle: 'VITAL RESTORE', color: '#22c55e', accent: '#fde047', duration: 1.05, fovBoost: -6, rollAmt: 0.04, slow: 0.5 },
      asura: { subtitle: 'UNSHEATHE THE BLADE', color: '#ef4444', accent: '#facc15', duration: 2.2, fovBoost: -14, rollAmt: 0.09, slow: 0.05 },
      cosmic: { subtitle: 'SUPERNOVA RIFT', color: '#a855f7', accent: '#38bdf8', duration: 1.65, fovBoost: 18, rollAmt: -0.11, slow: 0.14 },
    };
    const m = meta[id];
    this.skillCutscene = {
      id,
      name: ABILITIES[id].name.toUpperCase(),
      subtitle: m.subtitle,
      color: m.color,
      accent: m.accent,
      elapsed: 0,
      duration: m.duration,
      fovBoost: m.fovBoost,
      rollAmt: m.rollAmt,
      isPreview,
    };
    if (!this.asuraRunning && m.slow < 0.9) {
      this.worldTime = m.slow;
    }
    this.emitSnapshot(true);
  }

  public previewSkillCutscene(id: AbilityId): void {
    sound.unlock();
    this.closeLocker();
    if (id === 'asura') sound.playAsura();
    else if (id === 'thunder' || id === 'cosmic' || id === 'frost') sound.playStorm();
    else if (id === 'heal') sound.playCrateOpen(3);
    else if (id === 'poison' || id === 'smoke' || id === 'flash') sound.playSmoke();
    else sound.playDash();
    this.shakeTimer = Math.max(this.shakeTimer, id === 'thunder' || id === 'cosmic' ? 0.55 : 0.25);
    this.triggerSkillCutscene(id, true);
  }

  private startAsura(): void {
    this.clearAsuraTimers();
    this.cutscene = true;
    this.worldTime = 0.05;
    this.shadeColor = 'rgba(0,0,0,0.58)';
    this.bannerText = '';
    sound.playAsura();
    this.triggerSkillCutscene('asura', false);
    this.emitSnapshot(true);

    const t1 = window.setTimeout(() => {
      this.playerPitch = Math.max(-0.85, this.playerPitch - 0.32);
      this.shakeTimer = 0.35;
      this.emitSnapshot(true);
    }, 800);

    const t2 = window.setTimeout(() => {
      this.cutscene = false;
      this.playerPitch = 0;
      this.shadeColor = 'rgba(26, 90, 180, 0.22)';
      this.worldTime = 0.25;
      this.asuraRunning = true;
      this.asuraActiveLeft = 10.0;
      this.emitSnapshot(true);
    }, 2200);

    this.asuraTimers.push(t1, t2);
  }

  // ================= Medkits & [R] Quick Repair =================

  private spawnMedkitPickup(pos: THREE.Vector3): void {
    const g = new THREE.Group();
    const boxMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3, metalness: 0.12 });
    const crossMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });
    const glowRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.62, 20),
      new THREE.MeshBasicMaterial({ color: '#4ade80', transparent: true, opacity: 0.6, side: THREE.DoubleSide })
    );
    glowRing.rotation.x = -Math.PI / 2;
    glowRing.position.y = 0.06;
    g.add(glowRing);

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.42, 0.36), boxMat);
    body.position.y = 0.55;
    body.castShadow = true;
    g.add(body);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.4), crossMat);
    crossV.position.y = 0.55;
    g.add(crossV);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.4), crossMat);
    crossH.position.y = 0.55;
    g.add(crossH);

    g.position.set(pos.x, 0, pos.z);
    this.wavesGroup.add(g);
    this.medkitsWorld.push({ mesh: g, pos: new THREE.Vector3(pos.x, 0, pos.z), life: 24, bobPhase: Math.random() * 6 });
  }

  private updateMedkits(dt: number): void {
    for (let i = this.medkitsWorld.length - 1; i >= 0; i--) {
      const mk = this.medkitsWorld[i];
      mk.life -= dt;
      mk.bobPhase += dt * 3.2;
      mk.mesh.rotation.y += dt * 1.4;
      mk.mesh.position.y = Math.sin(mk.bobPhase) * 0.1;

      const dist = Math.hypot(this.playerPos.x - mk.pos.x, this.playerPos.z - mk.pos.z);
      if (dist < 1.85) {
        if (this.playerHealth < PLAYER_MAX_HEALTH) {
          this.playerHealth = Math.min(PLAYER_MAX_HEALTH, this.playerHealth + MEDKIT_HEAL_AMOUNT);
          sound.playCrateOpen(2);
          this.showToast(`MEDKIT PICKUP! +${MEDKIT_HEAL_AMOUNT} HP`, '#4ade80');
        } else if (this.save.medkits < MAX_MEDKITS) {
          this.save.medkits += 1;
          sound.playCrateOpen(1);
          this.showToast(`MEDKIT STORED! (${this.save.medkits}/${MAX_MEDKITS}) Press [H]`, '#4ade80');
          persistSave(this.save);
        } else {
          this.showToast('Medkit pouch full (20/20)!', '#fbbf24');
        }
        this.wavesGroup.remove(mk.mesh);
        this.medkitsWorld.splice(i, 1);
        this.emitSnapshot(true);
        continue;
      }

      if (mk.life <= 0) {
        this.wavesGroup.remove(mk.mesh);
        this.medkitsWorld.splice(i, 1);
      }
    }
  }

  public buyMedkit(): void {
    sound.unlock();
    if (this.save.medkits >= MAX_MEDKITS) {
      this.shopMessage = `Medkit pouch is full (${MAX_MEDKITS}/${MAX_MEDKITS}).`;
      this.emitSnapshot(true);
      return;
    }
    if (this.save.coins < MEDKIT_COST) {
      this.shopMessage = `Need ${MEDKIT_COST} coins to buy a Medkit.`;
      this.emitSnapshot(true);
      return;
    }
    this.save.coins -= MEDKIT_COST;
    this.save.medkits += 1;
    sound.playCrateOpen(1);
    this.shopMessage = `Bought 1 Medkit! (${this.save.medkits}/${MAX_MEDKITS} carried · Press [H] anytime)`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public useMedkit(): void {
    sound.unlock();
    if (this.playerHealth >= PLAYER_MAX_HEALTH) {
      this.showToast('Health is already full (100/100)!', '#38bdf8');
      return;
    }
    if (this.save.medkits <= 0) {
      this.showToast(`No Medkits left! Buy in Upgrades [U] (${MEDKIT_COST} coins)`, '#f87171');
      return;
    }
    this.save.medkits -= 1;
    const before = this.playerHealth;
    this.playerHealth = Math.min(PLAYER_MAX_HEALTH, this.playerHealth + MEDKIT_HEAL_AMOUNT);
    const gained = this.playerHealth - before;
    sound.playCrateOpen(2);
    this.shadeColor = 'rgba(34, 197, 94, 0.25)';
    window.setTimeout(() => {
      if (!this.asuraRunning && !this.cutscene && !this.skillCutscene) this.shadeColor = 'rgba(0,0,0,0)';
    }, 260);
    this.showToast(`Used Medkit! +${gained} HP (${this.save.medkits} left)`, '#4ade80');
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public repairAllWithR(): void {
    sound.unlock();
    const maxArm = getArmorMax(this.save.armorLevel);
    const turretCost = this.guns ? this.guns.getTotalRepairCost() : 0;
    const plan = evaluateAutoRepair(
      this.save.coins,
      this.save.armorHp,
      maxArm,
      turretCost,
      (c) => c
    );
    if (plan.totalCost <= 0) {
      this.showToast('Armor & all 6 Defense Guns are at full HP!', '#38bdf8');
      return;
    }
    const parts: string[] = [];
    let spent = 0;
    if (plan.armorCost > 0 && this.save.coins >= plan.armorCost) {
      this.save.coins -= plan.armorCost;
      this.save.armorHp = maxArm;
      spent += plan.armorCost;
      parts.push('Armor');
    }
    if (plan.turretCost > 0 && this.save.coins >= plan.turretCost && this.guns) {
      this.save.coins -= plan.turretCost;
      this.guns.repairAll();
      spent += plan.turretCost;
      parts.push('Turrets');
    }
    if (parts.length > 0) {
      sound.playStick(true);
      this.showToast(`Repaired ${parts.join(' & ')}! (-${spent.toLocaleString()} coins)`, '#4ade80');
      persistSave(this.save);
      this.emitSnapshot(true);
    } else {
      this.showToast(`Need ${plan.totalCost.toLocaleString()} coins to repair Armor & Turrets!`, '#f87171');
    }
  }

  // ================= NPC Interaction =================

  private nearestNpc(): NpcZone | null {
    let best: NpcZone | null = null;
    let bestD = 3.6;
    for (const n of this.npcs) {
      if (n.cityZone?.hidden) continue;
      const d = Math.hypot(this.playerPos.x - n.pos.x, this.playerPos.z - n.pos.z);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    if (best && best.kind === 'gun' && best.gunIndex !== undefined && this.guns) {
      return { ...best, prompt: this.guns.getStatusPrompt(best.gunIndex) };
    }
    return best;
  }

  private interact(): void {
    const npc = this.nearestNpc();
    if (!npc) return;
    if (npc.kind === 'crates') {
      this.openLocker();
    } else if (npc.kind === 'gun') {
      if (npc.gunIndex !== undefined && this.guns) {
        const repairCost = this.guns.getRepairCostFor(npc.gunIndex);
        if (repairCost > 0) {
          if (this.save.coins < repairCost) {
            this.showToast(`Need ${repairCost.toLocaleString()} coins to repair this Gun.`, '#f87171');
            return;
          }
          this.save.coins -= repairCost;
          this.guns.repairTurret(npc.gunIndex);
          sound.playStick(true);
          this.showToast(`Defense Gun repaired! (-${repairCost.toLocaleString()} coins)`, '#4ade80');
          persistSave(this.save);
          this.emitSnapshot(true);
          return;
        }
      }
      this.upgradeGuns();
      this.showToast(this.shopMessage, '#38bdf8');
    } else {
      const pool = npc.lines && npc.lines.length > 0 ? npc.lines : [...TRAINER_LINES];
      const line = pool[Math.floor(Math.random() * pool.length)];
      this.dialogueSpeaker = npc.speaker ?? 'Citizen';
      this.dialogueText = line;
      this.dialogueTimer = 3.8;
      this.emitSnapshot(true);
    }
  }

  // ================= Public Actions for React UI =================

  public startMode(mode: GameModeId, startWaveNum = 1, friendName = ''): void {
    sound.unlock();
    this.stopWave();
    this.resetPlayer();
    this.gameMode = mode;
    this.duelFriendName = friendName;
    this.duelStreak = 0;
    this.duelRespawnQueue = [];
    const def = GAME_MODES[mode];

    if (mode === 'duel') {
      // Teleport player into the dedicated isolated Duel Arena Room (z = -240)
      this.inDuelRoom = true;
      this.duelArena?.setActive(true);
      this.scene.background = new THREE.Color('#0f172a');
      this.scene.fog = new THREE.FogExp2('#1e293b', 0.0085);
      this.currentDiff = def.internalDiff;
      this.diffSettings = DIFFICULTIES[def.internalDiff];
      this.waveNumber = 1;
      this.toSpawn = 0;
      this.enemiesKilled = 0;
      this.enemiesTarget = 0;
      this.inWave = true;
      this.battleActive = true;
      this.menuOpen = false;
      this.lockerOpen = false;
      this.shopOpen = false;
      this.adminOpen = false;
      this.abilityCd = 0;
      this.slideCd = 0;

      const spawns = this.duelArena ? this.duelArena.getSpawnPositions() : [];
      if (spawns[0]) {
        this.playerPos.copy(spawns[0].pos);
        this.playerYaw = spawns[0].yaw;
      }
      // Spawn 9 bots + 1 player = 10 free-for-all duelists!
      for (let i = 1; i <= 9; i++) {
        const sp = spawns[i];
        this.spawnBot(sp ? { pos: sp.pos, yaw: sp.yaw, slot: i } : undefined);
      }
      this.warningText = friendName
        ? `1v1 DUEL vs ${friendName.toUpperCase()} — SKY ARENA!\n9 Rival Bots Joined · Everyone fights everyone · Streaks live overhead`
        : `DUEL ARENA — 9 BOTS + YOU (10-WAY FFA)!\nSeparate floating map · Bots fight bots & you · Streaks live overhead`;
      this.warningTimer = 5.5;
      sound.playWarning();
      this.setStatus(friendName ? `Duel vs ${friendName}` : 'Duel Room: 9 Bots + You');
      this.emitSnapshot(true);
      const isCoarse =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches;
      if (!isCoarse) {
        try {
          this.renderer.domElement.requestPointerLock?.();
        } catch {
          // Safe fallback
        }
      }
      return;
    }

    if (mode === 'blitz') {
      this.inDuelRoom = false;
      this.duelArena?.setActive(false);
      this.scene.background = new THREE.Color('#8cb4dc');
      this.scene.fog = new THREE.FogExp2('#9ebee0', 0.0046);
      this.currentDiff = def.internalDiff;
      this.diffSettings = DIFFICULTIES[def.internalDiff];
      this.waveNumber = 1;
      this.toSpawn = 0;
      this.enemiesKilled = 0;
      this.enemiesTarget = 0;
      this.inWave = true;
      this.battleActive = true;
      this.menuOpen = false;
      this.lockerOpen = false;
      this.shopOpen = false;
      this.adminOpen = false;
      for (let i = 0; i < 12; i++) this.spawnBot();
      this.warningText = `FFA BLITZ — 12 RIVALS FIGHTING EVERYONE!\nBuild the highest overhead streak · 1.5× coin rewards`;
      this.warningTimer = 4.8;
      sound.playWarning();
      this.setStatus('FFA Blitz Active!');
      this.emitSnapshot(true);
      return;
    }

    this.deployWave(def.internalDiff, Math.max(1, Math.floor(startWaveNum)), mode);
  }

  public startWave(diff: DifficultyId, startWaveNum = 1): void {
    sound.unlock();
    this.stopWave();
    this.resetPlayer();
    const mappedMode: GameModeId = diff === 'Impossible' ? 'boss' : 'wave';
    this.gameMode = mappedMode;
    this.deployWave(diff, Math.max(1, Math.floor(startWaveNum)), mappedMode);
  }

  private deployWave(diff: DifficultyId, wave: number, modeOverride?: GameModeId): void {
    const firstBattleWave = !this.battleActive;
    this.inDuelRoom = false;
    this.duelArena?.setActive(false);
    this.scene.background = new THREE.Color('#8cb4dc');
    this.scene.fog = new THREE.FogExp2('#9ebee0', 0.0046);
    this.gameMode = modeOverride ?? this.gameMode ?? 'wave';
    this.currentDiff = diff;
    this.diffSettings = DIFFICULTIES[diff];
    this.waveNumber = wave;
    this.nextWaveTimer = 0;
    const isBoss = this.gameMode === 'boss';
    const baseCount = isBoss ? 6 : 8;
    const count = baseCount + Math.floor((wave - 1) * (isBoss ? 2 : 3));
    this.toSpawn = count;
    this.enemiesKilled = 0;
    this.enemiesTarget = count;
    this.inWave = true;
    this.battleActive = true;
    this.cutscene = false;
    this.spawnAcc = 0;
    this.abilityCd = 0;
    this.slideCd = 0;
    this.menuOpen = false;
    this.lockerOpen = false;
    this.shopOpen = false;
    this.adminOpen = false;
    const modeMult = GAME_MODES[this.gameMode].rewardMult;
    const reward = Math.round(getWaveKillReward(diff, wave) * modeMult);
    if (isBoss) {
      this.warningText = `BOSS RUSH — WAVE ${wave} (${count} ARMORED CHAMPIONS)\n2.5× Coin Payouts · +${reward.toLocaleString()} coins/kill`;
      this.warningTimer = 5.5;
    } else if (firstBattleWave) {
      this.shakeTimer = 2.1;
      this.warningText =
        `WARNING: INFINITE WAVE ${wave} — GROUND BREAKING!\n` +
        `Battle Royale arena rising · All civilians hiding · +${reward.toLocaleString()} coins/kill`;
      this.warningTimer = 6.5;
    } else {
      this.warningText =
        `WARNING: WAVE ${wave} — ${count} ENEMIES INCOMING!\n` +
        `Endless scaling · +${reward.toLocaleString()} coins/kill`;
      this.warningTimer = 4.6;
    }
    this.damageFlash = 0.45;
    sound.playWarning();
    this.setStatus(isBoss ? `Boss Rush Wave ${wave}` : `Wave ${wave} started`);
    this.spawnBatch();
    this.emitSnapshot(true);
    const isCoarse =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    if (!isCoarse) {
      try {
        this.renderer.domElement.requestPointerLock?.();
      } catch {
        // Safe fallback
      }
    }
  }

  public stopWave(): void {
    this.clearAsuraTimers();
    this.asuraRunning = false;
    this.inWave = false;
    this.inDuelRoom = false;
    this.duelFriendName = '';
    this.duelRespawnQueue = [];
    this.duelArena?.setActive(false);
    this.scene.background = new THREE.Color('#8cb4dc');
    this.scene.fog = new THREE.FogExp2('#9ebee0', 0.0046);
    this.battleActive = false;
    this.waveNumber = 0;
    this.nextWaveTimer = 0;
    this.shakeTimer = 0;
    this.currentDiff = null;
    this.gameMode = null;
    this.toSpawn = 0;
    this.enemiesKilled = 0;
    this.enemiesTarget = 0;
    this.warningText = '';
    this.warningTimer = 0;
    this.worldTime = 1.0;
    this.bannerText = '';
    this.shadeColor = 'rgba(0,0,0,0)';
    while (this.wavesGroup.children.length > 0) {
      this.wavesGroup.remove(this.wavesGroup.children[0]);
    }
    this.bots = [];
    this.knives = [];
    this.smokes = [];
    this.stormRings = [];
    this.medkitsWorld = [];
    this.skillCutscene = null;
    this.guns?.resetAll();
  }

  public resetPlayer(): void {
    this.playerHealth = PLAYER_MAX_HEALTH;
    this.playerPos.copy(START_POS);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = 0;
    this.playerPitch = 0;
    this.slideTimer = 0;
    this.dashTimer = 0;
    this.throwCd = 0;
  }

  public openMenu(title = 'Paused — press P or choose a mode'): void {
    this.menuTitle = title;
    this.menuOpen = true;
    this.lockerOpen = false;
    this.shopOpen = false;
    this.adminOpen = false;
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.emitSnapshot(true);
  }

  public closeMenu(): void {
    this.menuOpen = false;
    this.emitSnapshot(true);
  }

  public openLocker(): void {
    this.lockerOpen = true;
    this.menuOpen = false;
    this.shopOpen = false;
    this.adminOpen = false;
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.emitSnapshot(true);
  }

  public closeLocker(): void {
    this.lockerOpen = false;
    this.emitSnapshot(true);
  }

  public openShop(): void {
    this.shopOpen = true;
    this.menuOpen = false;
    this.lockerOpen = false;
    this.adminOpen = false;
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.emitSnapshot(true);
  }

  public closeShop(): void {
    this.shopOpen = false;
    this.emitSnapshot(true);
  }

  public setAdminAccess(
    isAdmin: boolean,
    isSuperAdmin: boolean,
    permissions: AdminCommand[] = []
  ): void {
    this.adminAuthorized = isSuperAdmin || (isAdmin && permissions.length > 0);
    this.isSuperAdmin = isSuperAdmin;
    this.adminPermissions = isSuperAdmin ? [] : [...permissions];
    if (!this.adminAuthorized && this.adminOpen) {
      this.adminOpen = false;
    }
    this.emitSnapshot(true);
  }

  private hasAdminCommand(cmd: AdminCommand): boolean {
    return this.isSuperAdmin || (this.adminAuthorized && this.adminPermissions.includes(cmd));
  }

  private requireAdminCommand(cmd: AdminCommand): boolean {
    if (this.hasAdminCommand(cmd)) return true;
    this.adminMessage = `Permission denied: owner has not granted "${cmd}" command.`;
    this.showToast(`Command "${cmd}" is not allowed for your account.`, '#f87171');
    this.emitSnapshot(true);
    return false;
  }

  public setExternalModalOpen(open: boolean): void {
    this.externalModalOpen = open;
    if (open && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.emitSnapshot(true);
  }

  public spendCoins(amount: number): boolean {
    const cost = Math.max(0, Math.floor(amount));
    if (this.save.coins < cost) return false;
    this.save.coins -= cost;
    persistSave(this.save);
    this.emitSnapshot(true);
    return true;
  }

  public refundCoins(amount: number): void {
    const refund = Math.max(0, Math.floor(amount));
    this.save.coins += refund;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public getLocalPresence(): {
    x: number;
    y: number;
    z: number;
    yaw: number;
    health: number;
    kills: number;
    characterName: string;
    knifeLabel: string;
  } {
    return {
      x: this.playerPos.x,
      y: this.playerPos.y,
      z: this.playerPos.z,
      yaw: this.playerYaw,
      health: this.playerHealth,
      kills: this.enemiesKilled,
      characterName: this.save.equippedCharacter,
      knifeLabel: knifeName(this.save.equippedKnife),
    };
  }

  public syncRemotePlayers(
    members: Array<{
      uid: string;
      displayName: string;
      status: string;
      characterName: string;
      knifeLabel: string;
      x: number;
      y: number;
      z: number;
      yaw: number;
      kills?: number;
    }>,
    myUid: string | null
  ): void {
    const seen = new Set<string>();
    for (const m of members) {
      if (m.uid === myUid || m.status !== 'approved') continue;
      seen.add(m.uid);
      const streak = Math.max(0, Math.floor(Number(m.kills ?? 0)));
      const labelText = `${m.displayName} · ${streak}`;
      let actor = this.remotePlayers.get(m.uid);
      if (!actor) {
        const group = new THREE.Group();
        group.position.set(m.x, m.y, m.z);
        const rig = new RobloxRig3D(this.textures.contactShadow);
        rig.build(getCharacter(m.characterName));
        group.add(rig.root);
        const label = createStreakSprite(streak, m.displayName, '#38bdf8');
        label.position.set(0, 2.9, 0);
        label.scale.set(2.8, 0.82, 1);
        group.add(label);
        this.remoteGroup.add(group);
        actor = {
          group,
          rig,
          label,
          characterName: m.characterName,
          labelText,
          targetPos: new THREE.Vector3(m.x, m.y, m.z),
          targetYaw: m.yaw,
        };
        this.remotePlayers.set(m.uid, actor);
      } else {
        if (actor.characterName !== m.characterName) {
          actor.rig.build(getCharacter(m.characterName));
          actor.characterName = m.characterName;
        }
        if (actor.labelText !== labelText) {
          actor.group.remove(actor.label);
          actor.label.material.map?.dispose();
          actor.label.material.dispose();
          const nextLabel = createStreakSprite(streak, m.displayName, '#38bdf8');
          nextLabel.position.set(0, 2.9, 0);
          nextLabel.scale.set(2.8, 0.82, 1);
          actor.group.add(nextLabel);
          actor.label = nextLabel;
          actor.labelText = labelText;
        }
        actor.targetPos.set(m.x, m.y, m.z);
        actor.targetYaw = m.yaw;
      }
    }

    for (const [uid, actor] of this.remotePlayers.entries()) {
      if (!seen.has(uid)) {
        this.remoteGroup.remove(actor.group);
        actor.label.material.dispose();
        this.remotePlayers.delete(uid);
      }
    }
  }

  private animateRemotePlayers(dt: number): void {
    for (const actor of this.remotePlayers.values()) {
      const prevX = actor.group.position.x;
      const prevZ = actor.group.position.z;
      actor.group.position.x = THREE.MathUtils.damp(prevX, actor.targetPos.x, 8, dt);
      actor.group.position.y = THREE.MathUtils.damp(actor.group.position.y, actor.targetPos.y, 10, dt);
      actor.group.position.z = THREE.MathUtils.damp(prevZ, actor.targetPos.z, 8, dt);
      actor.group.rotation.y = THREE.MathUtils.damp(actor.group.rotation.y, actor.targetYaw, 10, dt);
      const speed = Math.hypot(actor.group.position.x - prevX, actor.group.position.z - prevZ) / Math.max(0.001, dt);
      actor.rig.animate(dt, speed, false, false);
    }
  }

  public openAdmin(): void {
    if (!this.adminAuthorized) {
      this.showToast('Admin Access is locked to the owner and granted admins.', '#f87171');
      this.emitSnapshot(true);
      return;
    }
    this.adminOpen = true;
    this.menuOpen = false;
    this.lockerOpen = false;
    this.shopOpen = false;
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.emitSnapshot(true);
  }

  public closeAdmin(): void {
    this.adminOpen = false;
    this.emitSnapshot(true);
  }

  public buyOrUpgradeArmor(count = 1): void {
    sound.unlock();
    const steps = Math.max(1, Math.min(10000, Math.floor(count)));
    const cost = getBulkUpgradeCost(getArmorUpgradeCost, this.save.armorLevel, steps);
    if (this.save.coins < cost) {
      this.shopMessage = `Need ${cost.toLocaleString()} coins to upgrade Armor +${steps}.`;
      this.emitSnapshot(true);
      return;
    }
    this.save.coins -= cost;
    this.save.armorLevel += steps;
    const maxArm = getArmorMax(this.save.armorLevel);
    this.save.armorHp = maxArm;
    sound.playCrateOpen(this.save.armorLevel >= 3 ? 3 : 1);
    this.shopMessage = `Armor upgraded to Level ${this.save.armorLevel.toLocaleString()}! (${maxArm.toLocaleString()} max armor, fully restored)`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public repairArmor(): void {
    sound.unlock();
    const maxArm = getArmorMax(this.save.armorLevel);
    if (this.save.armorLevel <= 0) {
      this.shopMessage = 'Buy Armor Level 1 first!';
      this.emitSnapshot(true);
      return;
    }
    if (this.save.armorHp >= maxArm) {
      this.shopMessage = 'Armor is already at full durability.';
      this.emitSnapshot(true);
      return;
    }
    const cost = getArmorRepairCost(this.save.armorHp, maxArm);
    if (this.save.coins < cost) {
      this.shopMessage = `Need ${cost.toLocaleString()} coins to repair Armor.`;
      this.emitSnapshot(true);
      return;
    }
    this.save.coins -= cost;
    this.save.armorHp = maxArm;
    sound.playStick(true);
    this.shopMessage = `Armor repaired to ${maxArm}/${maxArm}!`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public healPlayer(): void {
    sound.unlock();
    if (this.playerHealth >= PLAYER_MAX_HEALTH) {
      this.shopMessage = 'Health is already full.';
      this.emitSnapshot(true);
      return;
    }
    if (this.save.coins < HEAL_HP_COST) {
      this.shopMessage = `Need ${HEAL_HP_COST} coins to heal HP.`;
      this.emitSnapshot(true);
      return;
    }
    this.save.coins -= HEAL_HP_COST;
    this.playerHealth = PLAYER_MAX_HEALTH;
    sound.playCrateOpen(1);
    this.shopMessage = 'Health fully healed (100/100)!';
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public upgradeDamage(count = 1): void {
    sound.unlock();
    const steps = Math.max(1, Math.min(10000, Math.floor(count)));
    const cost = getBulkUpgradeCost(getDamageUpgradeCost, this.save.damageLevel, steps);
    if (this.save.coins < cost) {
      this.shopMessage = `Need ${cost.toLocaleString()} coins to upgrade Damage +${steps}.`;
      this.emitSnapshot(true);
      return;
    }
    this.save.coins -= cost;
    this.save.damageLevel += steps;
    sound.playCrateOpen(this.save.damageLevel >= 4 ? 4 : 2);
    this.shopMessage = `Knife & Storm Damage upgraded to Level ${this.save.damageLevel.toLocaleString()}!`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public upgradeGuns(count = 1): void {
    sound.unlock();
    const steps = Math.max(1, Math.min(10000, Math.floor(count)));
    const cost = getBulkUpgradeCost(getGunUpgradeCost, this.save.gunLevel, steps);
    if (this.save.coins < cost) {
      this.shopMessage = `Need ${cost.toLocaleString()} coins to upgrade Defense Guns +${steps}.`;
      this.emitSnapshot(true);
      return;
    }
    this.save.coins -= cost;
    this.save.gunLevel += steps;
    this.guns?.setLevel(this.save.gunLevel);
    sound.playCrateOpen(this.save.gunLevel >= 4 ? 4 : 2);
    this.shopMessage = `All 6 Defense Guns upgraded to Level ${this.save.gunLevel.toLocaleString()}!`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public repairAllGuns(): void {
    sound.unlock();
    if (!this.guns) return;
    const cost = this.guns.getTotalRepairCost();
    if (cost <= 0) {
      this.shopMessage = 'All 6 Defense Guns are already at full HP.';
      this.emitSnapshot(true);
      return;
    }
    if (this.save.coins < cost) {
      this.shopMessage = `Need ${cost.toLocaleString()} coins to repair all Defense Guns.`;
      this.emitSnapshot(true);
      return;
    }
    this.save.coins -= cost;
    this.guns.repairAll();
    sound.playStick(true);
    this.shopMessage = `All 6 Defense Guns repaired to full HP! (-${cost.toLocaleString()} coins)`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public rollSkill(free = false): void {
    sound.unlock();
    if (free && !this.requireAdminCommand('skills')) return;
    if (!free && this.save.coins < SKILL_ROLL_COST) {
      this.lockerInfo = `Need ${SKILL_ROLL_COST.toLocaleString()} coins to roll a skill.`;
      this.emitSnapshot(true);
      return;
    }
    if (!free) {
      this.save.coins -= SKILL_ROLL_COST;
    }
    const rolled = rollRandomAbility();
    if (!this.save.ownedAbilities.includes(rolled)) {
      this.save.ownedAbilities.push(rolled);
    }
    this.save.abilityUses[rolled] = SKILL_MAX_USES;
    this.save.equippedAbility = rolled;
    sound.playCrateOpen(ABILITIES[rolled].rarity);
    this.lastRolledSkill = { rolledId: rolled, timestamp: Date.now() };
    const msg = `Rolled skill: ${ABILITIES[rolled].name} (${RARITY_NAMES[ABILITIES[rolled].rarity]}) — ${SKILL_MAX_USES}/${SKILL_MAX_USES} uses ready!`;
    this.lockerInfo = msg;
    this.adminMessage = msg;
    this.showToast(msg, RARITY_COLORS[ABILITIES[rolled].rarity]);
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public clearSkillRollCutscene(): void {
    if (this.lastRolledSkill) {
      this.lastRolledSkill = null;
      this.emitSnapshot(true);
    }
  }

  // ================= Admin Access Actions =================

  public adminAddCoins(amount: number): void {
    if (!this.requireAdminCommand('coins')) return;
    sound.unlock();
    const safe = Math.max(1, Math.min(MAX_COINS, Math.floor(amount)));
    this.save.coins = Math.min(MAX_COINS, this.save.coins + safe);
    sound.playCrateOpen(1);
    this.adminMessage = `Added +${safe.toLocaleString()} coins (Balance: ${this.save.coins.toLocaleString()}).`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public adminSetLevels(target: 'armor' | 'damage' | 'guns' | 'all', level: number): void {
    if (!this.requireAdminCommand('levels')) return;
    sound.unlock();
    const lv = Math.max(1, Math.min(1_000_000, Math.floor(level)));
    if (target === 'armor' || target === 'all') {
      this.save.armorLevel = lv;
      this.save.armorHp = getArmorMax(lv);
    }
    if (target === 'damage' || target === 'all') {
      this.save.damageLevel = lv;
    }
    if (target === 'guns' || target === 'all') {
      this.save.gunLevel = lv;
      this.guns?.setLevel(lv);
    }
    sound.playCrateOpen(4);
    const label = target === 'all' ? 'Armor, Damage & Guns' : target === 'armor' ? 'Armor' : target === 'damage' ? 'Damage' : 'Defense Guns';
    this.adminMessage = `Set ${label} to Level ${lv.toLocaleString()}!`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public adminStartWave(waveNum: number, diff?: DifficultyId): void {
    if (!this.requireAdminCommand('waves')) return;
    sound.unlock();
    const w = Math.max(1, Math.min(1_000_000, Math.floor(waveNum)));
    const chosenDiff = diff ?? this.currentDiff ?? 'Normal';
    this.startWave(chosenDiff, w);
    this.showToast(`Jumped to ${chosenDiff} Wave ${w.toLocaleString()}!`, '#c4b5fd');
  }

  public adminGiveCrate(rarity: number): void {
    if (!this.requireAdminCommand('crates')) return;
    sound.unlock();
    const r = Math.max(0, Math.min(RARITY_NAMES.length - 1, Math.floor(rarity)));
    this.save.crates.push(r);
    sound.playCrateOpen(r);
    this.adminMessage = `Granted 1 ${RARITY_NAMES[r]} crate (${this.save.crates.length} in stock).`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public adminGiveRandomCrates(count: number): void {
    if (!this.requireAdminCommand('crates')) return;
    sound.unlock();
    const n = Math.max(1, Math.min(50, Math.floor(count)));
    for (let i = 0; i < n; i++) {
      this.save.crates.push(rollRarity());
    }
    sound.playCrateOpen(3);
    this.adminMessage = `Granted ${n} random crates (${this.save.crates.length} in stock).`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public adminGiveKnifeSkin(typeIdx: number, skinIdx: number): void {
    if (!this.requireAdminCommand('weapons')) return;
    sound.unlock();
    const t = Math.max(0, Math.min(KNIFE_TYPES.length - 1, Math.floor(typeIdx)));
    const s = Math.max(0, Math.min(SKINS.length - 1, Math.floor(skinIdx)));
    const entry = { type: t, skin: s };
    if (!this.save.inventory.some((e) => sameKnife(e, entry))) {
      this.save.inventory.push(entry);
    }
    this.save.equippedKnife = { ...entry };
    this.refreshViewmodel();
    sound.playCrateOpen(SKINS[s].rarity);
    this.adminMessage = `Granted & equipped ${knifeName(entry)}.`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public adminUnlockAllKnives(): void {
    if (!this.requireAdminCommand('weapons')) return;
    sound.unlock();
    for (let t = 0; t < KNIFE_TYPES.length; t++) {
      for (let s = 0; s < SKINS.length; s++) {
        const entry = { type: t, skin: s };
        if (!this.save.inventory.some((e) => sameKnife(e, entry))) {
          this.save.inventory.push(entry);
        }
      }
    }
    sound.playCrateOpen(4);
    this.adminMessage = `Unlocked all ${KNIFE_TYPES.length * SKINS.length} knife & skin combos!`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public adminGiveCharacter(name: string): void {
    if (!this.requireAdminCommand('characters')) return;
    sound.unlock();
    const ch = getCharacter(name, this.save.customCharacter);
    if (!this.save.ownedCharacters.includes(ch.name)) {
      this.save.ownedCharacters.push(ch.name);
    }
    this.save.equippedCharacter = ch.name;
    this.refreshShowcase();
    sound.playCrateOpen(ch.rarity);
    this.adminMessage = `Granted & equipped character skin: ${ch.name}.`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public adminUnlockAllCharacters(): void {
    if (!this.requireAdminCommand('characters')) return;
    sound.unlock();
    for (const ch of CHARACTERS) {
      if (!this.save.ownedCharacters.includes(ch.name)) {
        this.save.ownedCharacters.push(ch.name);
      }
    }
    sound.playCrateOpen(4);
    this.adminMessage = `Unlocked all ${CHARACTERS.length} character skins!`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public adminGiveAbility(id: AbilityId): void {
    if (!this.requireAdminCommand('skills')) return;
    sound.unlock();
    if (!this.save.ownedAbilities.includes(id)) {
      this.save.ownedAbilities.push(id);
    }
    this.save.abilityUses[id] = SKILL_MAX_USES;
    this.save.equippedAbility = id;
    this.abilityCd = 0;
    sound.playCrateOpen(ABILITIES[id].rarity);
    this.adminMessage = `Granted & equipped ${ABILITIES[id].name} (${SKILL_MAX_USES}/${SKILL_MAX_USES} uses).`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public adminRefillCurrentAbility(): void {
    if (!this.requireAdminCommand('skills')) return;
    sound.unlock();
    const ab = this.save.equippedAbility;
    if (!ab) {
      this.adminMessage = 'No skill equipped — grant a skill below first.';
      this.emitSnapshot(true);
      return;
    }
    this.save.abilityUses[ab] = SKILL_MAX_USES;
    this.abilityCd = 0;
    sound.playCrateOpen(1);
    this.adminMessage = `Refilled ${ABILITIES[ab].name} to ${SKILL_MAX_USES}/${SKILL_MAX_USES} uses.`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public adminFullRepairAndHeal(): void {
    if (!this.requireAdminCommand('repair')) return;
    sound.unlock();
    this.playerHealth = PLAYER_MAX_HEALTH;
    const maxArm = getArmorMax(this.save.armorLevel);
    if (this.save.armorLevel > 0) this.save.armorHp = maxArm;
    this.guns?.repairAll();
    this.abilityCd = 0;
    this.slideCd = 0;
    sound.playCrateOpen(2);
    this.adminMessage = 'Full HP, Armor, Defense Guns, and cooldowns restored!';
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public adminUnlockAll(): void {
    if (!this.requireAdminCommand('unlockAll')) return;
    sound.unlock();
    this.save.coins += 50000;
    for (let i = 0; i < RARITY_NAMES.length; i++) this.save.crates.push(i);
    for (let t = 0; t < KNIFE_TYPES.length; t++) {
      for (let s = 0; s < SKINS.length; s++) {
        const entry = { type: t, skin: s };
        if (!this.save.inventory.some((e) => sameKnife(e, entry))) {
          this.save.inventory.push(entry);
        }
      }
    }
    for (const ch of CHARACTERS) {
      if (!this.save.ownedCharacters.includes(ch.name)) {
        this.save.ownedCharacters.push(ch.name);
      }
    }
    for (const ab of Object.keys(ABILITIES) as AbilityId[]) {
      if (!this.save.ownedAbilities.includes(ab)) {
        this.save.ownedAbilities.push(ab);
      }
      this.save.abilityUses[ab] = SKILL_MAX_USES;
    }
    if (!this.save.equippedAbility) this.save.equippedAbility = 'asura';
    sound.playCrateOpen(4);
    this.adminMessage = 'Unlocked ALL skins, characters, skills (10/10 uses), +50,000 coins & 5 crates!';
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public buyChest(chestRarity: number): void {
    sound.unlock();
    const r = Math.max(0, Math.min(CHEST_DEFS.length - 1, Math.floor(chestRarity)));
    const chest = CHEST_DEFS[r];
    if (this.save.coins < chest.price) {
      this.lockerInfo = `Need ${chest.price.toLocaleString()} coins to buy a ${chest.name}.`;
      this.emitSnapshot(true);
      return;
    }
    this.save.coins -= chest.price;
    this.save.crates.push(r);
    sound.playCrateOpen(Math.max(0, r - 1));
    this.lockerInfo = `Purchased 1 ${chest.name} (${RARITY_NAMES[r]})! Click Open to unbox.`;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public openChest(chestRarity?: number): void {
    sound.unlock();
    if (this.save.crates.length === 0) {
      this.lockerInfo = 'No chests in stock yet. Buy one below or defeat bots for an 8% drop chance per kill.';
      this.emitSnapshot(true);
      return;
    }
    let idx = -1;
    if (typeof chestRarity === 'number') {
      idx = this.save.crates.indexOf(chestRarity);
      if (idx === -1) {
        this.lockerInfo = `You have no ${RARITY_NAMES[chestRarity]} chests in stock.`;
        this.emitSnapshot(true);
        return;
      }
    } else {
      // Open the highest-tier chest in stock first
      let best = -1;
      for (let i = 0; i < this.save.crates.length; i++) {
        if (this.save.crates[i] > best) {
          best = this.save.crates[i];
          idx = i;
        }
      }
    }
    if (idx < 0) return;

    const crateTier = this.save.crates.splice(idx, 1)[0];
    const chest = CHEST_DEFS[crateTier] ?? CHEST_DEFS[0];
    const drop = rollChestDrop(crateTier, this.save.pity);
    this.save.pity = drop.nextPity;
    const r = drop.rarity;
    sound.playCrateOpen(r);

    const typeIdx = Math.floor(Math.random() * KNIFE_TYPES.length);
    const skinPool: number[] = [];
    SKINS.forEach((s, i) => {
      if (s.rarity === r) skinPool.push(i);
    });
    const skinIdx = skinPool.length > 0
      ? skinPool[Math.floor(Math.random() * skinPool.length)]
      : Math.floor(Math.random() * SKINS.length);

    const entry = { type: typeIdx, skin: skinIdx };
    const alreadyOwned = this.save.inventory.some((e) => sameKnife(e, entry));
    if (!alreadyOwned) {
      this.save.inventory.push(entry);
    }

    const oddsInfo = computeChestPullOdds(
      drop.effectiveOdds,
      r,
      KNIFE_TYPES.length,
      skinPool.length
    );

    const pityNote =
      drop.pityTriggered === 'mythic'
        ? ' [MYTHIC PITY!]'
        : drop.pityTriggered === 'legendary'
          ? ' [LEGENDARY PITY!]'
          : drop.pityTriggered === 'epic'
            ? ' [EPIC+ PITY!]'
            : '';

    const extraLines: string[] = [];
    const lines = [`Opened ${chest.name} → ${knifeName(entry)} (${RARITY_NAMES[r]} · ${oddsInfo.oneInRarity})${pityNote}`];
    let fresh = !alreadyOwned;

    const ab = abilityForRarity(r);
    if (ab) {
      const hadIt = this.save.ownedAbilities.includes(ab);
      if (!hadIt) {
        this.save.ownedAbilities.push(ab);
        this.save.abilityUses[ab] = SKILL_MAX_USES;
        if (!this.save.equippedAbility) this.save.equippedAbility = ab;
        const msg = `New skill: ${ABILITIES[ab].name} (${SKILL_MAX_USES}/${SKILL_MAX_USES} uses)`;
        lines.push(msg);
        extraLines.push(msg);
        fresh = true;
      } else if ((this.save.abilityUses[ab] ?? 0) < SKILL_MAX_USES) {
        this.save.abilityUses[ab] = SKILL_MAX_USES;
        const msg = `Refilled skill: ${ABILITIES[ab].name} (${SKILL_MAX_USES}/${SKILL_MAX_USES} uses)`;
        lines.push(msg);
        extraLines.push(msg);
        fresh = true;
      }
    }

    for (const ch of CHARACTERS) {
      if (ch.rarity === r && !this.save.ownedCharacters.includes(ch.name)) {
        this.save.ownedCharacters.push(ch.name);
        const msg = `New character: ${ch.name}`;
        lines.push(msg);
        extraLines.push(msg);
        fresh = true;
        break;
      }
    }

    if (alreadyOwned) {
      const refund = getDuplicateKnifeRefund(crateTier);
      this.save.coins += refund;
      const msg = `Duplicate knife refund (70% of ${chest.name}): +${refund.toLocaleString()} coins`;
      lines.push(msg);
      extraLines.push(msg);
    } else if (!fresh) {
      this.save.coins += DUPLICATE_REFUND;
      const msg = `Duplicate bonus: +${DUPLICATE_REFUND} coins`;
      lines.push(msg);
      extraLines.push(msg);
    }

    this.lastUnboxedKnife = {
      entry,
      chestRarity: crateTier,
      rolledRarity: r,
      pityTriggered: drop.pityTriggered,
      rarityPct: oddsInfo.rarityPct,
      oneInRarity: oddsInfo.oneInRarity,
      exactItemPct: oddsInfo.exactItemPct,
      oneInExactItem: oddsInfo.oneInExactItem,
      extraLines,
      showCutscene: true,
      timestamp: Date.now(),
    };

    this.lockerInfo = lines.join('\n');
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public clearChestCutscene(): void {
    if (this.lastUnboxedKnife && this.lastUnboxedKnife.showCutscene) {
      this.lastUnboxedKnife = { ...this.lastUnboxedKnife, showCutscene: false };
      this.emitSnapshot(true);
    }
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public triggerThrow(): void {
    if (this.isMenusOpen() || this.cutscene) return;
    sound.unlock();
    this.throwKnife();
  }

  public triggerJump(): void {
    if (this.isMenusOpen() || this.cutscene) return;
    sound.unlock();
    this.touchJumpQueued = true;
  }

  public triggerSlide(): void {
    if (this.isMenusOpen() || this.cutscene) return;
    sound.unlock();
    this.touchSlideQueued = true;
  }

  public triggerStorm(): void {
    if (this.isMenusOpen() || this.cutscene) return;
    sound.unlock();
    this.useStorm();
  }

  public triggerAbility(): void {
    if (this.isMenusOpen() || this.cutscene) return;
    sound.unlock();
    this.useAbility();
  }

  public triggerInteract(): void {
    if (this.isMenusOpen() || this.cutscene) return;
    sound.unlock();
    this.interact();
  }

  public openCrate(): void {
    this.openChest();
  }

  public equipAbility(id: AbilityId): void {
    if (!this.save.ownedAbilities.includes(id) || (this.save.abilityUses[id] ?? 0) <= 0) {
      this.lockerInfo = 'That skill has no uses left — roll it again!';
      this.emitSnapshot(true);
      return;
    }
    this.save.equippedAbility = id;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public equipCharacter(name: string): void {
    this.save.equippedCharacter = name;
    this.refreshShowcase();
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public saveCustomCharacter(custom: CharacterDef): void {
    sound.unlock();
    const normalized = normalizeCustomCharacter(custom);
    this.save.customCharacter = normalized;
    if (!this.save.ownedCharacters.includes(CUSTOM_CHAR_NAME)) {
      this.save.ownedCharacters.unshift(CUSTOM_CHAR_NAME);
    }
    this.save.equippedCharacter = CUSTOM_CHAR_NAME;
    this.refreshShowcase();
    sound.playCrateOpen(4);
    this.setStatus('Custom character skin saved & equipped!');
    this.lockerInfo = 'Custom character skin saved & equipped on your plaza pedestal!';
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public equipKnife(index: number): void {
    const entry = this.save.inventory[index];
    if (!entry) return;
    this.save.equippedKnife = { type: entry.type, skin: entry.skin };
    this.refreshViewmodel();
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public toggleMute(): void {
    sound.muted = !sound.muted;
    this.emitSnapshot(true);
  }

  private refreshShowcase(): void {
    this.showcaseRig.build(getCharacter(this.save.equippedCharacter, this.save.customCharacter));
  }

  private refreshViewmodel(): void {
    if (this.viewmodelMesh) {
      this.handGroup.remove(this.viewmodelMesh);
    }
    const t = KNIFE_TYPES[this.save.equippedKnife.type] ?? KNIFE_TYPES[0];
    const s = SKINS[this.save.equippedKnife.skin] ?? SKINS[0];
    const v = createKnifeVisual(t, s);
    this.viewmodelMesh = v;
    this.handGroup.add(v);
  }

  private setStatus(text: string): void {
    this.statusText = text;
    this.statusTimer = 2.6;
  }

  private showToast(text: string, color: string): void {
    this.toastText = text;
    this.toastColor = color;
    this.toastTimer = 2.8;
  }

  private emitSnapshot(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastSnapshotTime < 60) return;
    this.lastSnapshotTime = now;

    const npc = !this.isMenusOpen() && !this.cutscene ? this.nearestNpc() : null;
    const aliveBots = this.bots.filter((b) => !b.dead).length;
    const effectiveShade = this.damageFlash > 0.05
      ? `rgba(220, 38, 38, ${(this.damageFlash * 0.35).toFixed(2)})`
      : this.shadeColor;

    const equippedAb = this.save.equippedAbility;
    const abilityUsesLeft = equippedAb ? (this.save.abilityUses[equippedAb] ?? 0) : 0;

    this.onSnapshot({
      health: this.playerHealth,
      maxHealth: PLAYER_MAX_HEALTH,
      armorHp: this.save.armorHp,
      armorMax: getArmorMax(this.save.armorLevel),
      armorLevel: this.save.armorLevel,
      damageLevel: this.save.damageLevel,
      gunLevel: this.save.gunLevel,
      gunsAlive: this.guns ? this.guns.getAliveCount() : 6,
      gunsTotal: this.guns ? this.guns.getTotalCount() : 6,
      gunsRepairCost: this.guns ? this.guns.getTotalRepairCost() : 0,
      coins: this.save.coins,
      inWave: this.inWave,
      battleActive: this.battleActive,
      waveNumber: this.waveNumber,
      waveKillReward: this.currentDiff ? Math.round(getWaveKillReward(this.currentDiff, Math.max(1, this.waveNumber)) * (this.gameMode ? GAME_MODES[this.gameMode].rewardMult : 1)) : 100,
      nextWaveIn: this.nextWaveTimer,
      difficulty: this.currentDiff,
      gameMode: this.gameMode,
      inDuelRoom: this.inDuelRoom,
      duelStreak: this.duelStreak,
      duelFriendName: this.duelFriendName,
      botsLeft: aliveBots + this.toSpawn,
      enemiesKilled: this.enemiesKilled,
      enemiesTarget: this.enemiesTarget,
      stormCharges: this.stormCharges,
      killProgress: this.killProgress,
      killsPerStorm: KILLS_PER_STORM,
      equippedAbility: equippedAb,
      abilityUsesLeft,
      abilityMaxUses: SKILL_MAX_USES,
      abilityCooldown: this.abilityCd,
      slideCooldown: this.slideCd,
      promptText: npc ? npc.prompt : '',
      statusText: this.statusText,
      warningText: this.warningText,
      toastText: this.toastText,
      toastColor: this.toastColor,
      dialogueSpeaker: this.dialogueSpeaker,
      dialogueText: this.dialogueText,
      bannerText: this.bannerText,
      shadeColor: effectiveShade,
      menuOpen: this.menuOpen,
      menuTitle: this.menuTitle,
      lockerOpen: this.lockerOpen,
      lockerInfo: this.lockerInfo,
      shopOpen: this.shopOpen,
      shopMessage: this.shopMessage,
      adminOpen: this.adminOpen,
      adminMessage: this.adminMessage,
      adminAuthorized: this.adminAuthorized,
      isSuperAdmin: this.isSuperAdmin,
      adminPermissions: [...this.adminPermissions],
      pointerLocked: this.pointerLocked,
      hitMarker: this.hitMarker,
      muted: sound.muted,
      medkits: this.save.medkits,
      armorNeedsRepair: this.save.armorLevel > 0 && this.save.armorHp < getArmorMax(this.save.armorLevel),
      turretsNeedRepair: (this.guns ? this.guns.getTotalRepairCost() : 0) > 0,
      totalRepairCostR:
        (this.save.armorLevel > 0 && this.save.armorHp < getArmorMax(this.save.armorLevel)
          ? getArmorRepairCost(this.save.armorHp, getArmorMax(this.save.armorLevel))
          : 0) + (this.guns ? this.guns.getTotalRepairCost() : 0),
      skillCutscene: this.skillCutscene
        ? {
            id: this.skillCutscene.id,
            name: this.skillCutscene.name,
            subtitle: this.skillCutscene.subtitle,
            color: this.skillCutscene.color,
            accent: this.skillCutscene.accent,
            progress: Math.min(1, this.skillCutscene.elapsed / Math.max(0.01, this.skillCutscene.duration)),
            duration: this.skillCutscene.duration,
            isPreview: this.skillCutscene.isPreview,
          }
        : null,
      lastUnboxedKnife: this.lastUnboxedKnife,
      lastRolledSkill: this.lastRolledSkill,
      save: {
        ...this.save,
        crates: [...this.save.crates],
        inventory: this.save.inventory.map((e) => ({ ...e })),
        equippedKnife: { ...this.save.equippedKnife },
        ownedAbilities: [...this.save.ownedAbilities],
        abilityUses: { ...this.save.abilityUses },
        ownedCharacters: [...this.save.ownedCharacters],
        customCharacter: this.save.customCharacter ? { ...this.save.customCharacter } : undefined,
        pity: { ...this.save.pity },
      },
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.clearAsuraTimers();

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    if (this.scene.environment) {
      this.scene.environment.dispose();
      this.scene.environment = null;
    }
    this.textures.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}

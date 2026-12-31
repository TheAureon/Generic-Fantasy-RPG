import * as THREE from 'three';
import { Input } from '../core/Input';
import { AudioSys, type Sfx } from '../core/Audio';
import { Terrain } from '../world/Terrain';
import { Collision } from '../world/Collision';
import { Sky, Water, Weather } from '../world/Sky';
import { ATMOS, Motes, installAtmosphere } from '../render/Atmosphere';
import { Shore } from '../world/Shore';
import { Vegetation } from '../world/Vegetation';
import { Structures, type LightSpec, type SpawnSpec } from '../world/Structures';
import { WINDOW_MAT } from '../world/Builder';
import { Dungeon, BARROW, CRYPT, THORNWALL, RIMEHOLD, IRONHOLD, dungeonAt } from '../world/Dungeon';
import { Isles } from '../world/Isles';
import { Coast } from '../world/Coast';
import { QuestMarkers } from './QuestMarkers';
import { Interior } from '../world/Interiors';
import { INTERIOR_IDS, interiorAt, type InteriorId } from '../world/Dungeon';
import { Bounties } from './Bounties';
import { Hazards } from './Hazards';
import { addVariety } from './Variety';
import { Juice } from './Juice';
import { Goals } from './Goals';
import { Effects } from '../render/Effects';
import { Projectiles } from '../entities/Projectiles';
import { Player } from '../entities/Player';
import { Enemy } from '../entities/Enemy';
import { NPC } from '../entities/NPC';
import { Stats } from './Stats';
import { Inventory, HOTBAR_SIZE } from './Inventory';
import { QuestLog, type Reward } from './Quests';
import { UI } from '../ui/UI';
import { TouchControls, isTouchDevice } from '../ui/Touch';
import { NPCS, RUMOURS, type DTree } from '../data/npcs';
import { POIS, WATER_LEVEL, WORLD_HALF, LAKE } from '../data/world';
import { ITEMS, item } from '../data/items';
import { Fishing } from './Fishing';
import { Arena } from './Arena';
import { Roamers } from './Roamers';
import { questEvent, questTick, type QuestEvent } from '../data/quests';
import { SPELLS } from '../data/spells';
import { RECIPES } from '../data/recipes';
import { RACES, type RaceId } from '../data/skills';
import type { Container, Interactable, ItemStack, Notifier } from './types';
import { buildItemMesh } from '../render/ItemMeshes';
import { makePlayerBody, type Outfit } from '../render/Outfit';
import { boxGeo, mat, mesh } from '../render/Materials';
import { clamp } from '../core/math';
import { PostFX, type Quality } from '../render/PostFX';
import { endCullView, installLightSkips, installPixelCull, setCullView, updateVisibleMatrices } from '../render/Perf';
import { loadAssets, propObject } from '../render/Assets';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { setWorldTime } from '../render/Wind';
import { Breakables } from './Breakables';
import { GroundCover } from '../world/GroundCover';
import { Wildlife } from '../world/Wildlife';
import { Traveler } from '../entities/Traveler';
import { chance, generatedIn, pick, randi, randomGear, registerGenerated } from './Loot';
import { ENEMIES, type EnemyType } from '../data/enemies';

const SAVE_KEY = 'emberlands_save_v1';
const SETTINGS_KEY = 'emberlands_settings_v1';
const TIME_SCALE = 30; // game seconds per real second

export interface Settings {
  sensitivity: number;
  fov: number;
  volume: number;
  music: number;
  viewDistance: number;
  shadows: boolean;
  invertY: boolean;
  quality: Quality;
  /** 0 = off, 1 = full */
  screenShake: number;
  /** keep the health, magicka and stamina bars on screen all the time */
  alwaysShowBars: boolean;
  /** show the key-hints panel in the corner */
  keyHints: boolean;
}

interface PickupObj { id: string; item: string; qty: number; mesh: THREE.Object3D; it: Interactable; light?: LightSpec & { off?: boolean } }
interface ChestObj { id: string; mesh: THREE.Group; lid: THREE.Object3D; container: Container; it: Interactable }

const smoothstep01 = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const VEIN_NAME = { iron_ore: 'Iron Vein', silver_ore: 'Silver Vein', gold_ore: 'Gold Vein' } as const;

export class Game implements Notifier {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  input: Input;
  audio = new AudioSys();
  terrain!: Terrain;
  col!: Collision;
  sky!: Sky;
  weather!: Weather;
  motes!: Motes;
  shore!: Shore;
  shoreStats: Record<string, number> = {};
  water!: Water;
  vegetation!: Vegetation;
  groundCover!: GroundCover;
  wildlife!: Wildlife;
  structures!: Structures;
  dungeon!: Dungeon;
  crypt!: Dungeon;
  bounties: Bounties;
  breakables: Breakables;
  thornwall!: Dungeon;
  rimehold!: Dungeon;
  ironhold!: Dungeon;
  isles!: Isles;
  coast!: Coast;
  interiors: Interior[] = [];
  questMarks!: QuestMarkers;
  /** the door you came in by, for the shared house interiors */
  interiorDoor: string | null = null;
  get dungeons(): Dungeon[] { return [this.dungeon, this.crypt, this.thornwall, this.rimehold, this.ironhold, this.isles, this.coast, ...this.interiors]; }
  /** inside one of the towns' buildings */
  get inInterior() { return !!this.player?.indoor && interiorAt(this.player.pos.x) !== null; }
  /** in an open-air land over the sea (the Jade Isles or the Sunscale Coast): indoor for collision, outdoor for sky and light */
  get inIsles() { return !!this.player?.indoor && Math.abs(this.player.pos.x) > 3200; }
  get inCoast() { return !!this.player?.indoor && this.player.pos.x < -3200; }
  dungeonById(id: string | null) { return this.dungeons.find((d) => d.def.id === id) ?? this.dungeon; }
  dungeonGroup(x: number) { return this.dungeonById(dungeonAt(x)).group; }
  effects!: Effects;
  projectiles!: Projectiles;
  hazards!: Hazards;
  fishing!: Fishing;
  arena!: Arena;
  roamers!: Roamers;
  player!: Player;
  enemies: Enemy[] = [];
  npcs: NPC[] = [];
  stats = new Stats();
  inv = new Inventory();
  quests: QuestLog;
  ui!: UI;
  interactables: Interactable[] = [];
  pickups: PickupObj[] = [];
  chests: ChestObj[] = [];
  corpses = new Map<Enemy, Interactable>();
  juice = new Juice(this);
  goals = new Goals(this);
  merchants: Record<string, { stock: ItemStack[]; gold: number; restockDay: number }> = {};
  discovered = new Set<string>();
  collected = new Set<string>();
  flags: Record<string, boolean | number | string> = {};
  focus: Interactable | null = null;
  hours = 9;
  day = 1;
  time = 0;
  indoor = false;
  started = false;
  regionName = '';
  settings: Settings = { sensitivity: 1, fov: 70, volume: 0.7, music: 0.45, viewDistance: 760, shadows: true, invertY: false, quality: 'medium', screenShake: 1, alwaysShowBars: true, keyHints: true };
  post!: PostFX;
  private clock = new THREE.Clock();
  private lightPool: THREE.PointLight[] = [];
  private allLights: (LightSpec & { off?: boolean })[] = [];
  private outdoorGroups: THREE.Object3D[] = [];
  private menuT = 0;
  private autosaveT = 0;
  private preview: Outfit | null = null;
  private previewYaw = 0;
  private dropN = 0;
  private spawnSpecs: SpawnSpec[] = [];
  private spawnEnemies: (Enemy | null)[] = [];
  private respawnDay: number[] = [];
  private regionT = 0;
  private fadeBusy = false;

  /** phone or tablet: on-screen controls, lighter default graphics, capped render resolution */
  readonly touch = isTouchDevice();
  touchControls: TouchControls | null = null;

  constructor(canvas: HTMLCanvasElement) {
    if (this.touch) Object.assign(this.settings, { quality: 'low', viewDistance: 480, sensitivity: 1 });
    this.loadSettings();
    // Medium and High smooth edges in their own image (see PostFX); asking the browser to
    // smooth the canvas as well only cost memory and time. Low draws straight to it.
    this.smoothCanvas = this.settings.quality === 'low';
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.smoothCanvas, powerPreference: 'high-performance' });
    installLightSkips();
    installPixelCull();
    // render() works out the positions itself, for visible things only
    this.scene.matrixWorldAutoUpdate = false;
    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // The sun's shadow map is redrawn once per frame in render(). Left on automatic,
    // three.js redraws it for every scene render, which on High (ambient occlusion
    // renders the world a second time) meant drawing it twice a frame.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.autoClear = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.audio.onThunder = (d) => { if (this.player?.indoor) return; const fw = this.camera.getWorldDirection(new THREE.Vector3()); this.weather.strike(d, this.camera.position, (x, z) => this.terrain.heightAt(x, z), Math.atan2(fw.z, fw.x)); this.thunderFlash = 1 - d * 0.7; };
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, 1, 0.1, 1500);
    this.scene.fog = new THREE.Fog(0xa8c4e0, 60, this.settings.viewDistance);
    this.input = new Input(canvas);
    this.quests = new QuestLog(this);
    this.bounties = new Bounties(this);
    this.breakables = new Breakables(this);
    this.stats.setNotifier(this);
    this.quests.onReward = (r) => this.reward(r);
    this.stats.onLevelUp = () => { this.audio.play('levelup'); this.effects?.ring(this.player.pos, 0xffe080, 50, 1.4); this.juice.levelUp(this.stats.level); };
    this.inv.onChange = () => { if (this.player?.human) this.player.refreshEquipment(); };
    window.addEventListener('resize', () => this.resize());
    this.resize();
    canvas.addEventListener('click', () => {
      this.audio.init();
      if (this.started && !this.ui.captures) this.input.lock();
    });
    // pointer events so the character preview also turns with a finger
    let dragging = false, lastX = 0;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; });
    window.addEventListener('pointerup', () => { dragging = false; });
    window.addEventListener('pointercancel', () => { dragging = false; });
    window.addEventListener('pointermove', (e) => { if (dragging && this.preview) { this.previewYaw += (e.clientX - lastX) * 0.01; lastX = e.clientX; } });
    this.input.onKey = (code) => {
      if (!this.started || this.player?.dead) return;
      if (code === 'F5') { this.saveGame(); }
      if (code === 'F9') { if (this.saveExists()) { this.ui.close(); this.loadGame(); } }
    };
  }

  // ================================================================== setup
  async init() {
    this.ui = new UI(this);
    if (this.touch) this.touchControls = new TouchControls(this);
    this.ui.loading('Loading models...');
    await loadAssets((d, t) => this.ui.loading(`Loading models... ${d} / ${t}`));
    this.ui.loading('Shaping the land...');
    await frame();
    this.terrain = new Terrain();
    this.col = new Collision(this.terrain);
    this.ui.loading('Raising mountains...');
    await frame();
    this.terrain.build();
    this.scene.add(this.terrain.group);
    installAtmosphere();
    this.sky = new Sky(this.scene);
    this.motes = new Motes(this.scene);
    // soft environment reflections for metal armour and weapons
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();
    this.weather = new Weather(this.scene);
    this.water = new Water(this.scene, 900, this.terrain.heightTexture(), WORLD_HALF, (x0, z0, x1, z1, y) => this.terrain.anyBelow(x0, z0, x1, z1, y));
    this.ui.loading('Building Oakvale...');
    await frame();
    this.structures = new Structures(this.terrain, this.col);
    this.structures.build();
    this.scene.add(this.structures.group);
    this.dungeon = new Dungeon(this.col, BARROW);
    this.dungeon.build();
    this.scene.add(this.dungeon.group);
    this.crypt = new Dungeon(this.col, CRYPT);
    this.crypt.build();
    this.scene.add(this.crypt.group);
    this.thornwall = new Dungeon(this.col, THORNWALL);
    this.thornwall.build();
    this.scene.add(this.thornwall.group);
    this.rimehold = new Dungeon(this.col, RIMEHOLD);
    this.rimehold.build();
    this.scene.add(this.rimehold.group);
    this.ironhold = new Dungeon(this.col, IRONHOLD);
    this.ironhold.build();
    this.scene.add(this.ironhold.group);
    this.isles = new Isles(this.col);
    this.isles.build();
    this.scene.add(this.isles.group);
    for (const [k, v] of Object.entries(this.isles.spots)) this.structures.spots[k] = v;
    for (const id of INTERIOR_IDS) {
      const it = new Interior(this.col, id);
      it.build();
      this.scene.add(it.group);
      this.interiors.push(it);
      for (const [k, v] of Object.entries(it.spots)) this.structures.spots[k] = v;
    }
    this.coast = new Coast(this.col);
    this.coast.build();
    this.scene.add(this.coast.group);
    for (const [k, v] of Object.entries(this.coast.spots)) this.structures.spots[k] = v;
    for (const d of this.dungeons) for (const v of d.veins) this.structures.addIndoorVein(v.x, v.y, v.z, v.ore, d.group);
    this.ui.loading('Growing forests...');
    await frame();
    this.vegetation = new Vegetation(this.terrain, this.col);
    this.vegetation.build(this.structures.blocked);
    this.scene.add(this.vegetation.group);
    this.shore = new Shore(this.terrain);
    this.shoreStats = this.shore.build(this.structures.blocked);
    this.scene.add(this.shore.group);
    this.groundCover = new GroundCover(this.terrain, this.structures.blockedSmall);
    this.scene.add(this.groundCover.group);
    this.wildlife = new Wildlife(this);
    this.scene.add(this.wildlife.group);
    this.outdoorGroups = [this.terrain.group, this.vegetation.group, this.groundCover.group, this.structures.group, this.shore.group, this.water.mesh];
    this.effects = new Effects(this.scene);
    this.projectiles = new Projectiles(this);
    this.hazards = new Hazards(this);
    this.fishing = new Fishing(this);
    this.fishing.build();
    this.arena = new Arena(this);
    this.roamers = new Roamers(this);
    this.questMarks = new QuestMarkers(this);
    { const c = this.structures.spots.arenaCentre; this.arena.centre.set(c.x, this.terrain.heightAt(c.x, c.z), c.z); }
    for (let i = 0; i < 8; i++) {
      const l = new THREE.PointLight(0xffaa66, 0, 15, 1.6);
      this.scene.add(l);
      this.lightPool.push(l);
    }
    this.allLights = [...this.structures.lights, ...this.dungeons.flatMap((d) => d.lights)];
    this.ui.loading('Waking the villagers...');
    await frame();
    this.player = new Player(this);
    this.post = new PostFX(this.renderer, this.scene, this.camera, this.player.viewScene, this.settings.quality);
    this.sky.setShadowQuality(this.shadowSize());
    this.resize();
    this.buildWorldObjects();
    this.spawnSpecs = [...this.structures.spawns, ...this.dungeons.flatMap((d) => d.spawns)];
    this.spawnSpecs.push(...addVariety(this.spawnSpecs, this.terrain));
    this.clock.start();
    this.ui.openMain();
    this.loop();
  }

  private buildWorldObjects() {
    // chests
    for (const c of [...this.structures.chests, ...this.dungeons.flatMap((d) => d.chests)]) {
      const g = new THREE.Group();
      g.position.set(c.x, c.y, c.z);
      g.rotation.y = c.rot;
      const wood = mat(c.indoor ? 0x5a4a3a : 0x7a5230), metal = mat(0x8a8070);
      g.add(mesh(boxGeo(1.1, 0.55, 0.65), wood, 0, 0.28, 0));
      g.add(mesh(boxGeo(1.14, 0.08, 0.69), metal, 0, 0.2, 0));
      const lid = new THREE.Group();
      const model = propObject('chest', 0.85);
      if (model) {
        g.clear();
        g.add(model);
        lid.add(new THREE.Object3D());
      } else {
        lid.position.set(0, 0.55, -0.32);
        lid.add(mesh(boxGeo(1.1, 0.2, 0.65), wood, 0, 0.1, 0.32));
        lid.add(mesh(boxGeo(0.16, 0.14, 0.04), metal, 0, 0.02, 0.66));
      }
      g.add(lid);
      this.scene.add(g);
      if (c.indoor) this.dungeonGroup(c.x).add(g); else this.structures.group.add(g);
      this.col.addBox(c.x, c.z, 1.1, 0.65, c.rot, c.y, c.y + 0.75, true);
      const container: Container = { id: c.id, name: c.name, items: c.items.map((s) => ({ ...s })), gold: c.gold };
      const ch: ChestObj = { id: c.id, mesh: g, lid, container, it: null! };
      ch.it = this.addInteractable({
        id: c.id, kind: 'chest', pos: new THREE.Vector3(c.x, c.y + 0.5, c.z), radius: 2.2, verb: 'Open', name: c.name, indoor: !!c.indoor, enabled: true,
        action: () => {
          ch.lid.rotation.x = -1.2;
          this.audio.play('open');
          this.rollChest(ch.container);
          if (!ch.container.opened) { ch.container.opened = true; this.goals.onChestRolled(ch.container.items); }
          this.ui.openContainer(ch.container, () => { if (!ch.container.items.length && ch.container.gold <= 0) ch.it.name = `${c.name} (Empty)`; });
        },
      });
      this.chests.push(ch);
    }
    // smashable crates, barrels and pots
    this.breakables.build(this.structures.breakables, 'brk_');
    this.dungeons.forEach((d, i) => this.breakables.build(d.breakables, `brk_d${i}_`));
    // pickups
    for (const p of [...this.structures.pickups, ...this.dungeons.flatMap((d) => d.pickups)]) this.addPickup(p.id, p.item, p.qty, new THREE.Vector3(p.x, p.y, p.z), !!p.indoor);
    // doors
    for (const d of [...this.structures.doors, ...this.dungeons.flatMap((x) => x.doors)]) {
      this.addInteractable({
        id: d.id, kind: 'door', pos: new THREE.Vector3(d.x, d.y + 1, d.z), radius: d.id === 'inn_bed' ? 3 : 3.2, verb: d.verb, name: d.name, indoor: !!d.indoor, enabled: true,
        action: () => this.useDoor(d.id),
      });
    }
    // ore veins
    for (const v of this.structures.veins) {
      const it = this.addInteractable({
        id: v.id, kind: 'lever', pos: new THREE.Vector3(v.x, v.y + 0.8, v.z), radius: 2.8, verb: 'Mine', name: VEIN_NAME[v.ore], indoor: !!v.indoor, enabled: true,
        action: () => this.mineVein(v.id),
      });
      void it;
    }
    // lake wayshrines
    for (const w of this.structures.wayshrines) {
      this.addInteractable({
        id: w.id, kind: 'stone', pos: new THREE.Vector3(w.x, w.y + 1, w.z), radius: 3, verb: 'Pray', name: 'Defiled Wayshrine', indoor: false, enabled: true,
        action: () => this.prayAt(w.id),
      });
    }
    // crafting stations and the notice board
    for (const st of [...this.structures.stations, ...this.interiors.flatMap((i) => i.stations)]) {
      const names = { forge: 'Forge', alchemy: 'Alchemy Table', cooking: 'Cooking Pot' } as const;
      this.addInteractable({
        id: st.id, kind: 'lever', pos: new THREE.Vector3(st.x, st.y + 0.8, st.z), radius: 2.6, verb: 'Use', name: names[st.kind], indoor: 'indoor' in st && !!st.indoor, enabled: true,
        action: () => this.ui.openCrafting(st.kind),
      });
    }
    const bp = this.structures.board;
    this.addInteractable({
      id: 'notice_board', kind: 'lever', pos: new THREE.Vector3(bp.x, bp.y + 1.5, bp.z), radius: 2.8, verb: 'Read', name: 'Oakvale Notice Board', indoor: false, enabled: true,
      action: () => { this.bounties.refresh(); this.ui.openBoard(); },
    });
    // warden stones
    const stoneNames: Record<string, string> = { warrior: 'The Warrior Stone', mage: 'The Mage Stone', thief: 'The Thief Stone' };
    const stoneDesc: Record<string, string> = {
      warrior: 'Combat skills (One-Handed, Two-Handed, Block, Armour) improve 20% faster, and you deal 15% more melee damage.',
      mage: 'Magic skills improve 20% faster, spells are 15% stronger and magicka regenerates 25% faster.',
      thief: 'Sneak, Archery and Speech improve 20% faster, you are harder to detect, and arrows deal 10% more damage.',
    };
    for (const [k, pos] of Object.entries(this.structures.stonePositions)) {
      this.addInteractable({
        id: `stone_${k}`, kind: 'stone', pos: pos.clone().add(new THREE.Vector3(0, 1, 0)), radius: 3, verb: 'Touch', name: stoneNames[k], indoor: false, enabled: true,
        action: () => {
          const tree: DTree = {
            start: {
              text: `The ancient stone hums beneath your fingers. ${stoneDesc[k]}${this.stats.blessing && this.stats.blessing !== k ? ' Accepting will replace your current blessing.' : ''}`,
              options: [
                { text: this.stats.blessing === k ? 'You already bear this blessing.' : 'Accept the blessing.', end: true, if: () => true,
                  do: () => {
                    if (this.stats.blessing === k) return;
                    this.stats.blessing = k as 'warrior';
                    this.notify(`You received the blessing of the ${stoneNames[k].replace('The ', '')}.`, 'level');
                    this.audio.play('discover');
                    this.effects.ring(this.player.pos, 0xc8b8f0, 60, 1.5);
                    if (this.quests.stage('stones') === 0) this.quests.start('stones');
                    this.quests.complete('stones', { xp: 50 });
                  } },
                { text: 'Step away.', end: true },
              ],
            },
          };
          this.ui.openDialogue(stoneNames[k], 'Warden Stone', tree);
        },
      });
    }
    // NPCs + merchants
    for (const def of NPCS) {
      const spot = this.structures.spots[def.spot] ?? this.structures.spots.villageCenter;
      let s = spot;
      if (def.wander > 20) {
        // wanderers start somewhere in their own town, not in whichever village the dice pick
        const near = this.structures.villagePoints.filter((v) => Math.hypot(v.x - spot.x, v.z - spot.z) < 110);
        const pool = near.length ? near : this.structures.villagePoints;
        const p = pool[Math.floor(Math.random() * pool.length)];
        s = { x: p.x, z: p.z, rot: 0 };
      }
      const npc = new NPC(this, def, s);
      this.npcs.push(npc);
      if (def.merchant) this.merchants[def.id] = { stock: this.rollStock(def.merchant.stock), gold: def.merchant.gold, restockDay: 1 };
      this.addInteractable({
        id: `npc_${def.id}`, kind: 'npc', pos: npc.pos, radius: 3, verb: 'Talk', name: def.title ? `${def.name}, ${def.title}` : def.name, indoor: npc.indoor, enabled: true,
        action: () => this.talkTo(npc),
      });
    }
    // travellers on the roads
    for (const t of Traveler.spawnAll(this)) {
      this.npcs.push(t);
      const def = t.def;
      if (def.merchant) this.merchants[def.id] = { stock: this.rollStock(def.merchant.stock), gold: def.merchant.gold, restockDay: 1 };
      this.addInteractable({
        id: `npc_${def.id}`, kind: 'npc', pos: t.pos, radius: 3, verb: 'Talk', name: `${def.name}, ${def.title}`, indoor: false, enabled: true,
        action: () => this.talkTo(t),
      });
    }
  }

  addInteractable(i: Interactable) {
    this.interactables.push(i);
    return i;
  }

  addPickup(id: string, itemId: string, qty: number, pos: THREE.Vector3, indoor: boolean) {
    if (this.collected.has(id)) return;
    const def = item(itemId);
    const m = buildItemMesh(def);
    m.position.copy(pos);
    m.rotation.y = Math.random() * 6;
    if (def.type === 'weapon' || def.type === 'ammo') { m.rotation.z = Math.PI / 2; m.position.y += 0.08; }
    if (def.type === 'weapon') m.rotation.x = Math.PI / 2;
    if (indoor) this.dungeonGroup(pos.x).add(m); else this.scene.add(m);
    let light: PickupObj['light'];
    if (itemId === 'heart_crystal') {
      light = { x: pos.x, y: pos.y + 1, z: pos.z, color: 0xff4070, intensity: 3, dist: 10, flicker: false, night: false, indoor };
      this.allLights.push(light);
    }
    const po: PickupObj = { id, item: itemId, qty, mesh: m, light, it: null! };
    po.it = this.addInteractable({
      id, kind: 'pickup', pos: pos.clone().add(new THREE.Vector3(0, 0.3, 0)), radius: 2.2, verb: 'Take', name: qty > 1 ? `${def.name} (${qty})` : def.name, indoor, enabled: true,
      action: () => this.takePickup(po),
    });
    this.pickups.push(po);
  }

  private takePickup(po: PickupObj) {
    this.collected.add(po.id);
    po.mesh.parent?.remove(po.mesh);
    po.it.enabled = false;
    if (po.light) po.light.off = true;
    this.pickups.splice(this.pickups.indexOf(po), 1);
    this.interactables.splice(this.interactables.indexOf(po.it), 1);
    if (po.item === 'heart_crystal') {
      this.stats.crystals++;
      this.stats.fullRestore();
      this.audio.play('discover');
      this.effects.ring(this.player.pos, 0xff4070, 60, 1.5);
      this.notify('Vitality Crystal absorbed! Maximum health +15, stamina +5.', 'level');
    } else {
      this.giveItem(po.item, po.qty);
    }
    this.questEvent({ type: 'pickup', item: po.item });
  }

  // ================================================================= flows
  beginCreator() {
    this.started = false;
    const p = new THREE.Vector3(9, 0, 262);
    p.y = this.terrain.heightAt(p.x, p.z);
    if (!this.preview) {
      this.preview = makePlayerBody({ skin: 0xe0ac80, hair: 0x5a3a20, hairStyle: 1, beard: false, cloth: 0x6b5a3a }, RACES.human);
      this.preview.setWeapon('iron_sword');
      this.scene.add(this.preview.root);
    }
    this.preview.root.position.copy(p);
    this.preview.root.visible = true;
    this.hours = 10;
  }

  updateCreatorPreview(s: { race: RaceId; skin: number; hair: number; hairStyle: number; beard: boolean; cloth: number; body?: 'm' | 'f' }) {
    if (!this.preview) return;
    const r = RACES[s.race];
    const pos = this.preview.root.position.clone();
    this.scene.remove(this.preview.root);
    this.preview = makePlayerBody(s, r);
    this.preview.setWeapon('iron_sword');
    this.preview.root.position.copy(pos);
    this.scene.add(this.preview.root);
  }

  newGame(s: { race: RaceId; skin: number; hair: number; hairStyle: number; beard: boolean; cloth: number; name: string; body?: 'm' | 'f' }) {
    const st = this.stats;
    st.name = s.name;
    st.look = { skin: s.skin, hair: s.hair, hairStyle: s.hairStyle, beard: s.beard, cloth: s.cloth, body: s.body ?? 'm' };
    st.applyRace(s.race);
    this.inv.items = [];
    this.inv.hotbar = new Array(HOTBAR_SIZE).fill(null);
    this.inv.gold = 25;
    this.inv.add('iron_sword');
    this.inv.add('hunting_bow');
    this.inv.add('iron_arrow', 20);
    this.inv.add('cloth_tunic');
    this.inv.add('potion_health_minor', 2);
    this.inv.add('bread', 2);
    this.inv.add('apple', 2);
    if (s.race === 'elf') this.inv.add('mage_robe');
    if (s.race === 'dwarf') this.inv.add('wooden_shield');
    if (s.race === 'orc') this.inv.add('iron_warhammer');
    this.inv.equipped = { weapon: s.race === 'orc' ? 'iron_warhammer' : 'iron_sword', shield: s.race === 'dwarf' ? 'wooden_shield' : null, head: null, body: s.race === 'elf' ? 'mage_robe' : 'cloth_tunic', amulet: null, ring: null, ammo: 'iron_arrow' };
    this.inv.stowedShield = null;
    this.inv.hotbar = [this.inv.equipped.weapon, null, 'hunting_bow', 'potion_health_minor', 'bread'];
    this.hours = 8.5;
    this.day = 1;
    if (this.preview) { this.scene.remove(this.preview.root); this.preview = null; }
    this.player.buildModel();
    this.player.indoor = false;
    this.player.pos.set(4, 0, 330);
    this.player.pos.y = this.terrain.heightAt(4, 330);
    this.player.camYaw = 0; // look north toward the village
    this.player.yaw = Math.PI;
    this.player.view = 'third';
    this.resetEnemies();
    this.bounties.load(undefined);
    this.breakables.load(undefined);
    delete this.flags.treasureX; delete this.flags.treasureZ;
    this.syncTreasure();
    this.goals.load(undefined);
    this.veinRegrow = {};
    this.refreshVeins();
    this.start();
    this.ui.hud.subtitle('Narrator', `${s.name}, after many days on the road, the village of Oakvale lies just ahead. Perhaps someone there needs help...`);
    setTimeout(() => this.notify(this.touch ? 'Left thumb moves, right thumb looks. Bag, Map and Quests are up top; pause for controls.' : 'Press Tab for inventory, J for quests, M for the map, Esc for controls.', 'info'), 1500);
    setTimeout(() => this.notify('Follow the road north to Oakvale.', 'quest'), 3000);
  }

  private start() {
    this.started = true;
    this.ui.close();
    this.player.refreshEquipment();
    this.setIndoor(this.player.indoor);
    this.audio.init();
  }

  toMainMenu() {
    this.started = false;
    this.ui.close();
    this.ui.openMain();
  }

  private resetEnemies() {
    this.juice.clear();
    for (const e of this.enemies) e.remove();
    for (const c of this.corpses.values()) this.interactables.splice(this.interactables.indexOf(c), 1);
    this.corpses.clear();
    this.enemies = [];
    this.spawnEnemies = [];
    this.respawnDay = [];
    this.spawnSpecs.forEach((spec, i) => {
      const e = new Enemy(this, spec, Math.max(1, this.stats.level));
      if (spec.elite) e.makeElite(spec.elite);
      this.enemies.push(e);
      this.spawnEnemies[i] = e;
      this.respawnDay[i] = 0;
    });
  }

  /** take an enemy (and its corpse) out of the world for good */
  despawnEnemy(e: Enemy) {
    e.remove();
    const c = this.corpses.get(e);
    if (c) { const k = this.interactables.indexOf(c); if (k >= 0) this.interactables.splice(k, 1); this.corpses.delete(e); }
    const i = this.enemies.indexOf(e);
    if (i >= 0) this.enemies.splice(i, 1);
  }

  spawnEnemy(spec: SpawnSpec, temp: boolean) {
    const e = new Enemy(this, spec, this.stats.level);
    if (temp) { e.spec = { ...spec, unique: '__temp' }; e.alert(); }
    this.enemies.push(e);
    return e;
  }

  // ============================================================== gameplay
  notify(text: string, kind: 'info' | 'quest' | 'skill' | 'level' | 'warn' | 'discover' = 'info') {
    this.ui?.hud.notify(text, kind);
    if (kind === 'quest' && (text.startsWith('Quest started') || text.startsWith('Quest completed'))) this.audio.play('quest');
    else if (kind === 'skill') this.audio.play('skill', 0.6);
    else if (kind === 'discover') this.audio.stinger('discover');
  }

  questEvent(ev: QuestEvent) { questEvent(this, ev); }

  flag(k: string) { return this.flags[k]; }
  setFlag(k: string, v: boolean | number | string) { this.flags[k] = v; }

  npcPos(id: string) { return this.npcs.find((n) => n.def.id === id)?.pos ?? null; }
  poiPos(id: string) { const p = POIS.find((x) => x.id === id); return p ? new THREE.Vector3(p.x, this.terrain.heightAt(p.x, p.z), p.z) : null; }
  /** stable id for a spawn point (survives adding new spawns) */
  spawnKey(i: number) { const s = this.spawnSpecs[i]; return `${s.type}@${Math.round(s.x)},${Math.round(s.z)}`; }
  boardPos() { return this.structures.board; }
  chestPos(id: string) { const c = this.chests.find((x) => x.id === id); return c ? c.mesh.position : null; }
  enemyPos(unique: string) { const e = this.enemies.find((x) => x.spec.unique === unique && !x.dead); return e ? e.pos : null; }
  nearestPickup(item: string) {
    let best: THREE.Vector3 | null = null, bd = Infinity;
    for (const p of this.pickups) {
      if (p.item !== item) continue;
      const d = p.mesh.position.distanceToSquared(this.player.pos);
      if (d < bd) { bd = d; best = p.mesh.position; }
    }
    return best;
  }
  pickupPos(id: string) { const p = this.pickups.find((x) => x.id === id); return p ? p.mesh.position : null; }
  pickRumour() { return RUMOURS[Math.floor(Math.random() * RUMOURS.length)]; }

  giveItem(id: string, qty = 1, silent = false) {
    if (!ITEMS[id]) return;
    this.inv.add(id, qty);
    if (!silent) {
      this.notify(`${item(id).name}${qty > 1 ? ` (${qty})` : ''} added`, 'info');
      this.audio.play('pickup', 0.7);
    }
  }

  giveGold(n: number) {
    if (n <= 0) return;
    this.inv.gold += n;
    this.notify(`${n} gold added`, 'info');
    this.audio.play('coin');
    this.juice.goldGained(n);
    this.goals.event('gold', n);
  }

  reward(r: Reward) {
    let gold = r.gold ?? 0;
    if (gold && this.stats.has('silver_tongue')) gold = Math.round(gold * 1.3);
    if (gold) this.giveGold(gold);
    if (r.xp) { this.stats.addXP(r.xp); this.notify(`+${r.xp} experience`, 'skill'); }
    for (const [id, q] of r.items ?? []) this.giveItem(id, q);
  }

  useItem(id: string) {
    const d = item(id);
    const st = this.stats;
    if (d.weapon || d.armor || d.shield || d.jewelry || d.type === 'ammo') {
      this.inv.equip(id);
      this.player.refreshEquipment();
      this.audio.play('equip');
      return;
    }
    if (d.effect) {
      const e = d.effect;
      if (e.duration) {
        st.addBuff({ id: `food_${id}`, name: d.name, time: e.duration, health: (e.health ?? 0) / e.duration, magicka: (e.magicka ?? 0) / e.duration, stamina: (e.stamina ?? 0) / e.duration });
      } else {
        st.health = Math.min(st.maxHealth, st.health + (e.health ?? 0));
        st.magicka = Math.min(st.maxMagicka, st.magicka + (e.magicka ?? 0));
        st.stamina = Math.min(st.maxStamina, st.stamina + (e.stamina ?? 0));
      }
      if (id === 'potion_might') st.addBuff({ id: 'might', name: 'Might', time: 60, damage: 0.3 });
      if (id === 'potion_shadow') st.addBuff({ id: 'shadow', name: 'Shadowveil', time: 60, stealth: 0.5 });
      this.inv.remove(id, 1);
      this.audio.play(d.type === 'potion' ? 'drink' : 'eat', 0.7);
      if (d.type === 'potion') this.audio.play('heal', 0.5);
      if (d.type === 'potion') this.effects.heal(this.player.pos);
      return;
    }
    if (d.tome) {
      if (st.spells.includes(d.tome)) { this.notify(`You already know ${SPELLS[d.tome].name}.`, 'warn'); return; }
      st.spells.push(d.tome);
      if (!st.activeSpell) st.activeSpell = d.tome;
      const at = st.addToSpellbar(d.tome);
      this.inv.remove(id, 1);
      this.notify(`Learned spell: ${SPELLS[d.tome].name}${at >= 0 ? ` (key ${(at + 6) % 10})` : ' (assign it a key in Magic)'}`, 'level');
      this.audio.play('levelup', 0.6);
      return;
    }
    if (id === 'treasure_map') { this.audio.play('page', 0.8); this.startTreasure(); return; }
    if (d.type === 'book' || d.type === 'quest') this.audio.play('page', 0.6);
    if (d.desc) this.notify(d.desc, 'info');
  }

  // ============================================================ treasure maps
  treasureSite: { x: number; z: number } | null = null;
  private treasureIt: Interactable | null = null;
  private treasureMesh: THREE.Object3D | null = null;

  private startTreasure() {
    if (this.treasureSite) { this.notify('You are already following a treasure map. Dig up that one first.', 'warn'); return; }
    const p = this.player;
    const from = p.indoor ? (() => { const d = this.structures.doors.find((x) => x.id === `${dungeonAt(p.pos.x)}_enter`); return d ? { x: d.x, z: d.z } : { x: 0, z: 150 }; })() : { x: p.pos.x, z: p.pos.z };
    for (let tries = 0; tries < 80; tries++) {
      const a = Math.random() * Math.PI * 2, r = 120 + Math.random() * 220;
      const x = from.x + Math.cos(a) * r, z = from.z + Math.sin(a) * r;
      if (Math.abs(x) > WORLD_HALF - 40 || Math.abs(z) > WORLD_HALF - 40) continue;
      const h = this.terrain.heightAt(x, z);
      if (h < WATER_LEVEL + 1) continue;
      if (Math.abs(this.terrain.heightAt(x + 3, z) - h) > 2 || Math.abs(this.terrain.heightAt(x, z + 3) - h) > 2) continue;
      if (POIS.some((poi) => Math.hypot(poi.x - x, poi.z - z) < (poi.kind === 'village' ? (poi.flatten ?? 60) + 25 : 30))) continue;
      if (this.col.pointBlocked(x, h + 1, z)) continue;
      this.inv.remove('treasure_map', 1);
      this.flags.treasureX = Math.round(x * 10) / 10;
      this.flags.treasureZ = Math.round(z * 10) / 10;
      this.syncTreasure();
      const dirs = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
      // world: -z is north
      const ang = Math.atan2(x - from.x, -(z - from.z));
      const dir = dirs[(Math.round(ang / (Math.PI / 4)) + 8) % 8];
      this.notify(`The X lies to the ${dir}, about ${Math.round(r / 10) * 10} m away. It's marked on your compass and map.`, 'quest');
      this.audio.play('quest', 0.6);
      return;
    }
    this.notify('You can\'t make sense of this map here. Try again somewhere else.', 'warn');
  }

  /** build or remove the dig site from the saved flags */
  syncTreasure() {
    const x = this.flags.treasureX as number | undefined, z = this.flags.treasureZ as number | undefined;
    if (this.treasureMesh) { this.treasureMesh.parent?.remove(this.treasureMesh); this.treasureMesh = null; }
    if (this.treasureIt) { this.treasureIt.enabled = false; this.interactables.splice(this.interactables.indexOf(this.treasureIt), 1); this.treasureIt = null; }
    if (typeof x !== 'number' || typeof z !== 'number') { this.treasureSite = null; return; }
    this.treasureSite = { x, z };
    const y = this.terrain.heightAt(x, z);
    const g = new THREE.Group();
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.9, 7, 4), mat(0x5a4028));
    mound.scale.set(1, 0.28, 1);
    g.add(mound);
    for (const r of [0.75, -0.75]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.16), mat(0xa02a1a));
      bar.position.y = 0.26; bar.rotation.y = r;
      g.add(bar);
    }
    g.position.set(x, y, z);
    this.scene.add(g);
    this.treasureMesh = g;
    this.treasureIt = this.addInteractable({
      id: 'treasure_dig', kind: 'chest', pos: new THREE.Vector3(x, y + 0.4, z), radius: 2.6, verb: 'Dig', name: 'Loose Earth', indoor: false, enabled: true,
      action: () => this.digTreasure(),
    });
  }

  private digTreasure() {
    const site = this.treasureSite;
    if (!site) return;
    const lvl = Math.max(1, this.stats.level);
    const y = this.terrain.heightAt(site.x, site.z);
    const at = new THREE.Vector3(site.x, y + 0.4, site.z);
    this.effects.burst(at, 30, 0x5a4028, 5, 1, 12, 'sparks', 1.5);
    this.effects.burst(at, 12, 0x9a8a6a, 1.5, 1.2, 1, 'puffs', 1.5);
    this.audio.play('open', 1);
    delete this.flags.treasureX; delete this.flags.treasureZ;
    this.syncTreasure();
    const items: ItemStack[] = [{ id: randomGear(lvl + 1, 2, 'rare'), qty: 1 }];
    if (chance(0.5)) items.push({ id: randomGear(lvl, 1, 'uncommon'), qty: 1 });
    items.push({ id: pick(['ruby', 'amethyst', 'amethyst', 'gold_ingot', 'silver_ore']), qty: randi(1, 3) });
    if (chance(0.6)) items.push({ id: pick(['potion_health', 'potion_magicka', 'potion_might', 'potion_shadow']), qty: 1 });
    if (chance(0.2)) items.push({ id: 'treasure_map', qty: 1 });
    const c: Container = { id: `treasure_${Date.now()}`, name: 'Buried Treasure', items: items.filter((s) => ITEMS[s.id]), gold: randi(70, 150) + lvl * 12, rolled: true };
    this.stats.addXP(40);
    // sometimes the hoard has guardians
    if (chance(0.3)) {
      const type: EnemyType = lvl >= 6 ? pick(['skeleton', 'wight', 'skeleton_archer'] as EnemyType[]) : 'skeleton';
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        this.spawnEnemy({ type: i === 2 ? 'skeleton_archer' : type, x: site.x + Math.cos(a) * 6, z: site.z + Math.sin(a) * 6 }, true);
      }
      this.notify('The dead rise to guard their hoard!', 'warn');
      this.audio.play('roar', 0.6);
    } else this.notify('You dig up a buried strongbox!', 'discover');
    this.ui.openContainer(c, () => {});
  }

  dropItem(id: string) {
    const d = item(id);
    if (d.type === 'quest') { this.notify('You cannot drop quest items.', 'warn'); return; }
    if (!this.inv.remove(id, 1)) return;
    this.player.refreshEquipment();
    const p = this.player.pos.clone().add(new THREE.Vector3(Math.sin(this.player.yaw) * 0.8, 0.05, Math.cos(this.player.yaw) * 0.8));
    p.y = this.col.groundAt(p.x, p.z, this.player.pos.y + 0.5) + 0.05;
    this.addPickup(`drop_${this.dropN++}`, id, 1, p, this.player.indoor);
  }

  // ---------------------------------------------------------- mining/shrines
  /** vein id -> day it regrows */
  veinRegrow: Record<string, number> = {};

  mineVein(id: string) {
    const v = this.structures.veins.find((x) => x.id === id)!;
    if ((this.veinRegrow[id] ?? 0) > this.day) { this.notify('This vein is exhausted. It will be workable again in a few days.', 'warn'); return; }
    if (this.player.combatTimer > 0) { this.notify('You cannot mine with enemies nearby.', 'warn'); return; }
    const n = 2 + Math.floor(Math.random() * 2);
    this.fadeOut(() => {
      this.giveItem(v.ore, n);
      this.questEvent({ type: 'pickup', item: v.ore });
      this.veinRegrow[id] = this.day + 3;
      this.refreshVeins();
      this.advanceHours(0.5);
      this.stats.useSkill('armor', 0.5);
      this.stats.addXP(4);
    });
    this.audio.play('hit');
  }

  refreshVeins() {
    for (const v of this.structures.veins) {
      const ready = (this.veinRegrow[v.id] ?? 0) <= this.day;
      v.bits.visible = ready;
      const it = this.interactables.find((x) => x.id === v.id);
      if (it) it.name = `${VEIN_NAME[v.ore]}${ready ? '' : ' (Exhausted)'}`;
    }
  }

  prayAt(id: string) {
    const q = this.quests;
    const it = this.interactables.find((x) => x.id === id)!;
    if (this.flags[`prayed_${id}`]) { this.notify('This shrine is already at peace.', 'info'); return; }
    const near = this.enemies.some((e) => !e.dead && e.def.id === 'ghost' && e.pos.distanceTo(it.pos) < 22);
    if (near) { this.notify('The drowned spirits will not let you pray. Drive them off first.', 'warn'); return; }
    if (q.stage('shores') === 0) { this.notify('A cold presence lingers here. Perhaps the priest in Saltmere knows more.', 'info'); return; }
    this.flags[`prayed_${id}`] = true;
    it.name = 'Consecrated Wayshrine';
    this.effects.ring(it.pos.clone().setY(it.pos.y - 0.8), 0x80e0ff, 60, 1.6);
    this.audio.play('discover');
    const done = this.structures.wayshrines.filter((w) => this.flags[`prayed_${w.id}`]).length;
    this.notify(`Wayshrines reconsecrated: ${done}/3`, 'quest');
    if (done >= 3 && q.stage('shores') === 10) q.set('shores', 20);
  }

  nextWayshrine() {
    const w = this.structures.wayshrines.find((x) => !this.flags[`prayed_${x.id}`]);
    return w ? new THREE.Vector3(w.x, w.y, w.z) : null;
  }

  // --------------------------------------------------------------- hotbar
  useHotbar(i: number) {
    const id = this.inv.hotbar[i];
    if (!id) return;
    const def = item(id);
    if (def.weapon) {
      if (this.inv.equipped.weapon === id || this.inv.count(id) <= 0) return;
      this.inv.equip(id);
      this.player.refreshEquipment();
      this.audio.play(def.weapon.kind === 'bow' || def.weapon.kind === 'staff' ? 'equip' : 'unsheathe', 0.8);
      this.ui.hud.pulseHotbar(i);
      return;
    }
    if (this.inv.count(id) <= 0) { this.notify(`No ${def.name} left.`, 'warn'); return; }
    this.useItem(id);
    this.ui.hud.pulseHotbar(i);
  }

  // ------------------------------------------------------------- crafting
  craft(recipeId: string) {
    const r = RECIPES.find((x) => x.id === recipeId);
    if (!r || !r.inputs.every(([id, n]) => this.inv.count(id) >= n)) return;
    for (const [id, n] of r.inputs) this.inv.remove(id, n);
    this.inv.add(r.output, r.qty);
    const def = item(r.output);
    this.notify(`Crafted ${def.name}${r.qty > 1 ? ` ×${r.qty}` : ''}`, 'info');
    this.audio.play(r.station === 'forge' ? 'hit' : r.station === 'alchemy' ? 'heal' : 'eat', 0.8);
    this.stats.addXP(Math.max(2, Math.round(def.value / 12)));
    if (r.station === 'forge' && (def.armor || def.shield)) this.stats.useSkill('armor', 2);
    if (r.station === 'alchemy') this.stats.useSkill('restoration', 2);
    this.player.refreshEquipment();
  }

  // ------------------------------------------------------------ bartering
  buyPrice(id: string) {
    const sp = this.stats.skill('speech');
    return Math.max(1, Math.ceil(item(id).value * Math.max(1.1, 1.8 - sp * 0.006) * (this.stats.has('haggler') ? 0.85 : 1)));
  }
  sellPrice(id: string) {
    const sp = this.stats.skill('speech');
    return Math.max(0, Math.floor(item(id).value * Math.min(0.9, 0.3 + sp * 0.004) * (this.stats.has('haggler') ? 1.15 : 1)));
  }
  buy(merchant: string, id: string) {
    const m = this.merchants[merchant];
    const s = m.stock.find((x) => x.id === id);
    const price = this.buyPrice(id);
    if (!s || s.qty <= 0) return;
    if (this.inv.gold < price) { this.notify('You cannot afford that.', 'warn'); return; }
    this.inv.gold -= price;
    m.gold += price;
    s.qty--;
    this.inv.add(id, 1);
    this.stats.useSkill('speech', price / 25 + 0.3);
    this.audio.play('coin', 0.6);
  }
  sell(merchant: string, id: string) {
    const m = this.merchants[merchant];
    const price = this.sellPrice(id);
    if (m.gold < price) { this.notify('The merchant cannot afford that.', 'warn'); return; }
    if (!this.inv.remove(id, 1)) return;
    this.player.refreshEquipment();
    this.inv.gold += price;
    m.gold -= price;
    const s = m.stock.find((x) => x.id === id);
    if (s) s.qty++; else m.stock.push({ id, qty: 1 });
    this.stats.useSkill('speech', price / 25 + 0.3);
    this.audio.play('coin', 0.6);
  }

  // --------------------------------------------------------------- talking
  private talkTo(npc: NPC) {
    if (npc.def.dialogue) {
      npc.talking = true;
      this.ui.openDialogue(npc.def.name, npc.def.title, npc.def.dialogue, npc.def.id);
    } else {
      const lines = [...npc.def.barks];
      if (Math.random() < 0.4) lines.push(this.pickRumour());
      this.ui.hud.subtitle(npc.def.name, lines[Math.floor(Math.random() * lines.length)]);
      npc.barkCd = 15;
    }
  }
  endTalk() { for (const n of this.npcs) n.talking = false; }

  // ================================================================ RNG
  /** merchants that sell gear also carry a few randomly rolled pieces */
  private rollStock(stock: ItemStack[]): ItemStack[] {
    const out = stock.map((x) => ({ ...x }));
    if (stock.some((x) => { const d = item(x.id); return d.weapon || d.armor || d.jewelry; })) {
      const lvl = Math.max(1, this.stats?.level ?? 1);
      const n = randi(2, 3);
      for (let i = 0; i < n; i++) out.push({ id: randomGear(lvl, 0.6, 'uncommon'), qty: 1 });
      if (chance(0.4)) out.push({ id: 'treasure_map', qty: 1 });
    }
    return out;
  }

  /** the first time a chest is opened it may hold a rolled piece of gear and some extra coin */
  rollChest(c: Container) {
    if (c.rolled) return;
    c.rolled = true;
    const lvl = Math.max(1, this.stats.level);
    if (chance(0.5)) c.items.push({ id: randomGear(lvl, 1, 'uncommon'), qty: 1 });
    if (chance(0.4)) c.gold += randi(5, 25 + lvl * 4);
    if (chance(0.15)) c.items.push({ id: 'treasure_map', qty: 1 });
    if (chance(0.2)) c.items.push({ id: pick(['potion_health_minor', 'potion_magicka', 'potion_stamina', 'amethyst', 'ruby', 'garnet']), qty: 1 });
    c.items = c.items.filter((s) => ITEMS[s.id]);
  }

  /** knucklebones at the inn: 2d6 each, highest wins, doubles pay triple */
  playDice(bet: number) {
    if (this.inv.gold < bet) { this.flags.diceMsg = 'You can\'t cover that bet.'; return; }
    const a = [randi(1, 6), randi(1, 6)], b = [randi(1, 6), randi(1, 6)];
    const you = a[0] + a[1], them = b[0] + b[1];
    let msg = `You roll ${a[0]} and ${a[1]} (${you}). Rolf rolls ${b[0]} and ${b[1]} (${them}). `;
    if (you > them) {
      const win = a[0] === a[1] ? bet * 3 : bet;
      this.inv.gold += win;
      msg += a[0] === a[1] ? `Doubles! You win ${win} gold.` : `You win ${win} gold.`;
      this.audio.play('coin', 0.8);
      if (a[0] === 6 && a[1] === 6) { this.stats.addBuff({ id: 'fortune', name: 'Fortune', time: 300, crit: 0.1 }); msg += ' Double sixes! Fortune smiles on you.'; }
    } else if (you < them) { this.inv.gold -= bet; msg += `You lose ${bet} gold.`; }
    else msg += 'A draw. Bets stay put.';
    this.flags.diceMsg = msg;
    this.inv.onChange?.();
  }

  private eventT = 150;
  /** random encounters on the road: ambushes, roaming champions, hidden caches, omens */
  private updateEvents(dt: number) {
    const p = this.player;
    if (p.indoor || p.dead || p.combatTimer > 0) return;
    this.eventT -= dt;
    if (this.eventT > 0) return;
    this.eventT = 160 + Math.random() * 200;
    // never inside a settlement
    if (POIS.some((poi) => poi.kind === 'village' && Math.hypot(poi.x - p.pos.x, poi.z - p.pos.z) < (poi.flatten ?? 60) + 30)) return;
    const lvl = this.stats.level;
    const spot = (dist: number) => {
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2;
        const x = p.pos.x + Math.cos(a) * dist, z = p.pos.z + Math.sin(a) * dist;
        if (Math.abs(x) > WORLD_HALF - 20 || Math.abs(z) > WORLD_HALF - 20) continue;
        const y = this.terrain.heightAt(x, z);
        if (y > WATER_LEVEL + 0.5 && Math.abs(y - p.pos.y) < 12) return { x, z, y };
      }
      return null;
    };
    const r = Math.random();
    if (r < 0.4) {
      const s = spot(28);
      if (!s) return;
      const pack: EnemyType[] = lvl >= 8 ? pick([['orc', 'orc_berserker', 'goblin_bomber'], ['bandit_shield', 'bandit', 'bandit_archer', 'hedge_priest'], ['smuggler', 'smuggler', 'bandit_archer'], ['ogre']] as EnemyType[][])
        : lvl >= 4 ? pick([['bandit_shield', 'bandit', 'bandit_archer'], ['wolf', 'wolf', 'wolf'], ['goblin', 'goblin_bomber', 'goblin_shaman'], ['bandit', 'bandit', 'hedge_priest']] as EnemyType[][])
        : pick([['bandit', 'bandit'], ['wolf', 'wolf'], ['bandit_shield', 'bandit']] as EnemyType[][]);
      pack.forEach((type, i) => this.spawnEnemy({ type, x: s.x + (i % 2) * 2.5, z: s.z + Math.floor(i / 2) * 2.5 }, true));
      this.notify(pack[0] === 'wolf' ? 'A wolf pack has caught your scent!' : 'Ambush!', 'warn');
    } else if (r < 0.62) {
      const s = spot(40);
      if (!s) return;
      const type = pick((lvl >= 6 ? ['orc', 'frost_troll', 'pale_knight', 'bandit', 'ogre', 'orc_berserker', 'shade'] : ['bandit', 'wolf', 'skeleton', 'bandit_shield', 'goblin_bomber']).filter((t) => t in ENEMIES)) as EnemyType;
      const e = this.spawnEnemy({ type, x: s.x, z: s.z }, false);
      e.spec = { ...e.spec, unique: '__temp' };
      if (!e.champ) e.makeChampion(pick(['Savage', 'Hulking', 'Swift', 'Vampiric', 'Ironhide', 'Blazing'] as const));
      this.notify(`You sense a dangerous presence nearby... (${e.name})`, 'warn');
    } else if (r < 0.85) {
      const s = spot(18);
      if (!s) return;
      const id = randomGear(lvl, 1, 'uncommon');
      this.addPickup(`drop_cache_${Date.now()}`, id, 1, new THREE.Vector3(s.x, s.y + 0.1, s.z), false);
      this.effects.ring(new THREE.Vector3(s.x, s.y + 0.2, s.z), 0xffd060, 40, 1.2);
      this.notify('Something glints in the grass nearby...', 'info'); this.audio.play('discover', 0.5);
    } else {
      const good = Math.random() < 0.6;
      if (good) { this.stats.addBuff({ id: 'fortune', name: 'Fortune', time: 240, crit: 0.12 }); this.notify('A falling star streaks overhead. You feel lucky. (+12% critical chance)', 'level'); }
      else { this.stats.addBuff({ id: 'illomen', name: 'Ill Omen', time: 180, crit: -0.04, damage: -0.1 }); this.notify('A raven croaks thrice. An ill omen... (-10% damage)', 'warn'); }
    }
  }

  rentRoom() {
    const free = this.quests.done('heirloom');
    if (!free) {
      if (this.inv.gold < 10) { this.notify('You need 10 gold to rent a room.', 'warn'); return; }
      this.inv.gold -= 10;
    }
    const until = this.hours < 8 ? 8 - this.hours : 32 - this.hours;
    this.passTime(Math.min(until, 10), true);
  }

  passTime(hours: number, sleep: boolean) {
    this.fadeOut(() => {
      this.advanceHours(hours);
      if (sleep) { this.stats.fullRestore(); this.notify('You slept well and feel rested.', 'info'); }
      else this.notify(`You waited ${Math.round(hours)} hour${hours >= 2 ? 's' : ''}.`, 'info');
    });
  }

  private advanceHours(h: number) {
    this.hours += h;
    while (this.hours >= 24) { this.hours -= 24; this.day++; }
    // restock merchants
    for (const [id, m] of Object.entries(this.merchants)) {
      if (this.day - m.restockDay >= 3) {
        const def = (NPCS.find((n) => n.id === id) ?? this.npcs.find((n) => n.def.id === id)?.def)?.merchant;
        if (!def) continue;
        m.stock = this.rollStock(def.stock);
        m.gold = Math.max(m.gold, def.gold);
        m.restockDay = this.day;
      }
    }
  }

  fadeOut(mid: () => void) {
    if (this.fadeBusy) return;
    this.fadeBusy = true;
    const f = this.ui.hud.fade;
    f.classList.add('on');
    setTimeout(() => { mid(); f.classList.remove('on'); this.fadeBusy = false; }, 700);
  }

  // ----------------------------------------------------------------- doors
  private useDoor(id: string) {
    const m = /^([a-z]+)_(enter|exit)(?:_\d+)?$/.exec(id);
    if (m && (INTERIOR_IDS as readonly string[]).includes(m[1])) {
      this.audio.play('door');
      const which = m[1] as InteriorId;
      if (m[2] === 'enter') this.fadeOut(() => this.enterInterior(which, id));
      else this.fadeOut(() => this.exitInterior(which));
      return;
    }
    switch (id) {
      case 'barrow_enter': this.audio.play('door'); this.fadeOut(() => this.enterDungeon('barrow')); break;
      case 'barrow_exit': this.audio.play('door'); this.fadeOut(() => this.exitDungeon('barrow')); break;
      case 'crypt_enter': this.audio.play('door'); this.fadeOut(() => this.enterDungeon('crypt')); break;
      case 'crypt_exit': this.audio.play('door'); this.fadeOut(() => this.exitDungeon('crypt')); break;
      case 'thornwall_enter': this.audio.play('door'); this.fadeOut(() => this.enterDungeon('thornwall')); break;
      case 'thornwall_exit': this.audio.play('door'); this.fadeOut(() => this.exitDungeon('thornwall')); break;
      case 'rimehold_enter': this.audio.play('door'); this.fadeOut(() => this.enterDungeon('rimehold')); break;
      case 'rimehold_exit': this.audio.play('door'); this.fadeOut(() => this.exitDungeon('rimehold')); break;
      case 'ironhold_enter': this.audio.play('door'); this.fadeOut(() => this.enterDungeon('ironhold')); break;
      case 'ironhold_exit': this.audio.play('door'); this.fadeOut(() => this.exitDungeon('ironhold')); break;
      case 'isles_enter': {
        if (this.quests.stage('voyage') === 0) { this.notify('Talk to Captain Ysra about passage.', 'info'); break; }
        if (this.inv.gold < 50) { this.notify('Passage to the Jade Isles costs 50 gold.', 'warn'); break; }
        this.inv.gold -= 50; this.sail('isles'); break;
      }
      case 'isles_exit': this.sail('home'); break;
      case 'coast_enter': {
        if (this.quests.stage('westvoyage') === 0) { this.notify('Talk to Captain Ysra about passage west.', 'info'); break; }
        if (this.inv.gold < 60) { this.notify('Passage to the Sunscale Coast costs 60 gold.', 'warn'); break; }
        this.inv.gold -= 60; this.sail('coast'); break;
      }
      case 'coast_exit': this.sail('home'); break;
      case 'claw_door':
        if (this.flags.clawOpen) return;
        if (this.inv.count('barrow_key') > 0) {
          this.dungeon.openClawDoor();
          this.flags.clawOpen = true;
          this.audio.play('door');
          this.notify('The claw key turns. The great door grinds open.', 'info');
          this.questEvent({ type: 'door', id: 'claw_door' });
          const it = this.interactables.find((x) => x.id === 'claw_door');
          if (it) it.enabled = false;
        } else this.notify('The door is sealed. There is a claw-shaped keyhole in its centre.', 'warn');
        break;
      case 'inn_bed': this.rentRoom(); break;
    }
  }

  /** cross the sea: to the Jade Isles from Saltmere, or home again */
  sail(to: 'isles' | 'coast' | 'home') {
    const p = this.player;
    if (p.combatTimer > 0) { this.notify('Not with enemies about.', 'warn'); return; }
    this.ui.close();
    this.fadeOut(() => {
      if (to === 'isles') {
        p.indoor = true;
        p.pos.copy(this.isles.entry);
        p.camYaw = 0; p.yaw = Math.PI;
        this.advanceHours(8);
        this.setIndoor(true);
        this.notify('The Jade Isles', 'discover');
        this.questEvent({ type: 'location', id: 'isles_arrive' });
      } else if (to === 'coast') {
        p.indoor = true;
        p.pos.copy(this.coast.entry);
        p.camYaw = 0; p.yaw = Math.PI;
        this.advanceHours(10);
        this.setIndoor(true);
        this.notify('The Sunscale Coast', 'discover');
        this.questEvent({ type: 'location', id: 'coast_arrive' });
      } else {
        const sm = POIS.find((x) => x.id === 'saltmere')!;
        p.indoor = false;
        p.pos.set(sm.x - 30, 0, sm.z + 8);
        p.pos.y = this.terrain.heightAt(p.pos.x, p.pos.z) + 0.3;
        p.camYaw = -Math.PI / 2; p.yaw = Math.PI / 2;
        this.advanceHours(8);
        this.setIndoor(false);
        this.notify('Saltmere', 'discover');
      }
      p.vel.set(0, 0, 0);
      this.saveGame(true);
    });
  }

  enterDungeon(which: 'barrow' | 'crypt' | 'thornwall' | 'rimehold' | 'ironhold' = 'barrow') {
    const d = this.dungeonById(which);
    this.player.indoor = true;
    this.player.pos.copy(d.entry);
    this.player.vel.set(0, 0, 0);
    this.player.camYaw = 0;
    this.player.yaw = Math.PI;
    this.setIndoor(true);
    this.questEvent({ type: 'location', id: `${which}_inside` });
    this.notify(d.def.name, 'discover');
    this.saveGame(true);
  }

  /** step inside a building; door is the door you came in by */
  enterInterior(which: InteriorId, door: string) {
    const d = this.interiors.find((x) => x.id === which)!;
    this.interiorDoor = door;
    // the shared houses need to know which door leads back out: mirror it as the interior's entrance
    const src = this.structures.doors.find((x) => x.id === door);
    if (src && door !== `${which}_enter`) {
      const virt = this.structures.doors.find((x) => x.id === `${which}_enter`);
      if (virt) Object.assign(virt, { x: src.x, y: src.y, z: src.z, out: src.out }); else this.structures.doors.push({ ...src, id: `${which}_enter` });
    }
    this.player.indoor = true;
    this.player.pos.copy(d.entry);
    this.player.vel.set(0, 0, 0);
    this.player.camYaw = 0;
    this.player.yaw = Math.PI;
    this.setIndoor(true);
    this.questEvent({ type: 'location', id: `${which}_inside` });
    this.notify(d.def.name, 'info');
  }

  exitInterior(which: InteriorId) {
    const door = this.structures.doors.find((d) => d.id === (this.interiorDoor ?? `${which}_enter`)) ?? this.structures.doors.find((d) => d.id === `${which}_enter`);
    const p = this.player;
    p.indoor = false;
    if (door) {
      const o = door.out ?? 0;
      p.pos.set(door.x + Math.sin(o) * 1.6, 0, door.z + Math.cos(o) * 1.6);
      p.camYaw = o + Math.PI; p.yaw = o;
    } else p.pos.set(0, 0, 150);
    p.pos.y = this.terrain.heightAt(p.pos.x, p.pos.z) + 0.05;
    p.vel.set(0, 0, 0);
    this.interiorDoor = null;
    this.setIndoor(false);
  }

  exitDungeon(which: 'barrow' | 'crypt' | 'thornwall' | 'rimehold' | 'ironhold' = 'barrow') {
    const door = this.structures.doors.find((d) => d.id === `${which}_enter`)!;
    const off = which !== 'barrow' ? new THREE.Vector3(0, 0, 4.5) : new THREE.Vector3(0, 0, 6);
    this.player.indoor = false;
    this.player.pos.set(door.x + off.x, 0, door.z + off.z);
    this.player.pos.y = this.terrain.heightAt(this.player.pos.x, this.player.pos.z);
    this.player.vel.set(0, 0, 0);
    this.player.camYaw = Math.PI;
    this.setIndoor(false);
  }

  private setIndoor(v: boolean) {
    this.indoor = v;
    this.audio.indoor = v && !(Math.abs(this.player?.pos.x ?? 0) > 3200);
    // only the place you are in: the others are hundreds of metres off, beyond any view
    const here = v ? this.dungeonById(dungeonAt(this.player.pos.x)) : null;
    for (const d of this.dungeons) d.group.visible = d === here;
    for (const g of this.outdoorGroups) g.visible = !v;
    this.projectiles.clear();
  }

  fastTravel(id: string) {
    const p = this.player;
    if (p.indoor) { this.notify('You cannot fast travel from here.', 'warn'); return; }
    if (p.combatTimer > 0) { this.notify('You cannot fast travel with enemies nearby.', 'warn'); return; }
    if (p.overEncumbered) { this.notify('You are carrying too much to fast travel.', 'warn'); return; }
    const poi = POIS.find((x) => x.id === id)!;
    this.ui.close();
    const dist = Math.hypot(poi.x - p.pos.x, poi.z - p.pos.z);
    this.fadeOut(() => {
      // find a free spot near the location (on the road if possible)
      let best = new THREE.Vector3(poi.x, 0, poi.z + 4), bd = 1e9;
      for (let a = 0; a < 16; a++) {
        for (const r of [6, 12, 20]) {
          const x = poi.x + Math.cos((a / 16) * Math.PI * 2) * r, z = poi.z + Math.sin((a / 16) * Math.PI * 2) * r;
          const rd = this.terrain.roadDistanceAt(x, z);
          const blocked = this.structures.blocked(x, z) && rd > 3;
          const score = rd + (blocked ? 50 : 0) + r * 0.2;
          if (score < bd && this.terrain.heightAt(x, z) > 0.5) { bd = score; best = new THREE.Vector3(x, 0, z); }
        }
      }
      if (id === 'oakvale') best.set(2, 0, 205);
      p.pos.set(best.x, this.terrain.heightAt(best.x, best.z), best.z);
      p.vel.set(0, 0, 0);
      p.fallStartY = p.pos.y;
      this.advanceHours(Math.max(0.5, dist / 250));
    });
  }

  // ----------------------------------------------------------------- death
  onEnemyKilled(e: Enemy) {
    const st = this.stats;
    st.kills++;
    const xp = e.xpValue * (e.spec.unique === '__temp' ? 0.3 : 1);
    this.goals.onKill(e);
    const bonus = this.juice.kill(e, xp);
    if (e.def.boss) setTimeout(() => this.audio.stinger('victory'), 700);
    st.addXP(xp + bonus);
    // champions, and the last foe of a kill chain, also go down in slow motion
    const last = !this.enemies.some((o) => o !== e && !o.dead && o.alerted && o.distTo(this.player) < 35);
    if (e.distTo(this.player) < 14 && !e.def.boss && !e.eliteName && (e.champ || (last && this.juice.combo >= 3))) {
      this.juice.slowMo(0.8, 0.35);
      if (e.champ) this.effects.ring(e.pos.clone().setY(e.pos.y + 0.3), 0xffc860, 50, 1.6);
    }
    if (e.spec.unique && e.spec.unique !== '__temp') this.flags[`dead_${e.spec.unique}`] = true;
    const idx = this.spawnEnemies.indexOf(e);
    if (idx >= 0) this.respawnDay[idx] = this.day + 3;
    this.questEvent({ type: 'kill', enemy: e.def.id, unique: e.spec.unique });
    if (this.player.lock === e) this.player.lock = null;
    if (e.loot.length || e.gold > 0) {
      const c: Container = { id: `corpse_${e.id}`, name: e.name, items: e.loot, gold: e.gold };
      const it = this.addInteractable({
        id: c.id, kind: 'corpse', pos: e.pos, radius: 2.4, verb: 'Search', name: e.name, indoor: e.indoor, enabled: true,
        action: () => this.ui.openContainer(c, () => { if (!c.items.length && c.gold <= 0) { it.enabled = false; e.looted = true; } }),
      });
      this.corpses.set(e, it);
    }
  }

  onPlayerDeath() {
    this.input.unlock();
    this.audio.stinger('death');
    setTimeout(() => this.ui.openDeath(), 2200);
  }

  respawnPlayer() {
    const p = this.player;
    p.revive();
    const lost = Math.floor(this.inv.gold * 0.1);
    this.inv.gold -= lost;
    p.indoor = false;
    this.setIndoor(false);
    p.pos.set(4, 0, 170);
    p.pos.y = this.terrain.heightAt(4, 170);
    p.vel.set(0, 0, 0);
    p.fallStartY = p.pos.y;
    for (const e of this.enemies) if (e.alerted) { e.alerted = false; e.awareness = 0; e.state = 'return'; }
    this.advanceHours(6);
    this.start();
    if (lost) this.notify(`You awaken in Oakvale. ${lost} gold was lost.`, 'warn');
  }

  // ================================================================== loop
  private loop = () => {
    requestAnimationFrame(this.loop);
    // Below 20 fps a frame covers more than 0.05 s. The game used to cut such frames
    // to 0.05 s, so the whole world ran in slow motion on slower computers. Now the
    // time is split into steps of at most 0.05 s, so play runs at real speed and
    // physics stays as stable as before. (Very long hitches are still capped.)
    const total = Math.min(0.15, this.clock.getDelta());
    const steps = Math.max(1, Math.ceil(total / 0.05 - 1e-6));
    const dt = total / steps;
    for (let i = 0; i < steps; i++) {
      if (i > 0) this.input.endFrame(); // key presses and mouse moves count once
      const playing = this.started && !this.ui.paused;
      // hit-stop and slow motion scale world time; the juice timers themselves run on real time
      const wdt = playing ? this.juice.step(dt) : dt;
      this.time += wdt;
      setWorldTime(this.time);
      if (playing) { this.juice.update(dt); this.update(wdt); }
      else this.idle(dt);
    }
    this.updateAudio(total);
    if (this.thunderFlash > 0) { this.thunderFlash = Math.max(0, this.thunderFlash - total * 3); this.renderer.toneMappingExposure = 0.88 + this.thunderFlash * 0.9; }
    this.render();
    this.input.endFrame();
  };
  private thunderFlash = 0;
  /** the canvas itself was created with smooth edges (only possible at start-up) */
  private smoothCanvas = false;

  private idle(dt: number) {
    if (this.ui.mode === 'main' || this.ui.mode === 'loading') {
      this.menuT += dt;
      const a = this.menuT * 0.04;
      const cx = 0, cz = 150;
      this.camera.position.set(cx + Math.cos(a) * 110, this.terrain.heightAt(cx, cz) + 45, cz + Math.sin(a) * 110);
      this.camera.lookAt(cx, this.terrain.heightAt(cx, cz) + 5, cz);
      this.hours = 16.2;
      this.updateWorld(dt, this.camera.position);
    } else if (this.ui.mode === 'create' && this.preview) {
      const p = this.preview.root.position;
      this.preview.root.rotation.y = this.previewYaw - 0.55;
      const anim = this.player.anim;
      anim.speed = 0;
      this.preview.update(anim, dt);
      this.camera.position.set(p.x - 2.3, p.y + 1.35, p.z + 3.7);
      this.camera.lookAt(p.x - 1.15, p.y + 0.95, p.z + 0.4);
      this.camera.fov = 45;
      this.camera.updateProjectionMatrix();
      this.updateWorld(dt, p);
    } else if (this.started) {
      // paused menus: keep visuals ticking lightly
      this.effects.update(0);
      this.ui.hud.update(0);
    }
  }

  private update(dt: number) {
    const p = this.player;
    const gdt = dt * TIME_SCALE;
    this.hours += gdt / 3600;
    if (this.hours >= 24) { this.hours -= 24; this.day++; }
    this.audio.night = this.hours < 6 || this.hours > 20;

    if (this.ui.mode !== 'dialogue') p.update(dt);
    else { p.anim.speed = 0; p.syncModel(dt); p.updateCamera(dt); }

    // interaction focus
    this.updateFocus();
    if (this.input.keyPressed('KeyH') && this.ui.mode === 'none' && !this.touch) {
      this.settings.keyHints = !this.settings.keyHints;
      this.applySettings();
      this.notify(this.settings.keyHints ? 'Key hints shown (H to hide)' : 'Key hints hidden (H to show them again)', 'info');
    }
    if (this.input.keyPressed('KeyE') && !p.dead && this.ui.mode === 'none') {
      if (this.fishing.active) this.fishing.press();
      else if (this.focus) this.focus.action();
    }

    // enemies
    const night = this.hours < 5 || this.hours > 20;
    this.spawnSpecs.forEach((spec, i) => {
      const e = this.spawnEnemies[i];
      if (!e) return;
      if (e.dead && !spec.unique && this.respawnDay[i] > 0 && this.day >= this.respawnDay[i] && e.distTo(p) > 150) {
        this.respawnDay[i] = 0;
        const c = this.corpses.get(e);
        if (c) { this.interactables.splice(this.interactables.indexOf(c), 1); this.corpses.delete(e); }
        e.respawn(this.stats.level);
      }
    });
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const d = e.distTo(p);
      const same = e.indoor === p.indoor;
      const nightOk = !e.spec.night || night || e.alerted;
      e.active = same && nightOk && d < 160;
      e.model.root.visible = same && nightOk && d < 180 && !(e.dead && e.deadTime > 120);
      if (e.active) e.update(dt);
      // remove summoned corpses after a while
      if (e.dead && e.spec.unique === '__temp' && e.deadTime > 30) {
        e.remove();
        const c = this.corpses.get(e);
        if (c) { this.interactables.splice(this.interactables.indexOf(c), 1); this.corpses.delete(e); }
        this.enemies.splice(i, 1);
      }
    }

    // npcs
    for (const n of this.npcs) {
      if (n.indoor !== p.indoor) { n.model.root.visible = false; continue; }
      const d = n.distTo(p);
      n.model.root.visible = d < 200 && !n.inside;
      if (d < 200) n.update(dt);
    }

    this.questMarks.update(dt);
    this.projectiles.update(dt);
    this.hazards.update(dt);
    this.fishing.update(dt);
    this.arena.update(dt);
    this.roamers.update(dt);

    // discovery & regions
    this.regionT -= dt;
    if (this.regionT <= 0 && !p.indoor) {
      this.regionT = 0.5;
      for (const poi of POIS) {
        if (this.discovered.has(poi.id)) continue;
        if (Math.hypot(poi.x - p.pos.x, poi.z - p.pos.z) < poi.discover) {
          this.discovered.add(poi.id);
          this.notify(poi.name, 'discover');
          this.stats.addXP(15);
          this.goals.event('discover');
          this.questEvent({ type: 'location', id: poi.id });
        }
      }
      this.regionName = this.computeRegion();
      questTick(this);
    }
    if (p.indoor) {
      if (this.inCoast) {
        const m = this.coast.marks, near = (k: string, r: number) => m[k] && Math.hypot(m[k].x - p.pos.x, m[k].z - p.pos.z) < r;
        this.regionName = near('village', 42) ? 'Tecalli' : near('pyramid', 34) ? 'The Pyramid of the Sun' : near('cenote', 24) ? 'The Drowned Cenote'
          : near('lodge', 24) ? 'The Jaguar Lodge' : near('observatory', 20) ? 'The Star-Watchers\' Tower' : near('cacao', 22) ? 'The Cacao Grove' : near('ballcourt', 16) ? 'The Ball Court' : 'The Sunscale Coast';
      } else if (this.inIsles) {
        const m = this.isles.marks, near = (k: string, r: number) => m[k] && Math.hypot(m[k].x - p.pos.x, m[k].z - p.pos.z) < r;
        this.regionName = near('harbour', 45) ? 'Lantern Harbour' : near('grove', 36) ? 'The Whispering Bamboo' : near('foxshrine', 24) ? 'The Fox Shrine'
          : near('shrine', 30) ? 'Shrine Hill' : near('oni', 26) ? 'The Oni Camp' : near('peak', 26) ? 'Ember Peak' : near('farm', 30) ? 'The Terraced Fields' : 'The Jade Isles';
      } else this.regionName = this.dungeonById(dungeonAt(p.pos.x)).def.name;
    }

    this.updateEvents(dt);
    this.breakables.update(dt);
    this.goals.update(dt);
    // autosave
    this.autosaveT += dt;
    if (this.autosaveT > 240 && p.combatTimer <= 0 && !p.dead) { this.autosaveT = 0; this.saveGame(true); }

    this.updateWorld(dt, p.pos);
    this.ui.hud.update(dt);
  }

  private sndT = 0;
  private snd = { combat: false, boss: false, town: 0, water: 0, fire: 0 };
  /** ambience and music, every frame, in menus too */
  private updateAudio(dt: number) {
    const p = this.player;
    const title = !this.started || this.ui.mode === 'main' || this.ui.mode === 'create' || this.ui.mode === 'loading';
    if (title || !p) {
      this.audio.update(dt, { height: 0, weather: 0, snow: false, combat: false, boss: false, menu: true, title: true, hours: 16, north: false, town: 0, water: 0, fire: 0, dungeon: false, swimming: false });
      return;
    }
    this.sndT -= dt;
    if (this.sndT <= 0) {
      this.sndT = 0.25;
      const S = this.snd;
      S.combat = !p.dead && this.enemies.some((e) => e.alerted && !e.dead && e.active && e.distTo(p) < 40 && !e.def.passive);
      S.boss = !p.dead && this.enemies.some((e) => e.def.boss && e.alerted && !e.dead && e.distTo(p) < 50 && e.indoor === p.indoor);
      let town = 0;
      if (!p.indoor) for (const poi of POIS) if (poi.kind === 'village') {
        const d = Math.hypot(poi.x - p.pos.x, poi.z - p.pos.z);
        town = Math.max(town, Math.min(1, Math.max(0, 1 - (d - poi.flatten * 0.7) / 50)));
      }
      S.town = town;
      const ld = Math.abs(Math.hypot(p.pos.x - LAKE.x, p.pos.z - LAKE.z) - LAKE.r);
      S.water = p.indoor ? 0 : p.swimming ? 1 : Math.max(0, 1 - ld / 35);
      let fire = 0;
      for (const l of this.allLights) {
        if (!l.flicker || l.off || !!l.indoor !== p.indoor) continue;
        const d = Math.hypot(l.x - p.pos.x, l.y - p.pos.y, l.z - p.pos.z);
        if (d < 9) fire = Math.max(fire, 1 - d / 9);
      }
      S.fire = fire;
    }
    this.audio.update(dt, {
      height: p.pos.y, weather: this.weather.intensity, snow: this.weather.snow, storm: this.weather.kind === 'storm' && this.weather.intensity > 0.6, wind: this.weather.wind, combat: this.snd.combat, boss: this.snd.boss,
      menu: this.ui.paused, title: false, hours: this.hours, north: !p.indoor && p.pos.z < -470, town: this.inInterior ? 0.8 : this.snd.town, tavern: this.inInterior && ['boar', 'longhouse'].includes(interiorAt(p.pos.x)!), water: this.snd.water,
      fire: this.snd.fire, dungeon: p.indoor && !this.inIsles && !this.inInterior, isles: this.inIsles && !this.inCoast, jungle: this.inCoast, swimming: p.swimming,
    });
  }

  private computeRegion() {
    const p = this.player.pos;
    for (const poi of POIS) if (Math.hypot(poi.x - p.x, poi.z - p.z) < poi.discover) return poi.name;
    const b = this.terrain.biomeAt(p.x, p.z);
    if (b.snow > 0.5) return 'The Frostpeaks';
    if (b.forest > 0.5) return p.x < 0 ? 'Darkpine Forest' : 'Eastwood';
    if (Math.hypot(p.x - 250, p.z - 230) < 140) return 'Mirrorlake';
    return 'Brightmeadow Vale';
  }

  private updateFocus() {
    const p = this.player;
    this.focus = null;
    if (p.dead) return;
    const cam = this.camera;
    const fwd = _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    let best = 0.45;
    for (const it of this.interactables) {
      if (!it.enabled || it.indoor !== p.indoor) continue;
      const dx = it.pos.x - p.pos.x, dz = it.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > it.radius || Math.abs(it.pos.y - p.pos.y) > 3) continue;
      if (it.kind === 'npc') {
        const n = this.npcs.find((x) => `npc_${x.def.id}` === it.id);
        if (n?.inside || n?.fightTarget) continue;
      }
      if (it.kind === 'corpse') {
        const e = [...this.corpses.entries()].find(([, v]) => v === it)?.[0];
        if (e && e.deadTime < 1) continue;
      }
      const to = _t.set(it.pos.x - cam.position.x, it.pos.y - cam.position.y, it.pos.z - cam.position.z).normalize();
      let score = to.dot(fwd);
      score += (1 - d / it.radius) * 0.3;
      if (score > best) { best = score; this.focus = it; }
    }
  }

  /** world visuals that tick in menus too */
  private updateWorld(dt: number, center: THREE.Vector3) {
    const isles = this.started && this.inIsles;
    const indoor = this.player.indoor && this.started && !isles;
    const snow = indoor || isles ? 0 : this.terrain.biomeAt(center.x, center.z).snow;
    this.weather.update(dt, dt * TIME_SCALE, this.camera.position, snow, indoor || !this.started || isles, this.hours, (x, z) => this.terrain.heightAt(x, z));
    this.sky.update(this.hours, this.camera.position, dt, this.started ? this.weather.cloud : 0, indoor, this.inInterior);
    this.water.update(this.time, center, this.sky.daylight, this.sky, this.started && !indoor ? (this.weather.snow ? 0 : this.weather.intensity) : 0, this.weather.wind);
    // window panes: dark glass reflecting the sky by day, warm lamplight after dusk
    { const lit = 1 - smoothstep01(0.25, 0.7, this.sky.daylight); WINDOW_MAT.color.setRGB(0.16 + lit * 0.84, 0.2 + lit * 0.8, 0.27 + lit * 0.73, THREE.SRGBColorSpace); }
    if (!indoor && !isles) this.groundCover.update(center.x, center.z);
    this.groundCover.group.visible = !indoor && !isles;
    this.wildlife.update(dt, center, indoor || isles);
    // fog
    const fog = this.scene.fog as THREE.Fog;
    if (indoor) {
      if (this.inInterior) { fog.color.setRGB(0.06, 0.045, 0.03); fog.near = 14; fog.far = 70; }
      else { fog.color.setRGB(0.02, 0.02, 0.025); fog.near = 4; fog.far = 45; }
      this.scene.background = fog.color;
    } else {
      fog.color.copy(this.sky.fogColor);
      const wf = this.started ? this.weather.intensity : 0;
      // denser haze at dawn/dusk and in the snowy north
      const h = this.hours;
      const mist = Math.max(0, 1 - Math.abs(h - 6.5) / 2.5) + Math.max(0, 1 - Math.abs(h - 19) / 2) * 0.5;
      const north = this.player && !isles ? Math.max(0, Math.min(1, (-this.player.pos.z - 200) / 250)) : 0;
      const wfog = this.started ? this.weather.fog : 0;
      const dense = Math.min(1, wf * 0.7 + wfog * 0.9 + mist * 0.5 + north * 0.35 + (this.weather.snow && this.weather.kind === 'storm' ? wf * 0.4 : 0));
      // a fog bank is pale and close; a blizzard is a white-out
      if (wfog > 0.05) fog.color.lerp(new THREE.Color(0xb8c0c8).multiplyScalar(0.25 + 0.75 * this.sky.daylight), wfog * 0.7);
      if (this.weather.snow && wf > 0.05) fog.color.lerp(new THREE.Color(0xd8e0e8).multiplyScalar(0.25 + 0.75 * this.sky.daylight), wf * 0.5);
      fog.near = 30 * (1 - dense * 0.85);
      fog.far = this.settings.viewDistance * 0.8 * (1 - dense * 0.45) * (this.weather.snow ? 1 - wf * 0.3 : 1) * (1 - wfog * 0.72) * (this.weather.snow && this.weather.kind === 'storm' ? 1 - wf * 0.55 : 1);
      this.scene.background = this.sky.horizon;
      const veil = Math.min(1, wfog * 0.85 + (this.weather.snow ? wf * 0.6 : wf * 0.3));
      if (veil > 0.02) this.sky.veil(fog.color, veil);
    }
    // aerial perspective: thinner looking up, glowing towards a low sun
    {
      const sd = this.sky.sunDir, wf = this.started ? this.weather.intensity : 0;
      ATMOS.sunDir.x = sd.x; ATMOS.sunDir.y = sd.y; ATMOS.sunDir.z = sd.z;
      const glow = indoor ? 0 : (0.25 + this.sky.warmth * 0.9) * this.sky.daylight * (1 - wf * 0.8);
      ATMOS.scatter.r = 0.55 * glow; ATMOS.scatter.g = 0.36 * glow; ATMOS.scatter.b = 0.18 * glow;
      ATMOS.params.x = indoor ? 0 : 0.55 * (1 - wf * 0.5);
      ATMOS.params.y = indoor ? 0 : 1;
      this.motes.update(dt, this.time, this.camera.position, this.sky.daylight, indoor, wf, this.sky.sun.color);
    }
    if (!indoor && !isles) { this.vegetation.update(this.camera.position, fog.far); this.shore.update(this.camera.position, fog.far); }
    // flames
    const t = this.time;
    for (const f of [...this.structures.flames, ...this.dungeons.flatMap((d) => d.flames)]) {
      const s = f.userData.base as number;
      f.scale.set(s / s, (0.8 + Math.sin(t * 13 + f.position.x) * 0.15 + Math.sin(t * 23 + f.position.z) * 0.1), 1);
      f.rotation.y = t * 2;
    }
    if (this.structures.windmill) this.structures.windmill.rotation.z += dt * 0.6;
    for (const pk of this.pickups) {
      const sp = pk.mesh.getObjectByName('spin');
      if (sp) { sp.rotation.y += dt * 1.5; sp.position.y = 0.45 + Math.sin(t * 2) * 0.1; }
    }
    this.updateLights(center, indoor || isles, isles);
    this.effects.update(dt);
  }

  private updateLights(center: THREE.Vector3, indoor: boolean, open = false) {
    const night = this.sky.daylight < 0.5;
    const cand = this.allLights.filter((l) => !l.off && !!l.indoor === indoor && (!l.night || night));
    cand.sort((a, b) => (a.x - center.x) ** 2 + (a.z - center.z) ** 2 - ((b.x - center.x) ** 2 + (b.z - center.z) ** 2));
    const t = this.time;
    this.lightPool.forEach((L, i) => {
      const s = cand[i];
      if (!s || (s.x - center.x) ** 2 + (s.z - center.z) ** 2 > 90 * 90) { L.intensity = 0; return; }
      L.position.set(s.x, s.y, s.z);
      L.color.setHex(s.color);
      L.distance = s.dist;
      const dayDim = indoor && !open ? 1 : 0.35 + (1 - this.sky.daylight) * 0.9;
      L.intensity = s.intensity * dayDim * (s.flicker ? 0.85 + Math.sin(t * 17 + i) * 0.08 + Math.sin(t * 29 + i * 3) * 0.07 : 1) * (indoor && !open ? 12 : 9);
    });
  }

  private render() {
    const r = this.renderer;
    this.camera.updateMatrixWorld();
    updateVisibleMatrices(this.scene);
    setCullView(this.camera, r.domElement.height);
    // indoors the sun is off, so its shadows are not drawn either
    r.shadowMap.needsUpdate = this.sky ? this.sky.sun.intensity > 0 : true;
    const fp = this.started && this.player?.view === 'first' && !this.player.dead && !this.ui.paused;
    if (this.post && (this.settings.quality !== 'low' || !this.smoothCanvas)) {
      const night = 1 - (this.sky?.daylight ?? 1);
      this.post.setBloom(this.indoor && !this.inIsles ? 0.45 : 0.2 + night * 0.3);
      // grade follows the light: gold when the sun is low, cool and blue under the moon
      {
        const w = this.indoor ? 0 : (this.sky?.warmth ?? 0), nt = this.indoor ? 0 : night;
        const gu = this.post.uniforms;
        (gu.tint.value as THREE.Color).setRGB(1.0 + w * 0.04 - nt * 0.06, 0.98 - w * 0.03 - nt * 0.02, 0.93 - w * 0.12 + nt * 0.08);
        (gu.shadowTint.value as THREE.Color).setRGB(0.96 - nt * 0.06, 0.98 - nt * 0.02, 1.02 + w * 0.03 + nt * 0.1);
        gu.saturation.value = 0.9 + w * 0.12 - nt * 0.15;
      }
      this.post.render(fp);
      return;
    }
    r.clear();
    r.render(this.scene, this.camera);
    endCullView();
    if (fp) {
      r.clearDepth();
      r.render(this.player.viewScene, this.camera);
    }
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    // Desktop: the screen's full native resolution. Phones have 3x screens and far less
    // GPU, so touch devices cap the render resolution by graphics quality.
    const dpr = window.devicePixelRatio || 1;
    const pr = this.touch ? Math.min(dpr, ({ low: 1.25, medium: 1.5, high: 2 } as const)[this.settings.quality] ?? 1.5) : dpr;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.post?.setSize(w, h, pr);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private shadowSize() {
    const q = this.settings.quality;
    if (q === 'high') return this.touch ? 2048 : 4096;
    return this.touch && q === 'low' ? 1024 : 2048;
  }

  applySettings() {
    const s = this.settings;
    this.audio.setVolume(s.volume);
    this.audio.setMusic(s.music);
    this.renderer.shadowMap.enabled = s.shadows;
    this.post.setQuality(s.quality);
    this.sky.setShadowQuality(this.shadowSize());
    this.sky.sun.castShadow = s.shadows;
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
    this.resize();
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* ignore */ }
  }

  private loadSettings() {
    try {
      const s = localStorage.getItem(SETTINGS_KEY);
      if (s) Object.assign(this.settings, JSON.parse(s));
    } catch { /* ignore */ }
  }

  // ================================================================ saving
  saveExists() {
    try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; }
  }

  saveGame(silent = false) {
    if (!this.started || this.player.dead) return;
    const p = this.player;
    const data = {
      v: 1,
      stats: this.stats.serialize(),
      inv: this.inv.serialize(),
      quests: this.quests.serialize(),
      player: { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, camYaw: p.camYaw, indoor: p.indoor, view: p.view },
      hours: this.hours, day: this.day, weather: this.weather.serialize(), interiorDoor: this.interiorDoor,
      discovered: [...this.discovered], collected: [...this.collected].filter((c) => !c.startsWith('drop_')), flags: this.flags,
      chests: Object.fromEntries(this.chests.map((c) => [c.id, { items: c.container.items, gold: c.container.gold, rolled: c.container.rolled, opened: c.container.opened }])),
      merchants: this.merchants,
      enemyMap: Object.fromEntries(this.spawnEnemies.map((e, i) => [this.spawnKey(i), e && e.dead ? this.respawnDay[i] || -1 : 0]).filter(([, v]) => v)),
      bounties: this.bounties.serialize(),
      broken: this.breakables.serialize(),
      goals: this.goals.serialize(),
      veins: this.veinRegrow,
    };
    // randomly rolled items that still exist somewhere are saved with the game
    (data as Record<string, unknown>).gen = generatedIn(JSON.stringify(data));
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      if (!silent) this.notify('Game saved.', 'info');
    } catch {
      this.notify('Could not save the game (storage unavailable).', 'warn');
    }
  }

  loadGame() {
    let data: ReturnType<typeof JSON.parse>;
    try { data = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null'); } catch { data = null; }
    if (!data) { this.notify('No saved game found.', 'warn'); return; }
    registerGenerated(data.gen);
    this.stats.load(data.stats);
    this.inv.load(data.inv);
    this.quests.load(data.quests);
    this.hours = data.hours; this.day = data.day;
    this.weather.load(data.weather);
    this.interiorDoor = data.interiorDoor ?? null;
    { // bring back the way out of a shared house
      const src = this.interiorDoor && this.structures.doors.find((x) => x.id === this.interiorDoor), which = interiorAt(data.player?.x ?? 0);
      if (src && which && this.interiorDoor !== `${which}_enter`) {
        const virt = this.structures.doors.find((x) => x.id === `${which}_enter`);
        if (virt) Object.assign(virt, { x: src.x, y: src.y, z: src.z, out: src.out }); else this.structures.doors.push({ ...src, id: `${which}_enter` });
      }
    }
    this.discovered = new Set(data.discovered);
    this.flags = data.flags ?? {};
    // pickups: remove collected
    const coll = new Set<string>(data.collected);
    for (const pk of [...this.pickups]) {
      if (coll.has(pk.id) || pk.id.startsWith('drop_')) {
        pk.mesh.parent?.remove(pk.mesh);
        if (pk.light) pk.light.off = true;
        this.pickups.splice(this.pickups.indexOf(pk), 1);
        this.interactables.splice(this.interactables.indexOf(pk.it), 1);
      }
    }
    // re-add pickups that exist in the world but were removed by a later state
    for (const p of [...this.structures.pickups, ...this.dungeons.flatMap((d) => d.pickups)]) {
      if (!coll.has(p.id) && !this.pickups.find((x) => x.id === p.id)) { this.collected.delete(p.id); this.addPickup(p.id, p.item, p.qty, new THREE.Vector3(p.x, p.y, p.z), !!p.indoor); }
    }
    this.collected = coll;
    for (const c of this.chests) {
      const s = data.chests?.[c.id];
      if (s) { c.container.items = s.items; c.container.gold = s.gold; c.container.rolled = !!s.rolled; c.container.opened = !!s.opened; }
      c.lid.rotation.x = 0;
    }
    if (data.merchants) this.merchants = data.merchants;
    if (this.flags.clawOpen) { this.dungeon.openClawDoor(); const it = this.interactables.find((x) => x.id === 'claw_door'); if (it) it.enabled = false; }
    // enemies
    this.resetEnemies();
    const keyed: Record<string, number> = data.enemyMap ?? {};
    this.spawnSpecs.forEach((_, i) => {
      const v = data.enemyMap ? keyed[this.spawnKey(i)] : (data.enemies as number[] | undefined)?.[i];
      const e = this.spawnEnemies[i];
      if (!e || !v) return;
      const spec = this.spawnSpecs[i];
      if (spec.unique || v > this.day || v === -1) {
        e.dead = true; e.health = 0; e.state = 'dead'; e.deadTime = 999; e.anim.dead = 1; e.looted = true;
        e.model.root.visible = false;
        this.respawnDay[i] = spec.unique ? 0 : Math.max(v, this.day + 1);
      }
    });
    this.bounties.load(data.bounties);
    this.breakables.load(data.broken);
    this.syncTreasure();
    this.goals.load(data.goals);
    this.veinRegrow = data.veins ?? {};
    this.refreshVeins();
    for (const w of this.structures.wayshrines) { const it = this.interactables.find((x) => x.id === w.id); if (it) it.name = this.flags[`prayed_${w.id}`] ? 'Consecrated Wayshrine' : 'Defiled Wayshrine'; }
    const p = this.player;
    p.revive();
    this.stats.load(data.stats);
    p.buildModel();
    p.pos.set(data.player.x, data.player.y, data.player.z);
    p.vel.set(0, 0, 0);
    p.yaw = data.player.yaw; p.camYaw = data.player.camYaw; p.indoor = data.player.indoor; p.view = data.player.view ?? 'third';
    p.fallStartY = p.pos.y;
    p.lock = null;
    if (this.preview) { this.scene.remove(this.preview.root); this.preview = null; }
    this.start();
    this.notify('Game loaded.', 'info');
    setTimeout(() => this.ui.hud.goalCard('Welcome back', this.goals.nextGoals()), 1200);
  }
}

const _f = new THREE.Vector3();
const _t = new THREE.Vector3();
const frame = () => new Promise<void>((r) => setTimeout(r, 30));
void clamp; void WORLD_HALF;
export type { Sfx };

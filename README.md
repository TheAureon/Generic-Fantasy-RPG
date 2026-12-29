# Golden Legend — a low-poly fantasy RPG

An open-world action RPG in the spirit of the Elder Scrolls games and Zelda, built with
**Three.js + TypeScript + Vite**. Terrain, buildings, music and sound effects are procedural.
Characters, creatures, trees and props are CC0 low-poly models by Quaternius and Kenney,
see [Art credits](#art-credits). If a model fails to load, the game falls back to its own
procedural version.

## Running

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm run build:single  # one self-contained dist-single/index.html (open it directly, no server)
```

## Features

**World**
- Procedural 1.6 km × 1.6 km open world with three blended biomes: Brightmeadow Vale (meadows), Darkpine Forest and Eastwood (forests), and the Frostpeaks (snow mountains). It also has a lake, roads and a ring of mountains at the edge of the map.
- Day/night cycle with a sun and moon, stars, drifting clouds, and dynamic rain and snow.
- The walled village of **Oakvale**: an inn, a forge, an alchemist, the elder's hall, a barracks, a market and homes.
- **11 discoverable locations**: farms with a windmill, a bandit hideout, a hunting lodge, a watchtower with a spiral stair, a lake shrine, the Warden Stones, a troll lair, a spider thicket, ancient ruins, and **Hollowpeak Barrow**, a hand-built dungeon with a locked claw door and a boss.

**Graphics**
- Post-processing: multisampled HDR rendering, bloom (fires, windows, spells, the sun), ACES tone mapping, a colour grade with split toning and a vignette, and GTAO ambient occlusion on the High preset.
- Sky shader with a sun disc, halo and dusk horizon glow. Clouds pick up colour from the horizon, so they turn pink at sunset.
- Water shader that reads the terrain heightmap: shallow-to-deep colour, animated shoreline foam, waves and sun sparkles.
- Wind-animated grass, trees and bushes. Terrain has baked cavity shading, rock layers, dry and lush grass patches, and rock faces on the snowy mountains.
- Torch-lit dungeon, plus a carried lantern glow indoors.
- Graphics quality setting (Low / Medium / High) in Settings.

**Character**
- Character creation: 4 races (Human, Elf, Dwarf, Orc), each with skill bonuses, plus skin, hair style, hair colour, beard and clothing.
- You can switch between first and third person. First person draws arms and weapons as a separate viewmodel.
- **Three progression systems working together:**
  - *Skill-based (TES style):* 9 skills that level up as you use them. Each skill increase also gives character XP.
  - *Classic levels:* XP from skills, kills, quests and discoveries. Each level-up gives +10 Health, Magicka or Stamina and a perk point. There are 18 perks.
  - *Zelda style:* 8 hidden **Vitality Crystals** each permanently raise health and stamina, alongside gear tiers (iron → steel → silverleaf → unique).
- Warden Stone blessings: Warrior, Mage or Thief.

**Combat**
- Melee: light attacks, hold for a power attack, combos, hit-stop and screen shake.
- Blocking, plus **timed parries** that stagger the attacker.
- Dodge rolls with invincibility frames, and Z-targeting lock-on.
- Bows with draw strength, arrow drop and ammo types.
- 6 spells: Firebolt (area damage), Frost Spike (slows), Chain Spark (jumps between enemies), Mend Wounds, Stoneskin and Wisplight.
- **Stealth:** enemies have line of sight and an awareness meter, so sneaking matters. Sneak attacks deal 3× damage, or 5× with a perk.
- Huntable wildlife (deer, stags, foxes) that grazes and bolts when it notices you.
- 13 enemy types, including bosses with special attacks: frost nova, summoning minions, ground slam, web spit and a charge. Enemies also have weaknesses, for example trolls and undead are weak to fire.

**RPG systems**
- 8 quests: the main questline, 5 side quests and 2 misc quests. Each has stages, compass and map markers, and rewards.
- Branching dialogue with conditions and actions. NPCs have daily routines, and villagers go home at night.
- Inventory and equipment: weapons, armour, shields, rings, amulets, potions, food, spell tomes, carry weight.
- 6 merchants. Prices scale with the Speech skill, and stock restocks over time.
- Loot from chests and corpses. Non-unique enemies respawn after a few days.
- Compass, world map with fast travel, quest journal, waiting and sleeping, autosave, quick save (F5) and quick load (F9).

## Controls

| Key | Action |
| --- | --- |
| WASD / Mouse | Move / look |
| Shift · Space · C | Sprint · Jump · Sneak |
| Q or Alt | Dodge roll |
| Left mouse | Attack (hold for power attack) / draw bow |
| Right mouse | Block (tap right before a hit to parry) / aim |
| F · 1–6 | Cast spell · select spell |
| E | Interact / talk / loot |
| Z or Middle mouse | Lock on |
| V / Mouse wheel | First/third person · zoom |
| Tab/I · P · K · J · O · M | Inventory · Magic · Skills · Quests · Deeds · Map |
| T | Wait |
| F5 / F9 | Quick save / quick load |
| Esc | Pause |

## Art credits

The `src/assets/models/` folder contains a curated subset of CC0 1.0 (public domain) models.
Crediting is not required, but we credit them gladly:

- **Quaternius** (https://quaternius.com): animated adventurers, townsfolk, skeletons, orc, yeti, wolf, deer, stag, fox
- **Kenney** (https://kenney.nl): Nature Kit trees, rocks, bushes, flowers and props

The models came from the `@netforge/asset-library-files` npm package, which bundles them with per-pack licence
verification. See `src/assets/models/NOTICE-third-party.txt` and `src/assets/models/CC0-1.0.txt`.
The game remaps the Kenney kits' pastel palette to its own colours when it loads them.

## Music credits

The score plays recorded instrument notes from the **FluidR3 GM** soundfont by Frank Wen, as rendered by
[gleitz/midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts), used under the
[Creative Commons Attribution 3.0](https://creativecommons.org/licenses/by/3.0/) licence.
`scripts/build-instruments.mjs` downloads them and writes the trimmed subset to `src/data/instrumentSamples.ts`.

Dev tools for inspecting models: `/tools/viewer.html?models=a,b` (grid with measured sizes) and
`/tools/rig.html?rig=player_m&mode=attack` (animation and attachment testing).

## Code layout

```
src/
  core/      math & noise, input, procedural audio
  data/      items, spells, skills/perks/races, enemies, NPCs + dialogue, quests, world layout
  world/     terrain, collision, sky/weather/water, vegetation, structures, dungeon
  render/    asset loader + animated model wrapper, procedural rigs (fallback), item meshes, particles, post FX
  entities/  actor physics, player, enemies (AI), NPCs, projectiles
  game/      Game orchestrator, stats, inventory, quest log
  ui/        HUD and all menus
```

export type SpellId = 'firebolt' | 'frostspike' | 'lightning' | 'heal' | 'stoneskin' | 'wisplight' | 'holylight';

export interface SpellDef {
  id: SpellId;
  name: string;
  school: 'destruction' | 'restoration';
  cost: number;
  kind: 'projectile' | 'chain' | 'self';
  damage?: number;
  heal?: number;
  color: number;
  cooldown: number;
  desc: string;
}

export const SPELLS: Record<SpellId, SpellDef> = {
  firebolt: { id: 'firebolt', name: 'Firebolt', school: 'destruction', cost: 22, kind: 'projectile', damage: 22, color: 0xff6020, cooldown: 0.7,
    desc: 'Hurl a bolt of fire that explodes on impact, burning nearby foes.' },
  frostspike: { id: 'frostspike', name: 'Frost Spike', school: 'destruction', cost: 28, kind: 'projectile', damage: 20, color: 0x80d0ff, cooldown: 0.8,
    desc: 'A piercing shard of ice that slows the target and drains stamina.' },
  lightning: { id: 'lightning', name: 'Chain Spark', school: 'destruction', cost: 38, kind: 'chain', damage: 26, color: 0xc0a0ff, cooldown: 1.0,
    desc: 'Lightning arcs from your hand and jumps between up to three enemies.' },
  heal: { id: 'heal', name: 'Mend Wounds', school: 'restoration', cost: 30, kind: 'self', heal: 45, color: 0xfff080, cooldown: 1.2,
    desc: 'Heals you for 45 health.' },
  stoneskin: { id: 'stoneskin', name: 'Stoneskin', school: 'restoration', cost: 45, kind: 'self', color: 0xb0a080, cooldown: 2,
    desc: 'Your skin hardens, granting +40 armour for 60 seconds.' },
  holylight: { id: 'holylight', name: 'Holy Light', school: 'restoration', cost: 40, kind: 'self', damage: 45, heal: 20, color: 0xfff0a0, cooldown: 2,
    desc: 'A burst of sacred light: sears undead within 9 metres for 45 damage and heals you for 20.' },
  wisplight: { id: 'wisplight', name: 'Wisplight', school: 'restoration', cost: 15, kind: 'self', color: 0xd0f0ff, cooldown: 2,
    desc: 'Summons a floating light that follows you for 120 seconds.' },
};

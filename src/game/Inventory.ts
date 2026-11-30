import { item, ITEMS } from '../data/items';
import type { ItemStack } from './types';

export type Slot = 'weapon' | 'shield' | 'head' | 'body' | 'amulet' | 'ring' | 'ammo';

export const HOTBAR_SIZE = 8;
/** hotbar slots 0..2 are reserved for one melee weapon, one staff and one bow */
export type WeaponCat = 'melee' | 'staff' | 'bow';
export const WEAPON_SLOTS: Record<WeaponCat, number> = { melee: 0, staff: 1, bow: 2 };

export function weaponCat(id: string): WeaponCat | null {
  const w = item(id).weapon;
  if (!w) return null;
  return w.kind === 'bow' ? 'bow' : w.kind === 'staff' ? 'staff' : 'melee';
}

export class Inventory {
  items: ItemStack[] = [];
  gold = 0;
  equipped: Record<Slot, string | null> = { weapon: null, shield: null, head: null, body: null, amulet: null, ring: null, ammo: null };
  onChange: (() => void) | null = null;
  hotbar: (string | null)[] = new Array(HOTBAR_SIZE).fill(null);
  /** shield put away while a two-handed weapon is drawn */
  stowedShield: string | null = null;

  /** Put an item on the hotbar. Weapons go to their category slot (replacing
   *  any other weapon of that kind); other usable items go to `slot` (3..7) or the first free one. */
  assignHotbar(id: string, slot?: number): number {
    const cat = weaponCat(id);
    let target: number;
    if (cat) target = WEAPON_SLOTS[cat];
    else {
      const d = item(id);
      if (!['potion', 'food', 'book', 'jewelry', 'shield', 'armor', 'ammo', 'misc'].includes(d.type) || d.type === 'quest') return -1;
      if (slot !== undefined && slot >= 3 && slot < HOTBAR_SIZE) target = slot;
      else {
        const existing = this.hotbar.indexOf(id);
        if (existing >= 3) return existing;
        target = this.hotbar.findIndex((h, i) => i >= 3 && (!h || this.count(h) <= 0));
        if (target < 0) target = HOTBAR_SIZE - 1;
      }
    }
    const prev = this.hotbar.indexOf(id);
    if (prev >= 0 && prev !== target) this.hotbar[prev] = null;
    this.hotbar[target] = id;
    this.onChange?.();
    return target;
  }

  clearHotbar(slot: number) { this.hotbar[slot] = null; this.onChange?.(); }

  count(id: string) {
    return this.items.find((s) => s.id === id)?.qty ?? 0;
  }

  add(id: string, qty = 1) {
    if (!ITEMS[id]) return;
    const s = this.items.find((x) => x.id === id);
    if (s) s.qty += qty;
    else this.items.push({ id, qty });
    // first weapon of a kind fills its hotbar slot automatically
    const cat = weaponCat(id);
    if (cat && !this.hotbar[WEAPON_SLOTS[cat]]) this.hotbar[WEAPON_SLOTS[cat]] = id;
    if (item(id).type === 'ammo' && !this.equipped.ammo) this.equipped.ammo = id;
    this.onChange?.();
  }

  remove(id: string, qty = 1): boolean {
    const s = this.items.find((x) => x.id === id);
    if (!s || s.qty < qty) return false;
    s.qty -= qty;
    if (s.qty <= 0) {
      this.items.splice(this.items.indexOf(s), 1);
      for (const k of Object.keys(this.equipped) as Slot[]) if (this.equipped[k] === id) this.equipped[k] = null;
      // weapons leave the bar when gone; consumables stay (shown empty) so restocking refills them
      if (weaponCat(id)) this.hotbar = this.hotbar.map((h) => (h === id ? null : h));
      if (this.stowedShield === id) this.stowedShield = null;
      if (item(id).type === 'ammo') this.autoAmmo();
    }
    this.onChange?.();
    return true;
  }

  autoAmmo() {
    const best = this.items.filter((s) => item(s.id).type === 'ammo').sort((a, b) => (item(b.id).ammoDamage ?? 0) - (item(a.id).ammoDamage ?? 0))[0];
    this.equipped.ammo = best ? best.id : null;
  }

  slotFor(id: string): Slot | null {
    const d = item(id);
    if (d.weapon) return 'weapon';
    if (d.shield) return 'shield';
    if (d.armor) return d.armor.slot;
    if (d.jewelry) return d.jewelry.slot;
    if (d.type === 'ammo') return 'ammo';
    return null;
  }

  isEquipped(id: string) {
    return Object.values(this.equipped).includes(id);
  }

  equip(id: string) {
    const slot = this.slotFor(id);
    if (!slot || this.count(id) <= 0) return;
    if (this.equipped[slot] === id && slot !== 'ammo') { this.equipped[slot] = null; this.onChange?.(); return; }
    this.equipped[slot] = id;
    const d = item(id);
    if (slot === 'weapon') {
      const cat = weaponCat(id)!;
      this.hotbar = this.hotbar.map((h, i) => (i >= 3 && h === id ? null : h));
      this.hotbar[WEAPON_SLOTS[cat]] = id;
      if (d.weapon?.twoHanded) {
        if (this.equipped.shield) this.stowedShield = this.equipped.shield;
        this.equipped.shield = null;
      } else if (!this.equipped.shield && this.stowedShield && this.count(this.stowedShield) > 0) {
        this.equipped.shield = this.stowedShield;
        this.stowedShield = null;
      }
    }
    if (slot === 'shield') {
      const w = this.equipped.weapon ? item(this.equipped.weapon) : null;
      if (w?.weapon?.twoHanded) this.equipped.weapon = null;
      this.stowedShield = null;
    }
    this.onChange?.();
  }

  unequip(slot: Slot) {
    this.equipped[slot] = null;
    this.onChange?.();
  }

  get weight() {
    return this.items.reduce((w, s) => w + item(s.id).weight * s.qty, 0);
  }

  serialize() {
    return { items: this.items.map((s) => ({ ...s })), gold: this.gold, equipped: { ...this.equipped }, hotbar: [...this.hotbar], stowedShield: this.stowedShield };
  }

  load(d: ReturnType<Inventory['serialize']>) {
    this.items = d.items.filter((s) => ITEMS[s.id]);
    this.gold = d.gold;
    this.equipped = { ...this.equipped, ...d.equipped };
    this.stowedShield = d.stowedShield ?? null;
    this.hotbar = new Array(HOTBAR_SIZE).fill(null);
    if (d.hotbar) d.hotbar.forEach((h, i) => { if (h && ITEMS[h] && i < HOTBAR_SIZE) this.hotbar[i] = h; });
    else {
      // older saves: build a bar from what the player carries
      for (const s of this.items) { const c = weaponCat(s.id); if (c && !this.hotbar[WEAPON_SLOTS[c]]) this.hotbar[WEAPON_SLOTS[c]] = s.id; }
      if (this.equipped.weapon) this.hotbar[WEAPON_SLOTS[weaponCat(this.equipped.weapon)!]] = this.equipped.weapon;
      this.items.filter((s) => item(s.id).type === 'potion').slice(0, 5).forEach((s, i) => (this.hotbar[3 + i] = s.id));
    }
    this.onChange?.();
  }
}

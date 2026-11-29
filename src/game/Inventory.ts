import { item, ITEMS } from '../data/items';
import type { ItemStack } from './types';

export type Slot = 'weapon' | 'shield' | 'head' | 'body' | 'amulet' | 'ring' | 'ammo';

export class Inventory {
  items: ItemStack[] = [];
  gold = 0;
  equipped: Record<Slot, string | null> = { weapon: null, shield: null, head: null, body: null, amulet: null, ring: null, ammo: null };
  onChange: (() => void) | null = null;

  count(id: string) {
    return this.items.find((s) => s.id === id)?.qty ?? 0;
  }

  add(id: string, qty = 1) {
    if (!ITEMS[id]) return;
    const s = this.items.find((x) => x.id === id);
    if (s) s.qty += qty;
    else this.items.push({ id, qty });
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
    if (slot === 'weapon' && d.weapon?.twoHanded) this.equipped.shield = null;
    if (slot === 'shield') {
      const w = this.equipped.weapon ? item(this.equipped.weapon) : null;
      if (w?.weapon?.twoHanded) this.equipped.weapon = null;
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
    return { items: this.items.map((s) => ({ ...s })), gold: this.gold, equipped: { ...this.equipped } };
  }

  load(d: ReturnType<Inventory['serialize']>) {
    this.items = d.items.filter((s) => ITEMS[s.id]);
    this.gold = d.gold;
    this.equipped = { ...this.equipped, ...d.equipped };
    this.onChange?.();
  }
}

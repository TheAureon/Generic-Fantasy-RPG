import type * as THREE from 'three';

export interface ItemStack {
  id: string;
  qty: number;
}

export interface Container {
  id: string;
  name: string;
  items: ItemStack[];
  gold: number;
  /** random bonus loot already rolled */
  rolled?: boolean;
  /** opened by the player at least once */
  opened?: boolean;
}

export type InteractKind = 'chest' | 'door' | 'pickup' | 'npc' | 'stone' | 'corpse' | 'bed' | 'lever';

export interface Interactable {
  id: string;
  kind: InteractKind;
  pos: THREE.Vector3;
  radius: number;
  /** "Open", "Talk", "Take" ... */
  verb: string;
  name: string;
  /** dungeon or overworld */
  indoor: boolean;
  enabled: boolean;
  action: () => void;
}

export interface Notifier {
  notify(text: string, kind?: 'info' | 'quest' | 'skill' | 'level' | 'warn' | 'discover'): void;
}

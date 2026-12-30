import { Run } from './casino-run';
import { describePerk, Perk, PERKS, TIERS, usesLeft } from './perks';
import { copies, trinketColor, TrinketId, TRINKETS } from './trinkets';

// How snacks and trinkets look in a list of choices

export function snackChoice(run: Run, perk: Perk) {
  const { name, tier } = PERKS[perk.id];
  const waistbands = copies(run, 'waistband');
  const { left } = usesLeft(perk, waistbands);
  return {
    id: perk.id,
    label: left ? `${name} x${left}` : name,
    color: TIERS[tier].color,
    detail: describePerk(perk, waistbands),
  };
}

export function trinketChoice(id: TrinketId) {
  const { name, icon, effect, isCursed } = TRINKETS[id];
  return { id, icon, label: name + (isCursed ? ' (cursed)' : ''), color: trinketColor(id), detail: effect };
}

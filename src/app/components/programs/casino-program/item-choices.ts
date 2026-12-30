import { Run } from './casino-run';
import { describePerk, Perk, PERKS, TIERS, usesLeft } from './perks';
import { snackLimit } from './skills';
import { copies, trinketColor, TrinketId, TRINKETS } from './trinkets';

const LASTING = 'It’s on its last use, which lasts until the hour is up.';

// How snacks and trinkets look in a list of choices

/** What a snack does for you, with everything that changes it. */
export function describeSnack(run: Run, perk: Perk): string {
  const { id, isLasting } = perk;
  const text = describePerk({ id, limit: snackLimit(run, perk) }, copies(run, 'waistband'));
  return isLasting ? `${text} ${LASTING}` : text;
}

export function snackChoice(run: Run, perk: Perk) {
  const { name, tier } = PERKS[perk.id];
  const { left } = usesLeft(perk, copies(run, 'waistband'));
  return {
    id: perk.id,
    label: left ? `${name} x${left}` : name,
    color: TIERS[tier].color,
    detail: describeSnack(run, perk),
  };
}

export function trinketChoice(id: TrinketId) {
  const { name, icon, effect, isCursed } = TRINKETS[id];
  return { id, icon, label: name + (isCursed ? ' (cursed)' : ''), color: trinketColor(id), detail: effect };
}

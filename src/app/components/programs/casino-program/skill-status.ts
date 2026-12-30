import { ActivePerk } from '../casino/casino-seat';
import { hotBonus, Run } from './casino-run';
import {
  brokeTimes,
  grudgeShare,
  isBig,
  rankOf,
  rescueChips,
  SKILL_IDS,
  SkillId,
  skillColor,
  SKILLS,
  TREES,
} from './skills';

/** The skills you have, from the top of each tree down. */
export function ownedSkills(run: Run): SkillId[] {
  return SKILL_IDS.filter((id) => rankOf(run, id));
}

/** The big ones among them. You could only ever have the one. */
export function bigSkill(run: Run): SkillId | undefined {
  return ownedSkills(run).find(isBig);
}

/** A skill you have, with how it's doing right now. */
export function describeSkill(run: Run, id: SkillId): ActivePerk {
  const { name, ranks, tree, effect } = SKILLS[id];
  const rank = rankOf(run, id);
  return {
    name,
    type: `Skill, ${TREES[tree].name}`,
    text: effect(rank),
    color: skillColor(id),
    tag: ranks > 1 ? `${rank}/${ranks}` : undefined,
    note: noteOf(run, id),
  };
}

function noteOf(run: Run, id: SkillId): string | undefined {
  switch (id) {
    case 'onfire':
      return `The next win pays ${percent(hotBonus(run).share)} extra.`;
    case 'cleanplate':
      return run.hasCleanPlate ? 'It’s waiting for your next win.' : undefined;
    case 'grudge':
      return run.grudge ? `The next win pays ${percent(grudgeShare(run))} extra.` : undefined;
    case 'rockbottom': {
      const chips = rescueChips(run);
      const next = chips
        ? `Next time, you come back with ${chips.toLocaleString('en-US')}.`
        : 'Next time, there’s nothing left to come back with.';
      return run.brokes ? `Wins pay x${brokeTimes(run)}. ${next}` : next;
    }
    default:
      return undefined;
  }
}

function percent(share: number): string {
  return `${Math.round(share * 100).toLocaleString('en-US')}%`;
}

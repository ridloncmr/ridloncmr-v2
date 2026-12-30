import { ActivePerk } from '../casino/casino-seat';
import {
  applauseTimes,
  handcuffLosses,
  handcuffTimes,
  hotBonus,
  lossesToLeave,
  pangsTimes,
  pigTimes,
  Run,
  traySize,
} from './casino-run';
import { TITLES } from './titles';
import { copies, TrinketId, trinketColor, TRINKETS } from './trinkets';

interface Status {
  tag?: string;
  note?: string;
}

/** A trinket the way it shows up in your pockets, with how it's doing right now. */
export function describeTrinket(run: Run, id: TrinketId): ActivePerk {
  const { name, icon, effect, isCursed } = TRINKETS[id];
  const type = isCursed ? 'Cursed trinket' : 'Trinket';
  return { name, type, icon, text: effect, color: trinketColor(id), ...statusOf(run, id) };
}

function statusOf(run: Run, id: TrinketId): Status {
  const isCopied = copies(run, id) > 1;
  const { streak, trinkets, fakes, perks, pig } = run;
  switch (id) {
    case 'blender':
      return { tag: '[+]', note: 'Click it to blend something.' + (isCopied ? ' It goes up two tiers.' : '') };
    case 'watch':
      return { note: isCopied ? 'A win turns the clock back one round, up to the start of the hour.' : undefined };
    case 'matchbook': {
      const tag = `+${Math.round(hotBonus(run).share * 100)}%`;
      return { tag, note: `The next win at the hot table pays ${tag}.` };
    }
    case 'applause': {
      const times = applauseTimes(run, streak + 1);
      return { tag: `x${compact(times)}`, note: `The next win pays x${exact(times)}.` };
    }
    case 'lawyer':
      return { note: isCopied ? 'Refunds pay three times.' : undefined };
    case 'photocopy': {
      const other = trinkets.find((other) => other !== id);
      return { note: other ? `Copying the ${TRINKETS[other].name}.` : 'Copying nothing. It’s very good at it.' };
    }
    case 'fakeid':
      return {
        tag: fakes.map((title) => TITLES[title].name).join(' + '),
        note: fakes.map((title) => `The ${TITLES[title].name}: ${TITLES[title].ongoing ?? TITLES[title].effect}`).join(' '),
      };
    case 'shorts':
      return { tag: `${perks.length} held`, note: `Room for one of everything, or ${traySize(run)}.` };
    case 'socks':
      return {
        tag: `streak ${exact(streak)}`,
        note: `Your streak is ${exact(streak)}.` + (isCopied ? ' Losses add 2 to it, and cost triple.' : ''),
      };
    case 'tapeworm':
      return { note: isCopied ? 'Snacks go off four times, and lose 2 uses a round.' : undefined };
    case 'handcuffs': {
      const goal = handcuffLosses(run);
      const lost = Math.min(goal, run.at ? run.tableLosses : 0);
      const left = lossesToLeave(run);
      return {
        tag: `${lost}/${goal}`,
        note:
          `Tables pay x${handcuffTimes(run)}. ` +
          (run.at && !left ? 'You can leave.' : `Lose ${left || goal} real bets${lost ? ' more' : ''} to leave.`),
      };
    }
    case 'pig':
      return { tag: compact(pig), note: `There’s ${exact(pig)} in the pig. It’ll pay ${exact(pig * pigTimes(run))}.` };
    case 'pangs': {
      const times = pangsTimes(run);
      return { tag: `x${compact(times)}`, note: `The next win pays x${exact(times)}.` };
    }
    case 'waistband':
      return { note: isCopied ? 'Each snack gets two uses.' : undefined };
    case 'raccoon':
      return { note: isCopied ? 'It digs up two, if there’s room.' : undefined };
  }
}

function exact(count: number): string {
  return count.toLocaleString('en-US');
}

/** Such as 1.2M, once there isn't room for the rest. */
function compact(count: number): string {
  if (count < 10_000) return exact(count);
  return count.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 });
}

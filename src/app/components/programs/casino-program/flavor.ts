import type { EntrantId, PatronId, PrizeType } from './drawing';
import type { Host, Offer } from './encounters';
import { PlaceId } from './floor-map';

// Everything anyone says in here

export const ARRIVAL = [
  'You walk in. The carpet is a crime. The witnesses are also carpet.',
  'You walk in. It smells like cigars, and it’s been non-smoking since 2007.',
  'You walk in. There are no clocks. There is one clock. It’s yours now.',
];

/** The way you came in is a gift shop now. */
export const LOCKED_IN = 'The door locks behind you. It smells like new T-shirts.';

export const RETURN = [
  'You’re back. Nobody asked where you went.',
  'You’re back. The carpet remembers you.',
];

/** Now and then, for no reason. */
export const AMBIENCE = [
  'A cheer goes up from the slots. Then a sigh. Same guy.',
  'The lights flicker. Management calls it ambience.',
  'Someone asks for a new deck. Someone asks for a new dealer. Someone asks for a ride.',
  'A man at the bar explains his system. The bartender has the same system. It’s a second job.',
  'The ATM is out of money. The ATM knows how you feel.',
  'Somebody yells “ONE MORE.” It’s the fourth one more.',
  'A bachelorette party arrives. A different, quieter one leaves.',
  'You catch your reflection in a slot machine. It’s up forty bucks.',
];

export interface PatronKind {
  id: Host;
  glyph: string;
  name: string;
  lines: string[];
}

export const PATRONS: PatronKind[] = [
  {
    id: 'earl',
    glyph: 'E',
    name: 'Earl',
    lines: [
      'This machine’s due. It’s been due since 1994.',
      'I’m not down. I’m pre-up.',
      'Free drinks here. This one cost me eleven hundred dollars.',
      'Hot table pays extra. I found that out from across the room, at a cold one.',
      'I quit gambling once. Worst odds I ever took.',
    ],
  },
  {
    id: 'barb',
    glyph: 'B',
    name: 'Barb',
    lines: [
      'I play my grandkids’ birthdays. They’re all terrible numbers. Lovely kids.',
      'I came in for the bathroom. That was a Tuesday.',
      'Forty years, hon, and I’ve never found the bathroom. I’ve stopped asking. I’ve stopped needing to.',
      'They say there’s a bathroom. They say a lot of things here.',
      'Get the snacks early, hon. They charge more once you start winning.',
      'My husband thinks I’m at church. He’s over there, at the slots.',
      'If something at concessions is glowing, buy it. Don’t ask it questions.',
    ],
  },
  {
    id: 'vince',
    glyph: 'V',
    name: 'Vince',
    lines: [
      'I count cards. That one was a card. So was that one.',
      'It’s not a problem if you have a spreadsheet.',
      'I had pocket aces once. I still talk about them. I’m doing it now.',
      'You’ve got three snacks and no free hands. That’s not a strategy, that’s a picnic.',
      'I only bet what I can afford to lose. I’ve also stopped checking.',
    ],
  },
  {
    id: 'sal',
    glyph: 'S',
    name: 'Slow-Roll Sal',
    lines: [
      'I’ve got good news. Hang on. Wait for it. No, I lost.',
      'They’ll be broke by 4 AM if you keep going. The casino, I mean. Probably.',
      'I went all in on a feeling. The feeling was hunger.',
      'Never chase your losses. They’re faster than you, and they’ve got a head start.',
      'Bank’s right there, kid. Nobody ever listens. I never listen.',
    ],
  },
];

/** Only here now and then. */
export const VISITORS: PatronKind[] = [
  {
    id: 'drunk',
    glyph: 'D',
    name: 'The Drunk',
    lines: ['Shh. I’m not here. I was asked not to be here.'],
  },
];

export const ENTRANT_NAMES: Record<EntrantId, string> = {
  you: 'You',
  earl: 'Earl',
  barb: 'Barb',
  vince: 'Vince',
  sal: 'Sal',
};

/** For when you're at a table and someone wants you. */
export const ARRIVALS: Partial<Record<Offer['type'], string>> = {
  drunk: 'Someone on the floor is looking for you. He’s leaning on a plant.',
  bathroom: 'There’s a hum coming from the bathroom. Nobody else seems to hear it. Nobody else seems to know there’s a bathroom.',
  ask: 'Vince is on the floor, trying to catch your eye. He wants something.',
  return: 'Vince is back on the floor. He has the face of a man with an explanation.',
};

export const DRUNK_PITCH =
  '“You look like somebody who buys things,” says the Drunk. He opens his coat. “One. Pick one. I need the other one for court.”';
export const BATHROOM_PITCH = 'There’s something on the floor. It’s humming. It’s between you and the sink.';
/** When there isn't. */
export const OCCUPIED = 'Occupied. It’s been occupied since 2007.';
export const ASK_PITCH =
  '“Can I borrow something? One hour,” says Vince. “I always bring things back. I don’t always bring back the same things.”';
export const RETURN_PITCH = '“Good as new,” says Vince, holding out something you’ve never seen before.';
export const FORGOT = '“What trinket?” says Vince. He looks you right in the eye. He’s practiced this.';
export const KEPT = 'Vince shrugs and keeps the rest.';
export const PIG_WARNING = 'Whatever’s in the pig goes with it.';
export const LENT = 'Vince puts it in his pocket and pats the pocket. “One hour.”';

/** What a drawing's winner says when you come to ask about the prize. */
export const DEAL_PITCH: Record<PatronId, string> = {
  earl: '“I don’t need it,” says Earl. “I need one more spin. Make me an offer. Here’s the offer.”',
  barb: '“It’s a bit much for me, hon,” says Barb. “You got anything to eat?”',
  vince: '“I’ll trade you,” says Vince. “Straight up. No money. Money’s how they track you.”',
  sal: '“I could let it go,” says Sal. “For the right number. I had to think about the number.”',
};
/** Sal takes his time. */
export const SAL_PAUSE = '“Well,” says Sal. He looks at the ceiling. He’s thinking. You can hear the ice machine. He’s still thinking.';

/** What the winner says at the drawing. */
export const WINNER_LINES: Record<PatronId, Record<PrizeType, string>> = {
  earl: {
    trinket: 'I never win. What is it? Does it take quarters?',
    snack: 'I’d rather have the money. Anybody got the money?',
    chips: 'Put it all back in the machine. It’s due.',
  },
  barb: {
    trinket: 'Oh, look at it. Where does it go?',
    snack: 'Don’t mind if I do. It’s gone. It was lovely.',
    chips: 'That’s going to the grandkids. The grandkids are slots.',
  },
  vince: {
    trinket: 'Exactly as the spreadsheet predicted.',
    snack: 'I can’t eat this. I’m in ketosis. I’m in debt.',
    chips: 'It’s not a windfall, it’s a correction.',
  },
  sal: {
    trinket: 'Hold on. Let me check my ticket. Hold on. Hold on. It’s me.',
    snack: 'I had the number the whole time. I just wanted to see your face.',
    chips: 'I’ll count it now. Nobody go anywhere.',
  },
};
/** For Barb, who has an opinion on the coat. */
export const RACCOON_LINE = 'Oh, it’s got little hands.';

export const YOU_WIN_LINE = 'The room claps. One person means it.';
export const DECLINED = 'You leave it in the box. The room respects it, and doesn’t understand it.';

export const BLENDER_EMPTY = 'It needs two of a kind. So do you.';
export const BLENDED = 'The Blender screams for a while. Out comes';

export const POCKETS_EMPTY = 'Lint. The good kind.';
export const SOLD = 'The cashier holds it up to the light, and then doesn’t ask.';
export const REMOVED = 'The cashier puts on gloves, takes it off you, and burns the gloves.';

export const ENTER: Partial<Record<PlaceId, string>> = {
  holdem: 'You sit down at Hold’em. The dealer has the eyes of a man with a mortgage.',
  'three-card': 'Three cards. Like poker, but for people with somewhere to be.',
  blackjack: 'You sit down at blackjack. You can count to 21. That’s most of it.',
  slots: 'You approach the slots. Lenny is already looking at you. ( ͡° ͜ʖ ͡°)',
  jacks: 'Jacks or Better. It’s usually not better.',
  deuces: 'Deuces are wild. The rest of the room is medicated.',
  keno: 'You sit down at keno. Average age: yes.',
};

export const DENIED = [
  'You pat your pockets. Lint. The minimum here is %.',
  'The dealer looks at your chips, then at you, then at the exit. The minimum is %.',
];

export const BIG_WIN = [
  'A pit boss writes something down.',
  'Somewhere, an accountant sits up in bed.',
  'You are now a line item.',
];

export const NEW_HOUR = [
  'Concessions restocked. The health inspector did not.',
  'Shift change. The new snacks look exactly as tired as the old crew.',
  'Fresh snacks at concessions. “Fresh” is doing a lot of work there.',
];

export const ON_FIRE = 'You’re on fire. The hot table is wherever you sit. Security has been told to let it happen.';

export const LEGENDARY = 'The lights dim. The ice machine holds its breath. The whole room knows.';
export const TOSSED = 'You toss it. A gull appears indoors, takes it, and leaves.';

export const STAND_GREETINGS = [
  '“Welcome to concessions. We concede nothing.”',
  '“Everything’s fresh. Everything’s relative.”',
  '“Yes, we’re licensed. No, you can’t see it.”',
  '“You’re holding up the line.” There is no line.',
];

// The gift shop

export const SHOP_FIRST_VISIT = 'This was the entrance. You’re almost sure this was the entrance.';

/** What it says on the painted door, by the hour. It's marked down, but it's still paint. */
const PAINTED_PRICES = [40, 40, 30, 30, 20, 10, 5, 1];
export function paintedDoor(hour: number): string {
  const price = PAINTED_PRICES[Math.min(hour, PAINTED_PRICES.length - 1)];
  if (price === PAINTED_PRICES[0]) return `There’s a door painted on the wall. It’s ${price} chips.`;
  const chips = price === 1 ? '1 chip' : `${price} chips`;
  return `The painted door is marked down to ${chips}. It’s still paint. It’s also not for sale.`;
}

/** What Dot has to say, by the hour. It gets a little later in there than it does out here. */
export const DOT_LINES: string[][] = [
  [
    '“Welcome in,” says Dot. “Everything’s a souvenir if you never leave.”',
    '“I’ve been here since before it was a gift shop,” says Dot. You ask what it was. “Before.”',
    '“The shirts run small,” says Dot. “So do the odds.”',
  ],
  [
    '“Looking for the exit?” says Dot. “We had one. It didn’t sell.”',
    '“That one’s popular,” says Dot, about nothing you’re near.',
    '“It used to be something else in here,” says Dot. “We painted.”',
  ],
  [
    '“I can gift wrap it,” says Dot. “I can gift wrap anything. I did the last clerk’s car.”',
    '“You’ve got a face for a mug,” says Dot, and writes that down.',
    '“Don’t lean on the wall,” says Dot. “It leans back.”',
  ],
  [
    '“Were you in here already?” says Dot. “Or is that next?”',
    '“The snow globes are new,” says Dot. There are no snow globes. Something is snowing.',
    '“I hear them restock at night,” says Dot. “It’s only me who works here.”',
  ],
  [
    'Dot is folding the same shirt. It’s a different color every time you look.',
    '“Midnight,” says Dot. “That’s when it used to open. Back when it was the other thing.”',
    '“I don’t go out on the floor,” says Dot. “The floor comes in.”',
  ],
  [
    '“You’ve got your mother’s receipt,” says Dot.',
    'Dot is ringing something up. The register says a name. It isn’t yours, today.',
    '“We don’t have a back room,” says Dot, facing the back room.',
  ],
  [
    '“Can you hear the shirts?” says Dot. “Good. Neither can I.”',
    'Dot is standing where the painted door is. Dot is here, too.',
    '“It’s nearly the hour it was built,” says Dot. “It gets nostalgic.”',
  ],
  [
    '“You’d look good in the display,” says Dot, warmly.',
    'Dot isn’t blinking. You check. You’ve been checking for a while.',
    '“We close when somebody leaves,” says Dot. “So we’ve never closed.”',
  ],
];
export const DOT_ON_REFUNDS = 'You ask about refunds. Dot laughs. Dot is still laughing.';
/** Back on the floor, after that. */
export const DOT_LAUGHING = 'You can still hear Dot laughing in there.';
export const DOT_ON_BATHROOM = '“Bathroom’s for customers only,” says Dot.';
export const DOT_ON_CUSTOMERS = 'You hold up what you bought. “Customers only,” says Dot, looking right at it.';

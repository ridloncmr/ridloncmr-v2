import { PlaceId } from './floor-map';

// Everything anyone says in here

export const ARRIVAL = [
  'You walk in. The carpet is a crime. The witnesses are also carpet.',
  'You walk in. It smells like cigars, and it’s been non-smoking since 2007.',
  'You walk in. There are no clocks. There is one clock. It’s yours now.',
];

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
  glyph: string;
  name: string;
  lines: string[];
}

export const PATRONS: PatronKind[] = [
  {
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
    glyph: 'B',
    name: 'Barb',
    lines: [
      'I play my grandkids’ birthdays. They’re all terrible numbers. Lovely kids.',
      'I came in for the bathroom. That was a Tuesday.',
      'Get the snacks early, hon. They charge more once you start winning.',
      'My husband thinks I’m at church. He’s over there, at the slots.',
      'If something at concessions is glowing, buy it. Don’t ask it questions.',
    ],
  },
  {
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

export const LEGENDARY = 'The lights dim. The ice machine holds its breath. The whole room knows.';
export const TOSSED = 'You toss it. A gull appears indoors, takes it, and leaves.';

export const STAND_GREETINGS = [
  '“Welcome to concessions. We concede nothing.”',
  '“Everything’s fresh. Everything’s relative.”',
  '“Yes, we’re licensed. No, you can’t see it.”',
  '“You’re holding up the line.” There is no line.',
];

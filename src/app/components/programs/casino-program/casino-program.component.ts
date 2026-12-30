import { DecimalPipe, NgComponentOutlet } from '@angular/common';
import { afterRenderEffect, Component, computed, ElementRef, inject, signal, Type, viewChild } from '@angular/core';
import { BaseProgramComponent } from '../base-program.component';
import { BlackjackProgramComponent } from '../blackjack-program/blackjack-program.component';
import { CasinoBustedComponent } from '../casino/casino-busted.component';
import { CasinoStatsComponent } from '../casino/casino-stats.component';
import { CasinoLeaderboardComponent } from '../casino/casino-leaderboard.component';
import { CasinoNewsComponent } from './casino-news.component';
import { CasinoPerksComponent } from '../casino/casino-perks.component';
import { Action, buttonText, STARTING_CHIPS } from '../casino/casino-rules';
import { CasinoSeat } from '../casino/casino-seat';
import { HoldemProgramComponent } from '../holdem-program/holdem-program.component';
import { KenoProgramComponent } from '../keno-program/keno-program.component';
import { SlotsProgramComponent } from '../slots-program/slots-program.component';
import { ThreeCardProgramComponent } from '../three-card-program/three-card-program.component';
import { DeucesProgramComponent } from '../video-poker-program/deuces-program.component';
import { JacksProgramComponent } from '../video-poker-program/jacks-program.component';
import { CasinoDialogsComponent } from './casino-dialogs.component';
import { CasinoFloorComponent } from './casino-floor.component';
import { CasinoSkillsComponent } from './casino-skills.component';
import { CasinoTitlePickerComponent } from './casino-title-picker.component';
import { CasinoTitlesComponent } from './casino-titles.component';
import { clock, isOnFire, LAST_ROUND, nextHotTable, ROUNDS_PER_HOUR, traySize, VAULT } from './casino-run';
import { CasinoRunService, NAME_LENGTH } from './casino-run.service';
import { ConcessionsComponent } from './concessions.component';
import { PlaceId } from './floor-map';
import { GiftShopComponent } from './gift-shop.component';
import { TIERS } from './perks';
import { bigSkill } from './skill-status';
import { MOST_POINTS, skillColor, SKILLS } from './skills';
import { isTable, TableId, tableName } from './tables';
import { isTitle, TitleId, TITLES } from './titles';
import { TRINKET_SLOTS } from './trinkets';

const GAMES: Record<TableId, Type<BaseProgramComponent>> = {
  holdem: HoldemProgramComponent,
  'three-card': ThreeCardProgramComponent,
  blackjack: BlackjackProgramComponent,
  slots: SlotsProgramComponent,
  jacks: JacksProgramComponent,
  deuces: DeucesProgramComponent,
  keno: KenoProgramComponent,
};

const CASINO_ART = `
 ####  ###   #### # #   #  ###
#     #   # #     # ##  # #   #
#     #####  ###  # # # # #   #
#     #   #     # # #  ## #   #
 #### #   # ####  # #   #  ###
`.slice(1, -1);

const VAULT_ART = `
 ___________________
|  _______________  |
| |               | |
| |    I.O.U.     | |
| |        - Mgmt | |
| |_______________| |
|___________________|
`.slice(1, -1);

/** Shows what earning a title looks like. Only in development. */
const TEST_KEY = '`';
/** Holds a drawing. It's the same key, with Shift. */
const DRAWING_KEY = '~';

type Screen = 'title' | 'create' | 'floor' | 'concessions' | 'cashier' | 'shop';

type Panel = 'help' | 'skills' | 'titles' | 'scores';

/** Every casino game under one roof, on one bankroll, for one night. */
@Component({
  selector: 'app-casino-program',
  imports: [
    CasinoBustedComponent,
    CasinoDialogsComponent,
    CasinoFloorComponent,
    CasinoLeaderboardComponent,
    CasinoNewsComponent,
    CasinoPerksComponent,
    CasinoSkillsComponent,
    CasinoStatsComponent,
    CasinoTitlePickerComponent,
    CasinoTitlesComponent,
    ConcessionsComponent,
    DecimalPipe,
    GiftShopComponent,
    NgComponentOutlet,
  ],
  providers: [CasinoRunService, { provide: CasinoSeat, useExisting: CasinoRunService }],
  templateUrl: './casino-program.component.html',
  styleUrl: './casino-program.component.scss',
  host: {
    '[class.roomy]': "view() === 'floor'",
    '[class.wide]': "['create', 'concessions', 'cashier', 'shop'].includes(view())",
    '(document:keydown)': 'handleKey($event)',
  },
})
export class CasinoProgramComponent extends BaseProgramComponent {
  protected readonly casino = inject(CasinoRunService);
  protected readonly run = this.casino.run;

  private readonly screen = signal<Screen>('title');
  protected readonly panel = signal<Panel | undefined>(undefined);
  /** The leaderboard is still doing its thing. */
  private readonly isBoardBusy = signal(false);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  protected readonly view = computed(() => {
    const ending = this.casino.ending();
    if (ending) return ending.type;
    const screen = this.screen();
    if (screen === 'title' || screen === 'create') return screen;
    return this.run()?.at ? 'table' : screen;
  });
  /** In the middle of a night, so there can be dialogs. */
  protected readonly isPlaying = computed(() =>
    ['table', 'floor', 'concessions', 'cashier', 'shop'].includes(this.view()),
  );
  protected readonly game = computed(() => {
    const at = this.run()?.at;
    return at ? GAMES[at] : null;
  });
  protected readonly banked = computed(() => {
    const ending = this.casino.ending();
    return ending && ending.type !== 'busted' ? ending.banked : undefined;
  });
  protected readonly busted = computed(() => {
    const ending = this.casino.ending();
    return ending?.type === 'busted' ? ending.run : undefined;
  });
  protected readonly isEmptied = computed(() => {
    const ending = this.casino.ending();
    return ending?.type === 'vault' && ending.isEmptied;
  });
  protected readonly time = computed(() => clock(this.run()!));
  /** Where the bonus is, and where it's going if you can tell. */
  protected readonly hotTable = computed(() => {
    const run = this.run()!;
    if (isOnFire(run)) return 'you';
    const next = nextHotTable(run);
    return tableName(run.hot) + (next ? `, then ${tableName(next)}` : '');
  });
  /** The skill that everyone can see on you. */
  protected readonly big = computed(() => {
    const id = bigSkill(this.run()!);
    return id && { name: SKILLS[id].name, color: skillColor(id) };
  });
  protected readonly mostPoints = MOST_POINTS;
  protected readonly roleName = computed(() => titleName(this.run()!.role));
  protected readonly art = CASINO_ART;
  protected readonly vaultArt = VAULT_ART;
  protected readonly titleName = titleName;
  protected readonly role = signal<TitleId | undefined>(undefined);
  protected readonly chosen = computed(() => {
    const id = this.role();
    if (!id) return { name: 'Nobody', bio: 'No title. No questions.' };
    return { name: `The ${TITLES[id].name}`, bio: TITLES[id].bio };
  });
  protected readonly tiers = Object.values(TIERS);
  protected readonly nameLength = NAME_LENGTH;
  protected readonly startingChips = STARTING_CHIPS;
  protected readonly lastRound = LAST_ROUND;
  protected readonly vault = VAULT;
  protected readonly trinketSlots = TRINKET_SLOTS;
  protected readonly roundsPerHour = ROUNDS_PER_HOUR;
  protected readonly traySize = computed(() => traySize(this.run() ?? {}));
  protected readonly buttonText = buttonText;

  protected readonly actions = computed((): Action[] => {
    const newGame = { key: 'n', label: 'New night', run: () => this.goTo('create') };
    const toFloor = () => this.goTo('floor');
    switch (this.view()) {
      case 'title':
        return this.run()
          ? [{ key: 'c', label: 'Continue', run: () => this.resume() }, newGame]
          : [newGame];
      case 'concessions':
        return [{ key: 'b', label: 'Back to the floor', run: toFloor }];
      case 'shop':
        return [{ key: 'b', label: 'Back to the floor', run: () => this.leaveShop() }];
      case 'cashier':
        if (!this.run()?.hands) return [{ key: 'b', label: 'Back to the floor', run: toFloor }];
        return [
          { key: 'y', label: 'Yes, cash out', run: () => this.cashOut() },
          { key: 'n', label: 'No, one more', run: toFloor },
        ];
      case 'vault':
        return [{ key: 'c', label: 'Continue', run: () => this.showBoard() }];
      case 'banked':
      case 'busted':
        return this.isBoardBusy() ? [] : [newGame];
      default:
        return [];
    }
  });
  protected readonly menu = computed((): Action[] => [
    { key: 'h', label: 'Help', run: () => this.toggle('help') },
    ...(this.isPlaying() ? [{ key: 'k', label: 'Skills', run: () => this.toggle('skills') }] : []),
    { key: 't', label: 'Titles', run: () => this.toggle('titles') },
    { key: 's', label: 'Scores', run: () => this.toggle('scores') },
    { key: 'q', label: 'Quit', run: () => this.exitProgram() },
    ...(this.casino.isDev
      ? [
          { key: TEST_KEY, label: 'Test', run: () => this.casino.testNews() },
          ...(this.isPlaying()
            ? [{ key: DRAWING_KEY, label: 'Drawing', run: () => this.casino.testDrawing() }]
            : []),
        ]
      : []),
  ]);

  constructor() {
    super();
    afterRenderEffect(() => this.nameInput()?.nativeElement.focus({ preventScroll: true }));
    // Panels open under everything else, which can fill the screen
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterRenderEffect(() => {
      if (this.panel()) element.querySelector('.panel')?.scrollIntoView?.();
    });
  }

  protected start(event: Event, name: string): void {
    event.preventDefault();
    this.casino.start(name, this.role());
    this.goTo('floor');
  }

  protected enter(place: PlaceId | 'shop'): void {
    if (place === 'shop') {
      // Its doorstep is the front door, which is where you are without a last place
      this.casino.lastPlace.set(undefined);
      this.casino.visitShop();
      this.goTo('shop');
      return;
    }
    this.casino.lastPlace.set(place);
    this.panel.set(undefined);
    if (isTable(place)) this.casino.sit(place);
    else this.goTo(place);
  }

  protected leaveShop(): void {
    this.casino.leaveShop();
    this.goTo('floor');
  }

  protected finishBoard(): void {
    this.isBoardBusy.set(false);
  }

  protected handleKey(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement && event.target.type === 'text') return; // typing a name
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (this.view() === 'table') {
      // The game has its own keys
      if (this.casino.isDev && key === TEST_KEY) this.casino.testNews();
      if (this.casino.isDev && key === DRAWING_KEY) this.casino.testDrawing();
      return;
    }
    [...this.actions(), ...this.menu()].find((action) => action.key === key)?.run();
  }

  private resume(): void {
    this.casino.resume();
    this.goTo('floor');
  }

  private cashOut(): void {
    this.isBoardBusy.set(true);
    this.casino.cashOut();
  }

  private showBoard(): void {
    this.isBoardBusy.set(true);
    this.casino.showBoard();
  }

  private goTo(screen: Screen): void {
    this.casino.closeEnding();
    this.panel.set(undefined);
    this.screen.set(screen);
  }

  private toggle(panel: Panel): void {
    this.panel.update((open) => (open === panel ? undefined : panel));
  }
}

/** Such as "the Hustler", or nothing without one. */
function titleName(id?: string): string {
  return isTitle(id) ? `the ${TITLES[id].name}` : '';
}

import { Component, computed, DestroyRef, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { pick, ROUNDS_PER_HOUR } from './casino-run';
import { CasinoRunService } from './casino-run.service';
import { DoorLightComponent } from './door-light.component';
import {
  DOT_LINES,
  DOT_ON_BATHROOM,
  DOT_ON_CUSTOMERS,
  DOT_ON_REFUNDS,
  paintedDoor,
  SHOP_FIRST_VISIT,
} from './flavor';
import { add, center, DISPLAYS, DOT, GIFT_SHOP, isSame, Part, Point, STEPS } from './floor-map';
import { closestTo, pointAt, prefersReducedMotion, RoomWalk } from './room-walk';
import { pointsIn, TreeId, TREES } from './skills';

const SIGN = 'ALL SALES ARE FINAL';
/** How close to Dot a click has to be, in pixels. */
const DOT_REACH = 18;

/**
 * The way out, except it isn't one. Everything in here is a skill for the night, on three displays that you
 * walk up to. The only door leads back to the casino.
 */
@Component({
  selector: 'app-gift-shop',
  imports: [DoorLightComponent],
  template: `
    <div class="frame" [style.--columns]="map.width">
      <div #room class="map" (click)="walkTo($event)">
        <pre aria-hidden="true">{{ map.carpet }}</pre>
        <app-door-light [light]="map.doors[0].light" />
        <span class="sign at" [style.--x]="signAt.x" [style.--y]="signAt.y">{{ sign }}</span>
        <button
          type="button"
          class="wall-door at"
          [class.swings]="swings"
          aria-label="Back to the casino floor"
          [style.--x]="map.doors[0].door.x"
          [style.--y]="map.doors[0].door.y"
          (click)="clickDoor($event)"
        >/</button>
        @for (block of displays(); track block.place.id) {
          <!-- No line breaks in the rows, since they'd show -->
          <button
            type="button"
            class="block at"
            [style.--tree]="block.color"
            [style.--x]="block.x"
            [style.--y]="block.y"
            [attr.aria-label]="block.label"
            (click)="clickDisplay($event, block.place.id)"
          >@for (row of block.rows; track $index) {<span class="row">@for (part of row.parts; track $index) {<span [class]="part.kind">{{ part.text }}</span>}</span>}</button>
        }
        <button
          type="button"
          class="dot at"
          title="Dot"
          aria-label="Talk to Dot"
          [style.--x]="dot.x"
          [style.--y]="dot.y"
          (click)="clickDot($event)"
        >D</button>
        <span class="you at" aria-hidden="true" [style.--x]="position().x" [style.--y]="position().y">@</span>
      </div>
    </div>
    <p role="status">{{ message() }}</p>
  `,
  styleUrl: './gift-shop.component.scss',
  host: { '(document:keydown)': 'handleKey($event)' },
})
export class GiftShopComponent {
  private readonly casino = inject(CasinoRunService);
  readonly left = output<void>();

  protected readonly map = GIFT_SHOP;
  protected readonly dot = DOT;
  protected readonly sign = SIGN;
  protected readonly signAt = { x: (GIFT_SHOP.width - SIGN.length) / 2, y: GIFT_SHOP.height - 2 };
  protected readonly swings = !prefersReducedMotion();
  private readonly room = viewChild.required<ElementRef<HTMLElement>>('room');

  protected readonly position = signal(GIFT_SHOP.entrance);
  private readonly walk = new RoomWalk<TreeId | 'door' | 'dot'>(() => GIFT_SHOP, this.position);
  private readonly hour = computed(() => Math.floor(this.casino.run()!.rounds / ROUNDS_PER_HOUR));
  /** There's no log in here, so this is all you hear. */
  protected readonly message = signal(this.casino.isNewToShop ? SHOP_FIRST_VISIT : this.pickLine());
  private chats = 0;

  protected readonly displays = computed(() => {
    const run = this.casino.run()!;
    return GIFT_SHOP.blocks.map((block) => {
      const { id, name } = block.place;
      const tree = TREES[id];
      const points = pointsIn(run, id);
      const note = tree.name.replace('The ', '') + (points ? ` ${points}` : '');
      const fill = ({ kind, text }: Part) => ({
        kind,
        text:
          kind === 'name' ? center(name.toUpperCase(), text.length) : kind === 'note' ? center(note, text.length) : text,
      });
      return {
        ...block,
        color: tree.color,
        label: `${name}: ${tree.name}, ${points} ${points === 1 ? 'point' : 'points'}`,
        rows: block.rows.map(({ parts }) => ({ parts: parts.map(fill) })),
      };
    });
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.walk.stop());
  }

  protected clickDoor(event: MouseEvent): void {
    event.stopPropagation();
    this.walk.goTo('door', GIFT_SHOP.entrance, () => this.left.emit());
  }

  protected clickDisplay(event: MouseEvent, id: TreeId): void {
    event.stopPropagation();
    this.goToDisplay(id);
  }

  private goToDisplay(id: TreeId): void {
    this.walk.goTo(id, GIFT_SHOP.blockFor(id).outside, () => this.casino.openTree(id));
  }

  protected clickDot(event: MouseEvent): void {
    event.stopPropagation();
    this.goToDot();
  }

  private goToDot(): void {
    this.walk.goTo('dot', { x: DOT.x, y: DOT.y + 1 }, () => this.talk());
  }

  /** Walks to the carpet you clicked, or as close to the wall as it gets. */
  protected walkTo(event: MouseEvent): void {
    this.walk.stop();
    const element = this.room().nativeElement;
    if (closestTo(GIFT_SHOP, element, event, [DOT]).distance <= DOT_REACH) return this.goToDot();
    const { point } = closestTo(GIFT_SHOP, element, event, GIFT_SHOP.openSpots);
    const { x, y } = pointAt(GIFT_SHOP, element, event);
    const isWall = x < 1 || y < 1 || x >= GIFT_SHOP.width - 1 || y >= GIFT_SHOP.height - 1;
    const arrive = () => isWall && this.message.set(paintedDoor(this.hour()));
    const path = GIFT_SHOP.findPath(this.position(), point);
    if (prefersReducedMotion() || !path.length) {
      this.position.set(point);
      arrive();
    } else this.walk.follow(path, (next) => this.position.set(next), arrive);
  }

  protected handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.casino.dialog()) return;
    const step = STEPS[event.key];
    if (step) {
      event.preventDefault(); // or the page scrolls
      this.walk.stop();
      this.step(add(this.position(), step));
    } else if (!event.repeat && /^[1-3]$/.test(event.key)) {
      this.goToDisplay(DISPLAYS[Number(event.key) - 1].id);
    }
  }

  private step(to: Point): void {
    const block = GIFT_SHOP.blockOn(to);
    if (block) this.casino.openTree(block.place.id);
    else if (isSame(to, GIFT_SHOP.doors[0].door)) this.left.emit();
    else if (isSame(to, DOT)) this.talk();
    else if (GIFT_SHOP.isOpen(to)) this.position.set(to);
    else this.message.set(paintedDoor(this.hour()));
  }

  /** Something about the hour, then something you wanted to know. */
  private talk(): void {
    const isCustomer = pointsIn(this.casino.run()!) > 0;
    const isAsking = this.chats % 2 === 1;
    const isAboutRefunds = this.chats % 4 === 1;
    this.chats++;
    if (!isAsking) {
      this.message.set(this.pickLine(this.message()));
    } else if (isAboutRefunds) {
      this.message.set(DOT_ON_REFUNDS);
      this.casino.isDotLaughing = true;
    } else {
      this.message.set(isCustomer ? DOT_ON_CUSTOMERS : DOT_ON_BATHROOM);
    }
  }

  private pickLine(except?: string): string {
    const lines = DOT_LINES[Math.min(this.hour(), DOT_LINES.length - 1)];
    return pick(lines.filter((line) => line !== except));
  }
}

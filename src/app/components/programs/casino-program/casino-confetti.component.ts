import { Component } from '@angular/core';

const GLYPHS = ['*', '+', '$', '#', '\u2660', '\u2665', '\u2666', '\u2663'];
const COLORS = ['uncommon', 'rare', 'epic', 'legendary'].map((tier) => `var(--color-tier-${tier})`);
const PIECES = 90;

/** Goes off once, over everything. */
@Component({
  selector: 'app-casino-confetti',
  template: `
    <div class="confetti" aria-hidden="true">
      @for (piece of pieces; track $index) {
        <span [style]="piece.style">{{ piece.glyph }}</span>
      }
    </div>
  `,
  styles: `
    .confetti {
      position: fixed;
      inset: 0;
      z-index: 5;
      overflow: hidden;
      pointer-events: none;

      @media (prefers-reduced-motion: reduce) {
        display: none;
      }

      span {
        position: absolute;
        top: 4rem;
        left: 50%;
        line-height: 1;
        animation: confetti var(--time) linear both;
      }
    }

    // Bursts out, then falls faster and faster
    @keyframes confetti {
      from { translate: -50% 0; rotate: 0deg; animation-timing-function: cubic-bezier(0, 0.6, 0.4, 1); }
      25% { translate: calc(var(--out) * 0.7) var(--up); animation-timing-function: cubic-bezier(0.5, 0, 0.9, 0.6); }
      80% { opacity: 1; }
      to { translate: var(--out) var(--down); rotate: var(--spin); opacity: 0; }
    }
  `,
})
export class CasinoConfettiComponent {
  protected readonly pieces = Array.from({ length: PIECES }, throwPiece);
}

/** One piece of confetti, on its way up and out from the toast, then down. */
function throwPiece() {
  const between = (low: number, high: number) => low + Math.random() * (high - low);
  const pick = (items: string[]) => items[Math.floor(Math.random() * items.length)];
  return {
    glyph: pick(GLYPHS),
    style: {
      color: pick(COLORS),
      'font-size': `${between(0.8, 1.8)}rem`,
      '--out': `${between(-48, 48)}vw`,
      '--up': `${between(-6, 6)}rem`,
      '--down': `${between(35, 90)}vh`,
      '--spin': `${between(-720, 720)}deg`,
      '--time': `${between(1.2, 2)}s`,
    },
  };
}

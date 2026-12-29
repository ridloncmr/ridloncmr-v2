import { Component } from '@angular/core';
import { CasinoHandComponent } from '../casino/casino-hand.component';
import { CasinoPayoutComponent } from '../casino/casino-payout.component';
import { CasinoShellComponent } from '../casino/casino-shell.component';
import { CasinoSpotComponent } from '../casino/casino-spot.component';
import { DEUCES_WILD } from './deuces-wild';
import { VideoPokerComponent } from './video-poker.component';

@Component({
  selector: 'app-deuces-program',
  imports: [
    CasinoHandComponent,
    CasinoPayoutComponent,
    CasinoShellComponent,
    CasinoSpotComponent,
  ],
  templateUrl: './video-poker.component.html',
  styleUrl: './video-poker.component.scss',
})
export class DeucesProgramComponent extends VideoPokerComponent {
  constructor() {
    super(DEUCES_WILD);
  }
}

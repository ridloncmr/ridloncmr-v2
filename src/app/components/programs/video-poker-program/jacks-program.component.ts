import { Component } from '@angular/core';
import { CasinoHandComponent } from '../casino/casino-hand.component';
import { CasinoPayoutComponent } from '../casino/casino-payout.component';
import { CasinoShellComponent } from '../casino/casino-shell.component';
import { CasinoSpotComponent } from '../casino/casino-spot.component';
import { JACKS_OR_BETTER } from './jacks-or-better';
import { VideoPokerComponent } from './video-poker.component';

@Component({
  selector: 'app-jacks-program',
  imports: [
    CasinoHandComponent,
    CasinoPayoutComponent,
    CasinoShellComponent,
    CasinoSpotComponent,
  ],
  templateUrl: './video-poker.component.html',
  styleUrl: './video-poker.component.scss',
})
export class JacksProgramComponent extends VideoPokerComponent {
  constructor() {
    super(JACKS_OR_BETTER);
  }
}

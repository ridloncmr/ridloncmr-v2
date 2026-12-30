import { Component, inject } from '@angular/core';
import { Action } from '../casino/casino-rules';
import { BlenderDialogComponent } from './blender-dialog.component';
import { CasinoDialogComponent } from './casino-dialog.component';
import { CasinoRunService } from './casino-run.service';
import { DrawingDialogComponent } from './drawing-dialog.component';
import { OfferDialogComponent } from './offer-dialog.component';
import { trinketChoice } from './item-choices';
import { SkillTreeDialogComponent } from './skill-tree-dialog.component';

/** Whichever dialog is open, if there is one. */
@Component({
  selector: 'app-casino-dialogs',
  imports: [
    BlenderDialogComponent,
    CasinoDialogComponent,
    DrawingDialogComponent,
    OfferDialogComponent,
    SkillTreeDialogComponent,
  ],
  template: `
    @if (casino.dialog(); as dialog) {
      @switch (dialog.type) {
        @case ('drawing') {
          <app-drawing-dialog />
        }
        @case ('blender') {
          <app-blender-dialog />
        }
        @case ('skills') {
          <app-skill-tree-dialog [opened]="dialog.tree" />
        }
        @case ('offer') {
          <app-offer-dialog [host]="dialog.host" />
        }
        @case ('notice') {
          <app-casino-dialog [heading]="dialog.heading" [actions]="ok">
            @for (line of dialog.lines; track $index) {
              <p>{{ line }}</p>
            }
            @for (id of dialog.items; track id) {
              @let item = describe(id);
              <p><b [style.color]="item.color">{{ item.label }}.</b> {{ item.detail }}</p>
            }
          </app-casino-dialog>
        }
      }
    }
  `,
  styleUrl: './dialog-body.scss',
})
export class CasinoDialogsComponent {
  protected readonly casino = inject(CasinoRunService);
  protected readonly describe = trinketChoice;
  protected readonly ok: Action[] = [
    { key: 'enter', label: 'OK', run: () => this.casino.closeDialog() },
  ];
}

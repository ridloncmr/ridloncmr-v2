import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { FooterComponent } from './layout/footer/footer.component';
import { HeaderComponent } from './layout/header/header.component';

@Component({
  selector: 'app-gui',
  imports: [RouterOutlet, HeaderComponent, FooterComponent],
  templateUrl: './gui.component.html',
  styleUrl: './gui.component.scss',
})
export class GuiComponent {}

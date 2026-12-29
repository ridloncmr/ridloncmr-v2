import { Location, NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, interval, Subscription, take, timer } from 'rxjs';
import { CommandService } from '../../../core/services/command.service';
import { SudoService } from '../../../core/services/sudo.service';
import { readFlag, saveFlag } from '../../../core/stored-flag';

// Each delay counts from the line before it
const BOOT_LINES = [
  { text: 'Initializing system...', delay: 500 },
  { text: 'Checking integrity...', delay: 1000 },
  { text: 'Loading kernel modules...', delay: 1500 },
  { text: 'Decrypting connection...', delay: 2000 },
  { text: 'Verifying anomaly data...', delay: 2500 },
  { text: 'System Ready.', delay: 3000 },
];
const BOOT_CLEAR_DELAY_MS = 2000;
const TYPING_SPEED_MS = 50;
const COPIED_MS = 1500;
const STORAGE_KEY = 'system-info-collapsed';

interface InfoLine {
  label: string;
  value: string;
  delay: number;
  typedLength: number;
  isTyping: boolean;
}

@Component({
  selector: 'app-terminal-info',
  imports: [NgTemplateOutlet],
  templateUrl: './terminal-info.component.html',
  styleUrl: './terminal-info.component.scss',
  host: { '[hidden]': 'isProgramOpen()' },
})
export class TerminalInfoComponent {
  private readonly commandService = inject(CommandService);

  protected readonly osName = 'Glitched Out OS v1.6';
  protected readonly sessionId = inject(SudoService).sessionId;

  private readonly visibleBootLines = signal(0);
  protected readonly bootLines = computed(() =>
    BOOT_LINES.map(({ text }, index) => ({ text, isVisible: index < this.visibleBootLines() })),
  );

  private readonly infoLines = signal<readonly InfoLine[]>([
    createInfoLine('System:', this.osName, 3500),
    createInfoLine('Status:', '[ERROR] Unstable Environment', 3800),
    createInfoLine('Connection:', 'Encrypted', 4100),
    createInfoLine('Session ID:', this.sessionId, 4400),
  ]);
  protected readonly systemInfo = computed(() =>
    this.infoLines().map(({ label, value, typedLength, isTyping }) => ({
      label,
      displayedValue: value.slice(0, typedLength),
      isTyping,
      isSessionId: value === this.sessionId,
    })),
  );

  protected readonly isGlitching = signal(false);
  protected readonly isBootComplete = signal(false);
  /** Programs get the whole terminal. The panel comes back as it was when they quit. */
  protected readonly isProgramOpen = signal(isProgram(inject(Location).path()));
  /** Remembered between visits. */
  protected readonly isCollapsed = signal(readFlag(STORAGE_KEY));
  /** Off until it's toggled, so a page load doesn't replay the collapse. */
  protected readonly isAnimated = signal(false);
  /** Says so in place of the session ID for a moment. */
  protected readonly isCopied = signal(false);
  private copiedTimer?: ReturnType<typeof setTimeout>;

  // Every boot and typing timer, so collapsing the panel can skip the intro
  private readonly intro = new Subscription();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.intro.unsubscribe());
    if (this.isCollapsed()) this.skipIntro();
    else this.simulateBoot();

    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(({ urlAfterRedirects }) => this.isProgramOpen.set(isProgram(urlAfterRedirects)));

    // Glitch every 3-10 seconds
    interval(Math.random() * 7000 + 3000)
      .pipe(
        filter(() => this.commandService.isGlitching()),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.isGlitching.set(true);
        setTimeout(() => this.isGlitching.set(false), 250);
      });
  }

  protected async copySessionId(event: Event): Promise<void> {
    event.stopPropagation(); // the panel would collapse
    try {
      await navigator.clipboard.writeText(this.sessionId);
    } catch {
      return; // Browsers can refuse, and the ID is still there to type
    }
    this.isCopied.set(true);
    clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => this.isCopied.set(false), COPIED_MS);
  }

  protected toggleCollapse(): void {
    this.isAnimated.set(true);
    this.isCollapsed.update((collapsed) => !collapsed);
    if (this.isCollapsed()) this.skipIntro();
    saveFlag(STORAGE_KEY, this.isCollapsed());
  }

  private skipIntro(): void {
    this.intro.unsubscribe();
    this.isBootComplete.set(true);
    this.infoLines.update((lines) =>
      lines.map((line) => ({ ...line, typedLength: line.value.length, isTyping: false })),
    );
  }

  private simulateBoot(): void {
    let totalDelay = 0;
    BOOT_LINES.forEach(({ delay }, index) => {
      totalDelay += delay;
      this.schedule(totalDelay, () => this.visibleBootLines.set(index + 1));
    });
    this.schedule(totalDelay + BOOT_CLEAR_DELAY_MS, () => this.showSystemInfo());
  }

  private showSystemInfo(): void {
    this.isBootComplete.set(true);

    let totalDelay = 0;
    this.infoLines().forEach(({ delay }, index) => {
      totalDelay += delay;
      this.schedule(totalDelay, () => this.typeLine(index));
    });
  }

  private typeLine(index: number): void {
    const { length } = this.infoLines()[index].value;
    this.updateLine(index, { isTyping: true });

    this.intro.add(
      interval(TYPING_SPEED_MS)
        .pipe(take(length + 1))
        .subscribe((tick) =>
          this.updateLine(index, tick < length ? { typedLength: tick + 1 } : { isTyping: false }),
        ),
    );
  }

  private updateLine(index: number, changes: Partial<InfoLine>): void {
    this.infoLines.update((lines) =>
      lines.map((line, i) => (i === index ? { ...line, ...changes } : line)),
    );
  }

  private schedule(delay: number, callback: () => void): void {
    this.intro.add(timer(delay).subscribe(callback));
  }
}

function createInfoLine(label: string, value: string, delay: number): InfoLine {
  return { label, value, delay, typedLength: 0, isTyping: false };
}

function isProgram(url: string): boolean {
  return url.startsWith('/program');
}

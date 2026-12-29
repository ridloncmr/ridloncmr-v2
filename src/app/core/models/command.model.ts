import type { CommandService } from '../services/command.service';

export interface Command {
  name: string;
  /** What other shells call it. */
  aliases?: string[];
  description: string;
  usage: string;
  /** Works, but nothing lists or suggests it. */
  isHidden?: boolean;
  execute: (args: string[], service: CommandService) => void;
  /** Every way to finish what's typed after the command. */
  autoComplete?: (typed: string, service: CommandService) => string[];
}

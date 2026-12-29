import type { CommandService } from '../services/command.service';
import type { FileNode } from './file-node.model';

export interface Command {
  name: string;
  /** What other shells call it. */
  aliases?: string[];
  description: string;
  usage: string;
  execute: (args: string[], service: CommandService) => void;
  autoComplete?: (args: string[], location: FileNode[]) => string[];
}

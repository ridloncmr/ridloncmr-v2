import type { CommandService } from '../services/command.service';
import type { FileNode } from './file-node.model';

export interface Command {
  name: string;
  description: string;
  usage: string;
  execute: (args: string[], service: CommandService) => void;
  autoComplete?: (args: string[], location: FileNode[]) => string[];
}

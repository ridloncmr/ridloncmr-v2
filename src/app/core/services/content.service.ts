import { computed, effect, Service } from '@angular/core';
import { httpResource } from '@angular/common/http';
import { FileNode, IFileNode } from '../models/file-node.model';
import * as ContentText from '../../data/content-index';

const CONTENT_URL = 'assets/data/content-data.json';
const contentText: Record<string, string> = ContentText;

@Service()
export class ContentService {
  // Fetched once and shared by the terminal and the GUI
  private readonly content = httpResource(() => CONTENT_URL, {
    parse: (json) => (json as IFileNode[]).map((node) => this.resolveContent(node)),
  });

  /** The whole content tree. Empty until it has loaded. */
  readonly fileSystem = computed<FileNode[]>(() =>
    this.content.hasValue() ? this.content.value() : [],
  );

  constructor() {
    effect(() => {
      const error = this.content.error();
      if (error) console.error(`Could not load ${CONTENT_URL}`, error);
    });
  }

  /** Reads `fileSystem`, so calling this inside a `computed` keeps the result up to date. */
  getFileNodeById(id: string): FileNode | undefined {
    return this.findNode(this.fileSystem(), id);
  }

  getAllDirectoryNodes(nodes: FileNode[], allNodes = false): FileNode[] {
    return this.collectNodes(nodes, 'directory', allNodes);
  }

  getAllFileNodes(nodes: FileNode[], allNodes = false): FileNode[] {
    return this.collectNodes(nodes, 'file', allNodes);
  }

  // allNodes also grabs matches nested at any depth
  private collectNodes(nodes: FileNode[], type: FileNode['type'], allNodes: boolean): FileNode[] {
    return nodes.flatMap((node) => [
      ...(node.type === type ? [node] : []),
      ...(allNodes ? this.collectNodes(node.children ?? [], type, true) : []),
    ]);
  }

  private findNode(nodes: FileNode[], id: string): FileNode | undefined {
    for (const node of nodes) {
      if (node.id === id) return node;
      const foundInChildren = this.findNode(node.children ?? [], id);
      if (foundInChildren) return foundInChildren;
    }
    return undefined;
  }

  private resolveContent(node: IFileNode): FileNode {
    return new FileNode({
      ...node,
      content: node.contentKey ? contentText[node.contentKey] : node.content,
      children: node.children?.map((child) => this.resolveContent(child)),
    });
  }
}

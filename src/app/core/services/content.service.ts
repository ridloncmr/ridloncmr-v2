import { httpResource } from '@angular/common/http';
import { computed, effect, Service } from '@angular/core';
import { buildFileSystem } from '../file-system';
import { Content } from '../models/content.model';
import { FileNode } from '../models/file-node.model';

const CONTENT_URL = 'assets/data/content.json';

@Service()
export class ContentService {
  // Fetched once and shared by the terminal and the GUI
  private readonly resource = httpResource<Content>(() => CONTENT_URL);

  /** Undefined until it has loaded. */
  readonly content = computed(() =>
    this.resource.hasValue() ? this.resource.value() : undefined,
  );

  /** The same content as terminal folders and files. */
  readonly fileSystem = computed<FileNode[]>(() => {
    const content = this.content();
    return content ? buildFileSystem(content) : [];
  });

  constructor() {
    effect(() => {
      const error = this.resource.error();
      if (error) console.error(`Could not load ${CONTENT_URL}`, error);
    });
  }
}

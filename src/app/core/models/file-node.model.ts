/** A file or folder in the terminal. */
export interface FileNode {
  id: string;
  fileName: string;
  type: 'directory' | 'file' | 'executable' | 'image';
  children?: FileNode[];
  content?: string;
  isUrl?: boolean;
}

import { Capacitor, registerPlugin } from '@capacitor/core';

export interface SaveFileOptions {
  filename: string;
  mimeType?: string;
  content: string;
}

export interface SaveFileResult {
  saved: boolean;
  cancelled?: boolean;
  uri?: string;
  displayName?: string;
}

export interface SaveMultipleFilesOptions {
  files: SaveFileOptions[];
}

export interface SaveMultipleFilesResult {
  saved: boolean;
  cancelled?: boolean;
  count: number;
  folderUri?: string;
  files?: Array<{ filename: string; uri: string }>;
}

interface SafFileSaverPlugin {
  saveFile(options: SaveFileOptions): Promise<SaveFileResult>;
  saveMultipleFiles(options: SaveMultipleFilesOptions): Promise<SaveMultipleFilesResult>;
}

const SafFileSaver = registerPlugin<SafFileSaverPlugin>('SafFileSaver');

export function isAndroidNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function saveFileWithAndroidPicker(options: SaveFileOptions): Promise<SaveFileResult> {
  return SafFileSaver.saveFile({
    mimeType: 'text/csv',
    ...options
  });
}

export async function saveMultipleFilesWithAndroidPicker(
  files: SaveFileOptions[]
): Promise<SaveMultipleFilesResult> {
  return SafFileSaver.saveMultipleFiles({
    files: files.map((file) => ({
      mimeType: 'text/csv',
      ...file
    }))
  });
}

import { basename, documentDir, join } from '@tauri-apps/api/path';
import { open, save } from '@tauri-apps/plugin-dialog';
import {
  copyFile,
  exists,
  mkdir,
  readDir,
  readFile,
  readTextFile,
  remove,
  stat,
  writeFile,
  writeTextFile,
  type DirEntry,
} from '@tauri-apps/plugin-fs';
import type { Subject } from '../types';

export const UNIDESK_ROOT_FOLDER = 'UniDesk_Archivos';

export interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  isFile: boolean;
}

export interface TreeNode {
  name: string;
  path: string;
  children: TreeNode[];
  subject?: Subject;
}

const INVALID_PATH_CHARS = /[<>:"/\\|?*\x00-\x1f]/g;

export function sanitizeFolderName(name: string): string {
  const cleaned = name.replace(INVALID_PATH_CHARS, '_').trim();
  return cleaned.length > 0 ? cleaned : 'Sin_nombre';
}

/**
 * Resolves `<Documents>/UniDesk_Archivos`.
 */
export async function getUniDeskRootPath(): Promise<string> {
  const docsPath = await documentDir();
  return join(docsPath, UNIDESK_ROOT_FOLDER);
}

/**
 * Ensures `<Documents>/UniDesk_Archivos` exists on app startup and returns its path.
 */
export async function ensureUniDeskRoot(): Promise<string> {
  const rootPath = await getUniDeskRootPath();
  await ensureDirectory(rootPath);
  return rootPath;
}

/**
 * Ensures `<root>/<semester>/<subject>` directories exist for all registered subjects.
 */
export async function ensureSubjectDirectories(
  rootPath: string,
  subjects: Subject[],
): Promise<void> {
  for (const subject of subjects) {
    const semesterName = sanitizeFolderName(subject.semester || 'General');
    const subjectFolder = sanitizeFolderName(
      subject.code ? `${subject.code} - ${subject.name}` : subject.name,
    );
    const fullPath = await join(rootPath, semesterName, subjectFolder);
    await ensureDirectory(fullPath);
  }
}

/**
 * Returns the expected path for a subject inside `UniDesk_Archivos`.
 */
export async function getSubjectDirectoryPath(
  rootPath: string,
  subject: Subject,
): Promise<string> {
  const semesterName = sanitizeFolderName(subject.semester || 'General');
  const subjectFolder = sanitizeFolderName(
    subject.code ? `${subject.code} - ${subject.name}` : subject.name,
  );
  return join(rootPath, semesterName, subjectFolder);
}

/**
 * Recursively builds a directory tree starting at `rootPath` (directories only).
 */
export async function buildDirectoryTree(
  dirPath: string,
  name: string,
  subjectsByPath?: Map<string, Subject>,
): Promise<TreeNode> {
  const entries = await listFolder(dirPath);
  const folders = entries.filter((e) => e.isDirectory);

  const children: TreeNode[] = await Promise.all(
    folders.map((folder) =>
      buildDirectoryTree(folder.path, folder.name, subjectsByPath),
    ),
  );

  return {
    name,
    path: dirPath,
    children,
    subject: subjectsByPath?.get(dirPath.toLowerCase()),
  };
}

/**
 * Opens a native folder picker dialog for selecting a study workspace directory.
 */
export async function pickWorkspaceFolder(): Promise<string | null> {
  const selected = await open({
    directory: true,
    multiple: false,
    title: 'Seleccionar carpeta de estudio',
  });
  return typeof selected === 'string' ? selected : null;
}

/**
 * Opens a native multi-file picker for PDF, JPG, and PNG files.
 */
export async function pickImportFiles(): Promise<string[]> {
  const selected = await open({
    directory: false,
    multiple: true,
    title: 'Importar archivos (PDF, JPG, PNG)',
    filters: [
      {
        name: 'Guías e Imágenes',
        extensions: ['pdf', 'jpg', 'jpeg', 'png'],
      },
    ],
  });

  if (!selected) return [];
  return Array.isArray(selected) ? selected : [selected];
}

/**
 * Copies external files into the destination folder inside UniDesk_Archivos.
 */
export async function importFilesToDirectory(
  sourcePaths: string[],
  destinationDir: string,
): Promise<string[]> {
  await ensureDirectory(destinationDir);
  const copiedPaths: string[] = [];

  for (const source of sourcePaths) {
    const fileName = await basename(source);
    let targetPath = await join(destinationDir, fileName);

    // Avoid overwriting silently if a file with the same name already exists
    if (await exists(targetPath)) {
      const dotIndex = fileName.lastIndexOf('.');
      const stem = dotIndex > 0 ? fileName.slice(0, dotIndex) : fileName;
      const ext = dotIndex > 0 ? fileName.slice(dotIndex) : '';
      targetPath = await join(destinationDir, `${stem}_${Date.now()}${ext}`);
    }

    await copyFile(source, targetPath);
    copiedPaths.push(targetPath);
  }

  return copiedPaths;
}

/**
 * Opens a native file save dialog for exporting a note or study document.
 */
export async function pickSaveFilePath(defaultName: string): Promise<string | null> {
  return save({
    defaultPath: defaultName,
    filters: [{ name: 'Markdown', extensions: ['md', 'txt'] }],
  });
}

/**
 * Lists files and folders inside a given directory path.
 */
export async function listFolder(path: string): Promise<FileEntry[]> {
  const entries: DirEntry[] = await readDir(path);
  const mapped = await Promise.all(
    entries.map(async (entry) => ({
      name: entry.name,
      path: await join(path, entry.name),
      isDirectory: entry.isDirectory,
      isFile: entry.isFile,
    })),
  );

  return mapped.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export async function ensureDirectory(path: string): Promise<void> {
  if (!(await exists(path))) {
    await mkdir(path, { recursive: true });
  }
}

export async function createSubfolder(
  parentPath: string,
  folderName: string,
): Promise<string> {
  const target = await join(parentPath, sanitizeFolderName(folderName));
  await ensureDirectory(target);
  return target;
}

export async function deleteFsEntry(
  targetPath: string,
  isDirectory: boolean,
): Promise<void> {
  await remove(targetPath, { recursive: isDirectory });
}

export async function getFileSizeBytes(filePath: string): Promise<number> {
  const info = await stat(filePath);
  return info.size;
}

export function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx + 1).toLowerCase() : '';
}

export function getMimeTypeFromExtension(ext: string): string {
  switch (ext) {
    case 'pdf':
      return 'application/pdf';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'md':
    case 'txt':
      return 'text/plain;charset=utf-8';
    default:
      return 'application/octet-stream';
  }
}

/**
 * Reads a local binary file via tauri-plugin-fs and creates an Object URL for in-app preview.
 */
export async function readFileAsObjectUrl(
  filePath: string,
): Promise<{ url: string; mimeType: string }> {
  const bytes = await readFile(filePath);
  const mimeType = getMimeTypeFromExtension(getExtension(filePath));
  const blob = new Blob([bytes], { type: mimeType });
  return {
    url: URL.createObjectURL(blob),
    mimeType,
  };
}

export async function readNoteFile(path: string): Promise<string> {
  return readTextFile(path);
}

export async function writeNoteFile(path: string, content: string): Promise<void> {
  await writeTextFile(path, content);
}

export async function writeBinaryFile(path: string, data: Uint8Array): Promise<void> {
  await writeFile(path, data);
}

/**
 * Resolves and ensures `<UniDesk_Archivos>/<Semester>/<Subject>/Apuntes`
 * or `<UniDesk_Archivos>/Apuntes_Generales` when no subject is selected.
 */
export async function getSubjectNotesDirectory(
  rootPath: string,
  subject: Subject | null,
): Promise<string> {
  const baseDir = subject
    ? await getSubjectDirectoryPath(rootPath, subject)
    : rootPath;
  const notesDir = await join(baseDir, 'Apuntes');
  await ensureDirectory(notesDir);
  return notesDir;
}

/**
 * Lists saved `.unidesk.json` notebook files inside a subject's notes folder.
 */
export async function listNotebooksInFolder(notesDir: string): Promise<FileEntry[]> {
  if (!(await exists(notesDir))) return [];
  const entries = await listFolder(notesDir);
  return entries.filter(
    (entry) => entry.isFile && entry.name.toLowerCase().endsWith('.unidesk.json'),
  );
}

/**
 * Picks a single `.jpg` or `.png` image file from the user's PC.
 */
export async function pickImageForNote(): Promise<string | null> {
  const selected = await open({
    directory: false,
    multiple: false,
    title: 'Insertar imagen en el apunte',
    filters: [{ name: 'Imágenes', extensions: ['jpg', 'jpeg', 'png'] }],
  });
  return typeof selected === 'string' ? selected : null;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/**
 * Reads an external JPG/PNG file and encodes it as a Data URL for portable notebook storage and PDF export.
 */
export async function readImageAsDataUrl(
  filePath: string,
): Promise<{ dataUrl: string; name: string }> {
  const bytes = await readFile(filePath);
  const name = await basename(filePath);
  const mime = getMimeTypeFromExtension(getExtension(name));
  const base64 = uint8ToBase64(bytes);
  return {
    dataUrl: `data:${mime};base64,${base64}`,
    name,
  };
}

/**
 * Opens a native Save dialog for PDF export inside the suggested default path.
 */
export async function pickSavePdfPath(defaultPath: string): Promise<string | null> {
  return save({
    defaultPath,
    filters: [{ name: 'Documento PDF', extensions: ['pdf'] }],
  });
}

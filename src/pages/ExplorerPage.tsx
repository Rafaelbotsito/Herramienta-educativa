import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Eye,
  File as FileIcon,
  FileImage,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PageHeader } from '../components';
import {
  buildDirectoryTree,
  createSubfolder,
  deleteFsEntry,
  ensureSubjectDirectories,
  getExtension,
  getFileSizeBytes,
  getSubjectDirectoryPath,
  importFilesToDirectory,
  listFolder,
  pickImportFiles,
  readFileAsObjectUrl,
  readNoteFile,
  UNIDESK_ROOT_FOLDER,
  type FileEntry,
  type TreeNode,
} from '../services';
import type { Subject } from '../types';

interface ExplorerPageProps {
  subjects: Subject[];
  rootPath: string | null;
  workspaceError: string | null;
  onRefreshSubjects: () => Promise<void>;
  onSyncWorkspace: () => Promise<void>;
}

interface PreviewState {
  name: string;
  path: string;
  kind: 'pdf' | 'image' | 'text' | 'unsupported';
  objectUrl?: string;
  textContent?: string;
  sizeBytes?: number;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isPreviewableExt(ext: string): boolean {
  return ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'md', 'txt'].includes(ext);
}

// ─── Recursive Folder Tree Node ──────────────────────────────────────────────

interface FolderTreeItemProps {
  node: TreeNode;
  depth: number;
  selectedPath: string | null;
  expandedPaths: Set<string>;
  onToggleExpand: (path: string) => void;
  onSelect: (path: string) => void;
}

function FolderTreeItem({
  node,
  depth,
  selectedPath,
  expandedPaths,
  onToggleExpand,
  onSelect,
}: FolderTreeItemProps) {
  const isExpanded = expandedPaths.has(node.path);
  const isSelected = selectedPath === node.path;
  const hasChildren = node.children.length > 0;

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          onSelect(node.path);
          if (hasChildren && !isExpanded) {
            onToggleExpand(node.path);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') onSelect(node.path);
        }}
        className={`flex cursor-pointer items-center gap-1.5 rounded-md py-1.5 pr-2 text-xs transition-colors ${
          isSelected
            ? 'bg-zinc-900/[0.06] font-medium text-zinc-950 dark:bg-white/[0.08] dark:text-white'
            : 'text-zinc-600 hover:bg-zinc-900/[0.03] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.04] dark:hover:text-zinc-200'
        }`}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleExpand(node.path);
          }}
          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded transition-colors hover:bg-zinc-200/70 dark:hover:bg-zinc-800 ${
            hasChildren ? 'visible' : 'invisible'
          }`}
        >
          {isExpanded ? (
            <ChevronDown className="h-3 w-3 text-zinc-400" />
          ) : (
            <ChevronRight className="h-3 w-3 text-zinc-400" />
          )}
        </button>

        {node.subject ? (
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: node.subject.color }}
          />
        ) : isSelected || isExpanded ? (
          <FolderOpen className="h-3.5 w-3.5 shrink-0 text-zinc-700 dark:text-zinc-300" />
        ) : (
          <Folder className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
        )}

        <span className="truncate">{node.name}</span>
      </div>

      {hasChildren && isExpanded && (
        <div
          className="mt-0.5 space-y-0.5 border-l border-zinc-200/80 dark:border-zinc-800"
          style={{ marginLeft: `${depth * 12 + 15}px` }}
        >
          {node.children.map((child) => (
            <FolderTreeItem
              key={child.path}
              node={child}
              depth={0}
              selectedPath={selectedPath}
              expandedPaths={expandedPaths}
              onToggleExpand={onToggleExpand}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export function ExplorerPage({
  subjects,
  rootPath,
  workspaceError,
  onRefreshSubjects,
  onSyncWorkspace,
}: ExplorerPageProps) {
  const [tree, setTree] = useState<TreeNode | null>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set());
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [fsError, setFsError] = useState<string | null>(null);
  const [loadingTree, setLoadingTree] = useState(false);

  const [creatingSubfolder, setCreatingSubfolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  useEffect(() => {
    return () => {
      if (preview?.objectUrl) {
        URL.revokeObjectURL(preview.objectUrl);
      }
    };
  }, [preview]);

  const buildSubjectsPathMap = useCallback(
    async (root: string) => {
      const map = new Map<string, Subject>();
      for (const subject of subjects) {
        const p = await getSubjectDirectoryPath(root, subject);
        map.set(p.toLowerCase(), subject);
      }
      return map;
    },
    [subjects],
  );

  const refreshTreeAndEntries = useCallback(
    async (targetPath?: string | null) => {
      if (!rootPath) return;
      setLoadingTree(true);
      setFsError(null);
      try {
        await ensureSubjectDirectories(rootPath, subjects);
        const subjectsMap = await buildSubjectsPathMap(rootPath);
        const builtTree = await buildDirectoryTree(
          rootPath,
          UNIDESK_ROOT_FOLDER,
          subjectsMap,
        );
        setTree(builtTree);

        setExpandedPaths((prev) => {
          const next = new Set(prev);
          next.add(rootPath);
          builtTree.children.forEach((sem) => next.add(sem.path));
          return next;
        });

        const active = targetPath ?? selectedPath ?? rootPath;
        setSelectedPath(active);
        const folderEntries = await listFolder(active);
        setEntries(folderEntries);
      } catch (err: unknown) {
        setFsError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoadingTree(false);
      }
    },
    [rootPath, subjects, selectedPath, buildSubjectsPathMap],
  );

  useEffect(() => {
    if (rootPath) {
      void refreshTreeAndEntries(selectedPath ?? rootPath);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rootPath, subjects]);

  const handleSelectDirectory = async (path: string) => {
    setSelectedPath(path);
    setFsError(null);
    try {
      const folderEntries = await listFolder(path);
      setEntries(folderEntries);
    } catch (err: unknown) {
      setFsError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleToggleExpand = (path: string) => {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const handleCreateSubfolder = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPath || !newFolderName.trim()) return;
    setFsError(null);
    try {
      const created = await createSubfolder(selectedPath, newFolderName.trim());
      setNewFolderName('');
      setCreatingSubfolder(false);
      setExpandedPaths((prev) => new Set(prev).add(selectedPath));
      await refreshTreeAndEntries(created);
    } catch (err: unknown) {
      setFsError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleImportFiles = async () => {
    if (!selectedPath) return;
    setFsError(null);
    try {
      const files = await pickImportFiles();
      if (files.length === 0) return;
      await importFilesToDirectory(files, selectedPath);
      await handleSelectDirectory(selectedPath);
    } catch (err: unknown) {
      setFsError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteEntry = async (entry: FileEntry) => {
    setFsError(null);
    try {
      await deleteFsEntry(entry.path, entry.isDirectory);
      if (preview?.path === entry.path) {
        setPreview(null);
      }
      await refreshTreeAndEntries(selectedPath);
    } catch (err: unknown) {
      setFsError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleOpenPreview = async (entry: FileEntry) => {
    if (entry.isDirectory) {
      setExpandedPaths((prev) => new Set(prev).add(entry.path));
      await handleSelectDirectory(entry.path);
      return;
    }

    const ext = getExtension(entry.name);
    setLoadingPreview(true);
    setFsError(null);

    try {
      const sizeBytes = await getFileSizeBytes(entry.path).catch(() => undefined);

      if (ext === 'pdf') {
        const { url } = await readFileAsObjectUrl(entry.path);
        setPreview({
          name: entry.name,
          path: entry.path,
          kind: 'pdf',
          objectUrl: url,
          sizeBytes,
        });
      } else if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
        const { url } = await readFileAsObjectUrl(entry.path);
        setPreview({
          name: entry.name,
          path: entry.path,
          kind: 'image',
          objectUrl: url,
          sizeBytes,
        });
      } else if (['md', 'txt'].includes(ext)) {
        const textContent = await readNoteFile(entry.path);
        setPreview({
          name: entry.name,
          path: entry.path,
          kind: 'text',
          textContent,
          sizeBytes,
        });
      } else {
        setPreview({
          name: entry.name,
          path: entry.path,
          kind: 'unsupported',
          sizeBytes,
        });
      }
    } catch (err: unknown) {
      setFsError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingPreview(false);
    }
  };

  const relativePathLabel = useMemo(() => {
    if (!rootPath || !selectedPath) return UNIDESK_ROOT_FOLDER;
    if (selectedPath === rootPath) return UNIDESK_ROOT_FOLDER;
    const idx = selectedPath.indexOf(UNIDESK_ROOT_FOLDER);
    return idx >= 0 ? selectedPath.slice(idx) : selectedPath;
  }, [rootPath, selectedPath]);

  const renderEntryIcon = (entry: FileEntry) => {
    if (entry.isDirectory) {
      return <Folder className="h-4 w-4 shrink-0 text-amber-500" />;
    }
    const ext = getExtension(entry.name);
    if (ext === 'pdf') {
      return <FileText className="h-4 w-4 shrink-0 text-rose-500" />;
    }
    if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
      return <FileImage className="h-4 w-4 shrink-0 text-sky-500" />;
    }
    return <FileIcon className="h-4 w-4 shrink-0 text-zinc-400" />;
  };

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Explorador"
        subtitle="Documentos/UniDesk_Archivos"
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                void onRefreshSubjects();
                void onSyncWorkspace();
                void refreshTreeAndEntries(selectedPath);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#17171B] dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingTree ? 'animate-spin' : ''}`} />
              Sincronizar
            </button>
            <button
              type="button"
              disabled={!selectedPath}
              onClick={() => setCreatingSubfolder((prev) => !prev)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-800 dark:bg-[#17171B] dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              Subcarpeta
            </button>
            <button
              type="button"
              disabled={!selectedPath}
              onClick={() => void handleImportFiles()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-900 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
            >
              <Upload className="h-3.5 w-3.5" />
              Importar PDF / Imagen
            </button>
          </>
        }
      />

      {(workspaceError || fsError) && (
        <div className="border-b border-amber-200 bg-amber-50 px-5 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
          {workspaceError || fsError}
        </div>
      )}

      {/* Full-bleed architectural split-pane file manager */}
      <div className="grid min-h-0 flex-1 grid-cols-12 divide-y divide-zinc-200/90 overflow-hidden lg:divide-x lg:divide-y-0 dark:divide-zinc-800/90">
        {/* Left pane: Directory tree */}
        <aside className="col-span-12 flex min-h-0 flex-col bg-[#FBFBFA] lg:col-span-3 xl:col-span-2 dark:bg-[#0F0F12]">
          <div className="flex h-10 shrink-0 items-center gap-2 border-b border-zinc-200/80 px-3.5 dark:border-zinc-800/80">
            <HardDrive className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            <span className="truncate text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Directorios
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {tree ? (
              <FolderTreeItem
                node={tree}
                depth={0}
                selectedPath={selectedPath}
                expandedPaths={expandedPaths}
                onToggleExpand={handleToggleExpand}
                onSelect={(p) => void handleSelectDirectory(p)}
              />
            ) : (
              <div className="p-4 text-center text-xs text-zinc-400">
                {workspaceError
                  ? 'Requiere entorno de escritorio Tauri.'
                  : 'Cargando carpetas...'}
              </div>
            )}
          </div>
        </aside>

        {/* Center pane: Active folder contents */}
        <section
          className={`col-span-12 flex min-h-0 flex-col bg-white dark:bg-[#111114] ${
            preview ? 'lg:col-span-4 xl:col-span-5' : 'lg:col-span-9 xl:col-span-10'
          }`}
        >
          <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-zinc-200/80 px-4 dark:border-zinc-800/80">
            <span className="truncate font-mono text-xs text-zinc-700 dark:text-zinc-300">
              {relativePathLabel}
            </span>
            <span className="shrink-0 text-[11px] tabular-nums text-zinc-400">
              {entries.length} {entries.length === 1 ? 'elemento' : 'elementos'}
            </span>
          </div>

          {creatingSubfolder && (
            <form
              onSubmit={(e) => void handleCreateSubfolder(e)}
              className="flex items-center gap-2 border-b border-zinc-200/80 bg-zinc-50 px-4 py-2 dark:border-zinc-800 dark:bg-[#16161A]"
            >
              <input
                type="text"
                autoFocus
                required
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Nombre de la subcarpeta (ej. Parciales, Guías)..."
                className="h-7 min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:focus:border-zinc-400"
              />
              <button
                type="submit"
                className="h-7 rounded-md bg-zinc-900 px-2.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
              >
                Crear
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreatingSubfolder(false);
                  setNewFolderName('');
                }}
                className="rounded-md p-1 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </form>
          )}

          <div className="flex-1 overflow-y-auto">
            {!selectedPath ? (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                <Folder className="h-8 w-8 text-zinc-300 dark:text-zinc-700" />
                <p className="mt-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Selecciona una carpeta del árbol
                </p>
              </div>
            ) : entries.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                <FolderOpen className="h-8 w-8 text-zinc-300 dark:text-zinc-700" />
                <p className="mt-2 text-sm font-medium text-zinc-700 dark:text-zinc-200">
                  Carpeta vacía
                </p>
                <p className="mt-1 max-w-xs text-xs text-zinc-500 dark:text-zinc-400">
                  Importa guías en PDF o imágenes (JPG/PNG) o crea subcarpetas para
                  organizar esta materia.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {entries.map((entry) => {
                  const ext = getExtension(entry.name);
                  const isActivePreview = preview?.path === entry.path;
                  const canPreview = entry.isFile && isPreviewableExt(ext);

                  return (
                    <li
                      key={entry.path}
                      onClick={() => void handleOpenPreview(entry)}
                      className={`group flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-[13px] transition-colors ${
                        isActivePreview
                          ? 'bg-zinc-900/[0.05] font-medium text-zinc-950 dark:bg-white/[0.07] dark:text-white'
                          : 'text-zinc-700 hover:bg-zinc-50 dark:text-zinc-300 dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {renderEntryIcon(entry)}
                        <span className="truncate font-medium">{entry.name}</span>
                        {entry.isFile && ext && (
                          <span className="shrink-0 rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                            {ext}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        {canPreview && (
                          <span
                            title="Vista previa"
                            className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteEntry(entry);
                          }}
                          title="Eliminar"
                          className="rounded p-1 text-zinc-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Right pane: Integrated file preview */}
        {preview && (
          <section className="col-span-12 flex min-h-0 flex-col bg-[#FBFBFA] lg:col-span-5 dark:bg-[#0E0E11]">
            <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-zinc-200/80 px-4 dark:border-zinc-800/80">
              <div className="flex min-w-0 items-center gap-2">
                <h3 className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                  {preview.name}
                </h3>
                {preview.sizeBytes !== undefined && (
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-400">
                    {formatBytes(preview.sizeBytes)}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="rounded p-1 text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                title="Cerrar vista previa"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-auto">
              {loadingPreview ? (
                <div className="flex h-full items-center justify-center text-xs text-zinc-500">
                  Cargando archivo...
                </div>
              ) : preview.kind === 'pdf' && preview.objectUrl ? (
                <iframe
                  src={preview.objectUrl}
                  title={preview.name}
                  className="h-full w-full border-0 bg-white dark:bg-[#111114]"
                />
              ) : preview.kind === 'image' && preview.objectUrl ? (
                <div className="flex h-full items-center justify-center p-4">
                  <img
                    src={preview.objectUrl}
                    alt={preview.name}
                    className="max-h-full max-w-full rounded-md object-contain shadow-sm"
                  />
                </div>
              ) : preview.kind === 'text' ? (
                <pre className="h-full overflow-auto p-5 font-mono text-xs leading-relaxed text-zinc-800 whitespace-pre-wrap dark:text-zinc-200">
                  {preview.textContent}
                </pre>
              ) : (
                <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                  <FileIcon className="h-8 w-8 text-zinc-300 dark:text-zinc-700" />
                  <p className="mt-3 text-xs font-medium text-zinc-700 dark:text-zinc-200">
                    Vista previa no disponible para este formato
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                    Formatos soportados: PDF, JPG, PNG, WEBP, MD y TXT.
                  </p>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
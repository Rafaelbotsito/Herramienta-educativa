import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type WheelEvent,
} from 'react';
import { join } from '@tauri-apps/api/path';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronLeft,
  ChevronRight,
  Eraser,
  FileDown,
  FilePlus,
  FolderOpen,
  Highlighter,
  ImagePlus,
  Italic,
  Maximize2,
  Minus,
  MousePointer2,
  PanelTopClose,
  PanelTopOpen,
  Pen,
  Plus,
  Save,
  Trash2,
  Type,
  Underline,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { PageHeader } from '../components';
import {
  CalculatorWidget,
  NotebookSheet,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  PAPER_LABELS,
} from '../components/notes';
import {
  getSubjectNotesDirectory,
  listNotebooksInFolder,
  pickImageForNote,
  pickSavePdfPath,
  readImageAsDataUrl,
  readNoteFile,
  sanitizeFolderName,
  writeBinaryFile,
  writeNoteFile,
  type FileEntry,
} from '../services';
import type {
  ImageItem,
  NotebookDocument,
  NotebookPageData,
  NotebookTool,
  PaperType,
  Subject,
  TextBoxItem,
} from '../types';

interface NotesPageProps {
  subjects: Subject[];
  rootPath: string | null;
}

const PEN_COLORS = ['#0f172a', '#1d4ed8', '#dc2626', '#059669', '#7c3aed', '#ea580c'];
const PEN_WIDTHS = [2, 4, 7, 12];

const HIGHLIGHTER_COLORS = ['#fde047', '#86efac', '#f9a8d4', '#93c5fd', '#fdba74'];
const HIGHLIGHTER_WIDTHS = [14, 22, 30];

const TEXT_COLORS = ['#0f172a', '#1d4ed8', '#be123c', '#047857', '#7c3aed'];
const TEXT_SIZES = [12, 15, 18, 24, 32];

const MIN_ZOOM = 0.35;
const MAX_ZOOM = 1.5;
const ZOOM_STEP = 0.1;

function clampZoom(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rounded));
}

function createEmptyPage(paperType: PaperType = 'ruled'): NotebookPageData {
  return {
    id: `page-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    paperType,
    strokes: [],
    lines: [],
    textBoxes: [],
    images: [],
  };
}

function createEmptyNotebook(subjectId: number | null): NotebookDocument {
  return {
    version: 1,
    id: `nb-${Date.now()}`,
    title: 'Apuntes de clase',
    subjectId,
    updatedAt: new Date().toISOString(),
    pages: [createEmptyPage('ruled')],
  };
}

function loadImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxW = 340;
      const ratio = img.naturalWidth > 0 ? img.naturalHeight / img.naturalWidth : 0.75;
      const width = Math.min(maxW, img.naturalWidth || maxW);
      resolve({ width, height: Math.max(60, Math.round(width * ratio)) });
    };
    img.onerror = () => resolve({ width: 280, height: 200 });
    img.src = dataUrl;
  });
}

async function renderSheetInCleanIframe(sourceWrapper: HTMLElement): Promise<HTMLCanvasElement> {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = `${PAGE_WIDTH}px`;
  iframe.style.height = `${PAGE_HEIGHT}px`;
  iframe.style.border = 'none';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';

  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument;
    if (!doc) {
      throw new Error('No se pudo inicializar el lienzo aislado para exportar el PDF.');
    }

    doc.open();
    doc.write(
      '<!DOCTYPE html><html><head><meta charset="utf-8" />' +
        '<style>*{box-sizing:border-box;margin:0;padding:0;}html,body{background:#ffffff;overflow:hidden;}</style>' +
        '</head><body></body></html>',
    );
    doc.close();

    const sheetSource = sourceWrapper.firstElementChild ?? sourceWrapper;
    const clonedNode = doc.importNode(sheetSource, true) as HTMLElement;
    doc.body.appendChild(clonedNode);

    const imgs = Array.from(doc.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.onload = () => resolve();
              img.onerror = () => resolve();
            }),
      ),
    );

    return await html2canvas(clonedNode, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      width: PAGE_WIDTH,
      height: PAGE_HEIGHT,
      windowWidth: PAGE_WIDTH,
      windowHeight: PAGE_HEIGHT,
      x: 0,
      y: 0,
    });
  } finally {
    iframe.remove();
  }
}

export function NotesPage({ subjects, rootPath }: NotesPageProps) {
  const [selectedSubjectId, setSelectedSubjectId] = useState<number | null>(
    () => subjects[0]?.id ?? null,
  );
  const [notebook, setNotebook] = useState<NotebookDocument>(() =>
    createEmptyNotebook(subjects[0]?.id ?? null),
  );
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [savedFiles, setSavedFiles] = useState<FileEntry[]>([]);
  const [currentFilePath, setCurrentFilePath] = useState<string | null>(null);

  const [topBarsCollapsed, setTopBarsCollapsed] = useState(false);

  const [zoom, setZoom] = useState<number>(1);
  const stageRef = useRef<HTMLDivElement>(null);

  const [activeTool, setActiveTool] = useState<NotebookTool>('pen');
  const [penColor, setPenColor] = useState(PEN_COLORS[0]);
  const [penWidth, setPenWidth] = useState(4);
  const [highlighterColor, setHighlighterColor] = useState(HIGHLIGHTER_COLORS[0]);
  const [highlighterWidth, setHighlighterWidth] = useState(22);

  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);

  const [dirty, setDirty] = useState(false);
  const [busyAction, setBusyAction] = useState<'save' | 'pdf' | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const exportPageRefs = useRef<(HTMLDivElement | null)[]>([]);

  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) ?? null,
    [subjects, selectedSubjectId],
  );

  const activePage = notebook.pages[activePageIndex] ?? notebook.pages[0];

  const selectedTextBox = useMemo(
    () => activePage?.textBoxes.find((b) => b.id === selectedTextId) ?? null,
    [activePage, selectedTextId],
  );

  const handleZoomOut = () => setZoom((z) => clampZoom(z - ZOOM_STEP));
  const handleZoomIn = () => setZoom((z) => clampZoom(z + ZOOM_STEP));
  const handleZoomReset = () => setZoom(1);

  const handleFitFullPage = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const padding = 48;
    const availW = Math.max(240, stage.clientWidth - padding);
    const availH = Math.max(240, stage.clientHeight - padding);
    const fitRatio = Math.min(availW / PAGE_WIDTH, availH / PAGE_HEIGHT, 1);
    setZoom(clampZoom(Math.floor(fitRatio * 100) / 100));
  }, []);

  const handleStageWheel = (e: WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.08 : 0.08;
    setZoom((z) => clampZoom(z + delta));
  };

  const refreshSubjectNotebooks = useCallback(async () => {
    if (!rootPath) return;
    try {
      const notesDir = await getSubjectNotesDirectory(rootPath, selectedSubject);
      const list = await listNotebooksInFolder(notesDir);
      setSavedFiles(list);
    } catch {
      setSavedFiles([]);
    }
  }, [rootPath, selectedSubject]);

  useEffect(() => {
    void refreshSubjectNotebooks();
  }, [refreshSubjectNotebooks]);

  const updateCurrentPage = (updatedPage: NotebookPageData) => {
    setNotebook((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      pages: prev.pages.map((p, idx) => (idx === activePageIndex ? updatedPage : p)),
    }));
    setDirty(true);
  };

  const handlePaperTypeChange = (paperType: PaperType) => {
    if (!activePage) return;
    updateCurrentPage({ ...activePage, paperType });
  };

  const handleAddPage = () => {
    const inheritedPaper = activePage?.paperType ?? 'ruled';
    const nextPage = createEmptyPage(inheritedPaper);
    setNotebook((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      pages: [...prev.pages, nextPage],
    }));
    setActivePageIndex(notebook.pages.length);
    setSelectedTextId(null);
    setSelectedImageId(null);
    setDirty(true);
  };

  const handleDeleteCurrentPage = () => {
    if (notebook.pages.length <= 1) return;
    setNotebook((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      pages: prev.pages.filter((_, idx) => idx !== activePageIndex),
    }));
    setActivePageIndex((prev) => Math.max(0, prev - 1));
    setSelectedTextId(null);
    setSelectedImageId(null);
    setDirty(true);
  };

  const handleUndoStroke = () => {
    if (!activePage) return;
    if (activeTool === 'line' && (activePage.lines?.length ?? 0) > 0) {
      updateCurrentPage({
        ...activePage,
        lines: (activePage.lines ?? []).slice(0, -1),
      });
      return;
    }
    if (activePage.strokes.length > 0) {
      updateCurrentPage({
        ...activePage,
        strokes: activePage.strokes.slice(0, -1),
      });
      return;
    }
    if ((activePage.lines?.length ?? 0) > 0) {
      updateCurrentPage({
        ...activePage,
        lines: (activePage.lines ?? []).slice(0, -1),
      });
    }
  };

  const handleInsertImage = async () => {
    if (!activePage) return;
    setStatusMessage(null);
    try {
      const filePath = await pickImageForNote();
      if (!filePath) return;
      const { dataUrl, name } = await readImageAsDataUrl(filePath);
      const dims = await loadImageDimensions(dataUrl);
      const newImage: ImageItem = {
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        x: Math.round((PAGE_WIDTH - dims.width) / 2),
        y: 120,
        width: dims.width,
        height: dims.height,
        dataUrl,
        name,
      };
      updateCurrentPage({
        ...activePage,
        images: [...activePage.images, newImage],
      });
      setActiveTool('select');
      setSelectedImageId(newImage.id);
      setSelectedTextId(null);
    } catch (err: unknown) {
      setStatusMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const updateSelectedTextBox = (patch: Partial<TextBoxItem>) => {
    if (!activePage || !selectedTextId) return;
    updateCurrentPage({
      ...activePage,
      textBoxes: activePage.textBoxes.map((b) =>
        b.id === selectedTextId ? { ...b, ...patch } : b,
      ),
    });
  };

  const handleNewNotebook = () => {
    setNotebook(createEmptyNotebook(selectedSubjectId));
    setActivePageIndex(0);
    setCurrentFilePath(null);
    setSelectedTextId(null);
    setSelectedImageId(null);
    setDirty(false);
    setStatusMessage('Nuevo cuaderno creado.');
  };

  const handleSaveNotebook = async () => {
    if (!rootPath) {
      setStatusMessage(
        'UniDesk_Archivos no está disponible fuera del entorno de escritorio Tauri.',
      );
      return;
    }
    setBusyAction('save');
    setStatusMessage(null);
    try {
      const notesDir = await getSubjectNotesDirectory(rootPath, selectedSubject);
      const safeTitle = sanitizeFolderName(notebook.title || 'Apuntes');
      const targetPath =
        currentFilePath ?? (await join(notesDir, `${safeTitle}.unidesk.json`));

      const payload: NotebookDocument = {
        ...notebook,
        subjectId: selectedSubjectId,
        updatedAt: new Date().toISOString(),
      };

      await writeNoteFile(targetPath, JSON.stringify(payload, null, 2));
      setCurrentFilePath(targetPath);
      setDirty(false);
      setStatusMessage(`Cuaderno guardado en ${targetPath}`);
      await refreshSubjectNotebooks();
    } catch (err: unknown) {
      setStatusMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoadNotebook = async (entry: FileEntry) => {
    setStatusMessage(null);
    try {
      const raw = await readNoteFile(entry.path);
      const parsed = JSON.parse(raw) as NotebookDocument;
      if (!parsed.pages || parsed.pages.length === 0) {
        parsed.pages = [createEmptyPage('ruled')];
      }
      setNotebook(parsed);
      setActivePageIndex(0);
      setCurrentFilePath(entry.path);
      setSelectedTextId(null);
      setSelectedImageId(null);
      setDirty(false);
      setStatusMessage(`Cuaderno "${parsed.title}" cargado.`);
    } catch (err: unknown) {
      setStatusMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const handleExportPdf = async () => {
    setBusyAction('pdf');
    setStatusMessage(null);
    try {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'px',
        format: [PAGE_WIDTH, PAGE_HEIGHT],
        hotfixes: ['px_scaling'],
      });

      for (let i = 0; i < notebook.pages.length; i++) {
        const container = exportPageRefs.current[i];
        if (!container) continue;

        const canvas = await renderSheetInCleanIframe(container);
        const imgData = canvas.toDataURL('image/png');
        if (i > 0) {
          pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT], 'portrait');
        }
        pdf.addImage(imgData, 'PNG', 0, 0, PAGE_WIDTH, PAGE_HEIGHT);
      }

      const safeTitle = sanitizeFolderName(notebook.title || 'Apuntes');
      if (rootPath) {
        const notesDir = await getSubjectNotesDirectory(rootPath, selectedSubject);
        const suggested = await join(notesDir, `${safeTitle}.pdf`);
        const targetPath = await pickSavePdfPath(suggested);
        if (!targetPath) {
          setBusyAction(null);
          return;
        }
        const buffer = new Uint8Array(pdf.output('arraybuffer'));
        await writeBinaryFile(targetPath, buffer);
        setStatusMessage(`PDF exportado en ${targetPath}`);
      } else {
        pdf.save(`${safeTitle}.pdf`);
        setStatusMessage(`PDF "${safeTitle}.pdf" descargado.`);
      }
    } catch (err: unknown) {
      setStatusMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const scaledWidth = Math.round(PAGE_WIDTH * zoom);
  const scaledHeight = Math.round(PAGE_HEIGHT * zoom);

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {!topBarsCollapsed && (
        <>
          <PageHeader
            title="Apuntes"
            subtitle={notebook.title || 'Cuaderno digital'}
            actions={
              <>
                <button
                  type="button"
                  onClick={handleNewNotebook}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#17171B] dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <FilePlus className="h-3.5 w-3.5" />
                  Nuevo
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleSaveNotebook()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-800 dark:bg-[#17171B] dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Save className="h-3.5 w-3.5" />
                  {busyAction === 'save'
                    ? 'Guardando...'
                    : dirty
                      ? 'Guardar*'
                      : 'Guardar'}
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleExportPdf()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-900 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  {busyAction === 'pdf' ? 'Exportando...' : 'Exportar PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => setTopBarsCollapsed(true)}
                  title="Retraer barras superiores"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-[#17171B] dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  <PanelTopClose className="h-4 w-4" />
                </button>
              </>
            }
          />

          {/* Metadata & paper style strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 bg-[#FBFBFA] px-5 py-2 dark:border-zinc-800/80 dark:bg-[#0E0E11]">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedSubjectId ?? ''}
                onChange={(e) => {
                  const val = e.target.value ? Number(e.target.value) : null;
                  setSelectedSubjectId(val);
                  setCurrentFilePath(null);
                }}
                className="h-7 rounded-md border border-zinc-200 bg-white px-2 text-xs font-medium text-zinc-800 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#17171B] dark:text-zinc-200 dark:focus:border-zinc-400"
                title="Materia del cuaderno"
              >
                <option value="">General (Sin materia)</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={notebook.title}
                onChange={(e) => {
                  setNotebook((prev) => ({ ...prev, title: e.target.value }));
                  setDirty(true);
                }}
                placeholder="Título del cuaderno..."
                className="h-7 w-48 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-900 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#17171B] dark:text-zinc-100 dark:focus:border-zinc-400"
              />

              {savedFiles.length > 0 && (
                <div className="flex items-center gap-1.5 pl-1">
                  <FolderOpen className="h-3.5 w-3.5 text-zinc-400" />
                  <select
                    value={currentFilePath ?? ''}
                    onChange={(e) => {
                      const found = savedFiles.find((f) => f.path === e.target.value);
                      if (found) void handleLoadNotebook(found);
                    }}
                    className="h-7 max-w-[190px] rounded-md border border-zinc-200 bg-white px-2 text-xs text-zinc-600 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#17171B] dark:text-zinc-300 dark:focus:border-zinc-400"
                  >
                    <option value="">Abrir guardado ({savedFiles.length})...</option>
                    {savedFiles.map((file) => (
                      <option key={file.path} value={file.path}>
                        {file.name.replace(/\.unidesk\.json$/i, '')}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Papel
              </span>
              <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-100/80 p-0.5 dark:border-zinc-800 dark:bg-[#17171B]">
                {(['blank', 'ruled', 'grid', 'millimeter'] as PaperType[]).map(
                  (type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => handlePaperTypeChange(type)}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        activePage?.paperType === type
                          ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-white'
                          : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                      }`}
                    >
                      {PAPER_LABELS[type]}
                    </button>
                  ),
                )}
              </div>
            </div>
          </div>

          {/* Drawing & Formatting Toolbar */}
          <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200/80 bg-white px-5 py-2 dark:border-zinc-800/80 dark:bg-[#111114]">
            <div className="inline-flex items-center gap-0.5 rounded-md border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-[#17171B]">
              {[
                { id: 'select' as const, icon: MousePointer2, label: 'Seleccionar' },
                { id: 'text' as const, icon: Type, label: 'Texto' },
                { id: 'pen' as const, icon: Pen, label: 'Lápiz' },
                { id: 'line' as const, icon: Minus, label: 'Línea' },
                { id: 'highlighter' as const, icon: Highlighter, label: 'Resaltador' },
                { id: 'eraser' as const, icon: Eraser, label: 'Borrador' },
              ].map((tool) => {
                const Icon = tool.icon;
                const active = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setActiveTool(tool.id)}
                    title={tool.label}
                    className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                        : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{tool.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleInsertImage()}
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#17171B] dark:text-zinc-200 dark:hover:bg-zinc-800"
                title="Insertar imagen (.jpg / .png) desde tu PC"
              >
                <ImagePlus className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                Imagen
              </button>

              <button
                type="button"
                disabled={
                  !activePage ||
                  (activePage.strokes.length === 0 &&
                    (activePage.lines?.length ?? 0) === 0)
                }
                onClick={handleUndoStroke}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:bg-[#17171B] dark:text-zinc-200 dark:hover:bg-zinc-800"
                title="Deshacer último trazo o línea"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Deshacer
              </button>
            </div>

            {(activeTool === 'pen' || activeTool === 'line') && (
              <div className="flex h-7 items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 dark:border-zinc-800 dark:bg-[#17171B]">
                <div className="flex items-center gap-1.5">
                  {PEN_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setPenColor(c)}
                      className={`h-3.5 w-3.5 rounded-full border transition-transform ${
                        penColor === c
                          ? 'scale-120 border-zinc-900 ring-2 ring-zinc-400/40 dark:border-white'
                          : 'border-zinc-300 dark:border-zinc-600'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <div className="h-3.5 w-px bg-zinc-200 dark:bg-zinc-700" />
                <div className="flex items-center gap-1 tabular-nums">
                  {PEN_WIDTHS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setPenWidth(w)}
                      className={`rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                        penWidth === w
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                          : 'text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {w}px
                    </button>
                  ))}
                </div>
                {activeTool === 'line' && (
                  <>
                    <div className="h-3.5 w-px bg-zinc-200 dark:bg-zinc-700" />
                    <span className="text-[11px] text-zinc-400">
                      Shift: 0° / 45° / 90°
                    </span>
                  </>
                )}
              </div>
            )}

            {activeTool === 'highlighter' && (
              <div className="flex h-7 items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 dark:border-zinc-800 dark:bg-[#17171B]">
                <div className="flex items-center gap-1.5">
                  {HIGHLIGHTER_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setHighlighterColor(c)}
                      className={`h-3.5 w-3.5 rounded-full border transition-transform ${
                        highlighterColor === c
                          ? 'scale-120 border-zinc-900 ring-2 ring-zinc-400/40 dark:border-white'
                          : 'border-zinc-300 dark:border-zinc-600'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <div className="h-3.5 w-px bg-zinc-200 dark:bg-zinc-700" />
                <div className="flex items-center gap-1 tabular-nums">
                  {HIGHLIGHTER_WIDTHS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setHighlighterWidth(w)}
                      className={`rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                        highlighterWidth === w
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                          : 'text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {w}px
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedTextBox && (
              <div className="flex h-7 items-center gap-1.5 rounded-md border border-zinc-300 bg-zinc-50 px-2 dark:border-zinc-700 dark:bg-[#17171B]">
                <button
                  type="button"
                  onClick={() => updateSelectedTextBox({ bold: !selectedTextBox.bold })}
                  className={`rounded p-1 transition-colors ${
                    selectedTextBox.bold
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800'
                  }`}
                  title="Negrita"
                >
                  <Bold className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateSelectedTextBox({ italic: !selectedTextBox.italic })
                  }
                  className={`rounded p-1 transition-colors ${
                    selectedTextBox.italic
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800'
                  }`}
                  title="Cursiva"
                >
                  <Italic className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateSelectedTextBox({ underline: !selectedTextBox.underline })
                  }
                  className={`rounded p-1 transition-colors ${
                    selectedTextBox.underline
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800'
                  }`}
                  title="Subrayado"
                >
                  <Underline className="h-3 w-3" />
                </button>

                <div className="h-3.5 w-px bg-zinc-200 dark:bg-zinc-700" />

                <select
                  value={selectedTextBox.fontSize}
                  onChange={(e) =>
                    updateSelectedTextBox({ fontSize: Number(e.target.value) })
                  }
                  className="rounded border border-zinc-200 bg-transparent px-1 py-0.5 text-[11px] tabular-nums text-zinc-700 focus:outline-none dark:border-zinc-700 dark:text-zinc-200"
                  title="Tamaño de fuente"
                >
                  {TEXT_SIZES.map((sz) => (
                    <option
                      key={sz}
                      value={sz}
                      className="bg-white text-zinc-900 dark:bg-[#17171B] dark:text-zinc-100"
                    >
                      {sz}px
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1">
                  {TEXT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => updateSelectedTextBox({ color: c })}
                      className={`h-3.5 w-3.5 rounded-full border transition-transform ${
                        selectedTextBox.color === c
                          ? 'scale-120 border-zinc-900 dark:border-white'
                          : 'border-zinc-300 dark:border-zinc-600'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>

                <div className="h-3.5 w-px bg-zinc-200 dark:bg-zinc-700" />

                <button
                  type="button"
                  onClick={() => updateSelectedTextBox({ align: 'left' })}
                  className={`rounded p-1 transition-colors ${
                    selectedTextBox.align === 'left'
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800'
                  }`}
                >
                  <AlignLeft className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => updateSelectedTextBox({ align: 'center' })}
                  className={`rounded p-1 transition-colors ${
                    selectedTextBox.align === 'center'
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800'
                  }`}
                >
                  <AlignCenter className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => updateSelectedTextBox({ align: 'right' })}
                  className={`rounded p-1 transition-colors ${
                    selectedTextBox.align === 'right'
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800'
                  }`}
                >
                  <AlignRight className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {statusMessage && !topBarsCollapsed && (
        <div className="border-b border-zinc-200/80 bg-zinc-100/80 px-5 py-1.5 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-[#16161A] dark:text-zinc-300">
          {statusMessage}
        </div>
      )}

      {/* Scrollable & Zoomable Sheet Canvas Stage */}
      <div
        ref={stageRef}
        onWheel={handleStageWheel}
        className="bg-canvas-dots relative flex-1 overflow-auto bg-[#EFEFED] p-6 dark:bg-[#08080A]"
      >
        {topBarsCollapsed && (
          <button
            type="button"
            onClick={() => setTopBarsCollapsed(false)}
            title="Mostrar barras superiores"
            className="fixed top-4 right-5 z-30 inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white/95 px-3 py-1.5 text-xs font-medium text-zinc-900 shadow-md backdrop-blur-xs transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-[#17171B]/95 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <PanelTopOpen className="h-3.5 w-3.5" />
            <span>Mostrar barras</span>
          </button>
        )}

        <div className="mx-auto flex min-h-full flex-col items-center justify-center">
          {activePage && (
            <div
              className="ring-1 ring-black/10 shadow-[0_14px_34px_-10px_rgba(0,0,0,0.18)] dark:ring-white/10 dark:shadow-[0_20px_48px_-12px_rgba(0,0,0,0.75)]"
              style={{
                width: `${scaledWidth}px`,
                height: `${scaledHeight}px`,
                position: 'relative',
                flexShrink: 0,
                transition: 'width 120ms ease-out, height 120ms ease-out',
              }}
            >
              <div
                style={{
                  width: `${PAGE_WIDTH}px`,
                  height: `${PAGE_HEIGHT}px`,
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                  transition: 'transform 120ms ease-out',
                }}
              >
                <NotebookSheet
                  page={activePage}
                  activeTool={activeTool}
                  penColor={penColor}
                  penWidth={penWidth}
                  highlighterColor={highlighterColor}
                  highlighterWidth={highlighterWidth}
                  selectedTextId={selectedTextId}
                  selectedImageId={selectedImageId}
                  onSelectText={setSelectedTextId}
                  onSelectImage={setSelectedImageId}
                  onChangePage={updateCurrentPage}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Multi-Page & Zoom Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/90 bg-white px-5 py-2 dark:border-zinc-800/90 dark:bg-[#111114]">
        <div className="flex items-center gap-1.5 overflow-x-auto tabular-nums">
          {notebook.pages.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setActivePageIndex(idx);
                setSelectedTextId(null);
                setSelectedImageId(null);
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                idx === activePageIndex
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200/80 dark:bg-[#17171B] dark:text-zinc-400 dark:hover:bg-zinc-800'
              }`}
            >
              Pág. {idx + 1}
            </button>
          ))}
          <button
            type="button"
            onClick={handleAddPage}
            className="inline-flex items-center gap-1 rounded-md border border-dashed border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-600 transition-colors hover:border-zinc-500 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-zinc-500 dark:hover:text-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Nueva página
          </button>
        </div>

        <div className="flex items-center gap-3 tabular-nums">
          <div
            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 dark:border-zinc-800 dark:bg-[#17171B]"
            title="Zoom del lienzo (Ctrl + rueda del ratón)"
          >
            <button
              type="button"
              disabled={zoom <= MIN_ZOOM}
              onClick={handleZoomOut}
              title="Alejar"
              className="rounded p-1 text-zinc-600 transition-colors hover:bg-zinc-200/70 disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleZoomReset}
              title="Restablecer al 100%"
              className="min-w-[44px] rounded px-1.5 py-0.5 text-center text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-200/70 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {Math.round(zoom * 100)}%
            </button>

            <button
              type="button"
              disabled={zoom >= MAX_ZOOM}
              onClick={handleZoomIn}
              title="Acercar"
              className="rounded p-1 text-zinc-600 transition-colors hover:bg-zinc-200/70 disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>

            <div className="mx-0.5 h-3.5 w-px bg-zinc-200 dark:bg-zinc-700" />

            <button
              type="button"
              onClick={handleFitFullPage}
              title="Ajustar hoja completa a la pantalla"
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Maximize2 className="h-3 w-3" />
              Hoja completa
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={activePageIndex === 0}
              onClick={() => setActivePageIndex((i) => Math.max(0, i - 1))}
              className="rounded-md border border-zinc-200 p-1 text-zinc-600 transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="text-xs text-zinc-600 dark:text-zinc-400">
              {activePageIndex + 1} / {notebook.pages.length}
            </span>
            <button
              type="button"
              disabled={activePageIndex >= notebook.pages.length - 1}
              onClick={() =>
                setActivePageIndex((i) => Math.min(notebook.pages.length - 1, i + 1))
              }
              className="rounded-md border border-zinc-200 p-1 text-zinc-600 transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>

            {notebook.pages.length > 1 && (
              <button
                type="button"
                onClick={handleDeleteCurrentPage}
                className="ml-1 inline-flex items-center gap-1 rounded-md border border-rose-200 px-2 py-1 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:border-rose-900/70 dark:text-rose-400 dark:hover:bg-rose-950/60"
                title="Eliminar página actual"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      <CalculatorWidget />

      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: '-10000px',
          top: 0,
          pointerEvents: 'none',
          opacity: 1,
        }}
      >
        {notebook.pages.map((pageItem, idx) => (
          <div
            key={pageItem.id}
            ref={(el) => {
              exportPageRefs.current[idx] = el;
            }}
          >
            <NotebookSheet
              page={pageItem}
              activeTool="select"
              penColor={penColor}
              penWidth={penWidth}
              highlighterColor={highlighterColor}
              highlighterWidth={highlighterWidth}
              selectedTextId={null}
              selectedImageId={null}
              exportMode
              onSelectText={() => undefined}
              onSelectImage={() => undefined}
              onChangePage={() => undefined}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
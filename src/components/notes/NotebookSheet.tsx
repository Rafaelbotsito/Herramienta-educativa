import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { GripVertical, Maximize2, Trash2 } from 'lucide-react';
import type {
  ImageItem,
  LineItem,
  NotebookPageData,
  NotebookTool,
  StrokeItem,
  StrokePoint,
  TextBoxItem,
} from '../../types';
import { getPaperBackgroundStyle, PAGE_HEIGHT, PAGE_WIDTH } from './paperStyles';

// ─── Smooth SVG stroke helpers ───────────────────────────────────────────────

function pointsToSmoothSvgPath(points: StrokePoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${(p.x + 0.1).toFixed(1)} ${(p.y + 0.1).toFixed(1)}`;
  }

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x.toFixed(1)} ${points[i].y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

function strokeHitsPoint(stroke: StrokeItem, target: StrokePoint, radius: number): boolean {
  const thresholdSq = (radius + stroke.width / 2) ** 2;
  return stroke.points.some((p) => {
    const dx = p.x - target.x;
    const dy = p.y - target.y;
    return dx * dx + dy * dy <= thresholdSq;
  });
}

function lineHitsPoint(line: LineItem, target: StrokePoint, radius: number): boolean {
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return (target.x - line.x1) ** 2 + (target.y - line.y1) ** 2 <= (radius + line.width / 2) ** 2;
  }
  const t = Math.max(0, Math.min(1, ((target.x - line.x1) * dx + (target.y - line.y1) * dy) / lenSq));
  const projX = line.x1 + t * dx;
  const projY = line.y1 + t * dy;
  const distSq = (target.x - projX) ** 2 + (target.y - projY) ** 2;
  return distSq <= (radius + line.width / 2) ** 2;
}

function snapLinePoint(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): StrokePoint {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len === 0) return { x: x2, y: y2 };
  const angle = Math.atan2(dy, dx);
  const step = Math.PI / 4; // 45 degrees (0°, 45°, 90°, ...)
  const snappedAngle = Math.round(angle / step) * step;
  return {
    x: Math.max(0, Math.min(PAGE_WIDTH, x1 + len * Math.cos(snappedAngle))),
    y: Math.max(0, Math.min(PAGE_HEIGHT, y1 + len * Math.sin(snappedAngle))),
  };
}

// ─── Props ───────────────────────────────────────────────────────────────────

interface NotebookSheetProps {
  page: NotebookPageData;
  activeTool: NotebookTool;
  penColor: string;
  penWidth: number;
  highlighterColor: string;
  highlighterWidth: number;
  selectedTextId: string | null;
  selectedImageId: string | null;
  exportMode?: boolean;
  onSelectText: (id: string | null) => void;
  onSelectImage: (id: string | null) => void;
  onChangePage: (updated: NotebookPageData) => void;
}

export function NotebookSheet({
  page,
  activeTool,
  penColor,
  penWidth,
  highlighterColor,
  highlighterWidth,
  selectedTextId,
  selectedImageId,
  exportMode = false,
  onSelectText,
  onSelectImage,
  onChangePage,
}: NotebookSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [draftStroke, setDraftStroke] = useState<StrokeItem | null>(null);
  const [draftLine, setDraftLine] = useState<LineItem | null>(null);
  const isErasingRef = useRef(false);

  const getLocalCoords = (clientX: number, clientY: number): StrokePoint => {
    const rect = sheetRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const scaleX = PAGE_WIDTH / rect.width;
    const scaleY = PAGE_HEIGHT / rect.height;
    return {
      x: Math.max(0, Math.min(PAGE_WIDTH, (clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(PAGE_HEIGHT, (clientY - rect.top) * scaleY)),
    };
  };

  // ─── Drawing / Text / Eraser pointer handlers on the sheet ─────────────────

  const handleSheetPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (exportMode) return;
    if (e.button !== 0) return;

    const pt = getLocalCoords(e.clientX, e.clientY);

    if (activeTool === 'select') {
      onSelectText(null);
      onSelectImage(null);
      return;
    }

    if (activeTool === 'text') {
      const newBox: TextBoxItem = {
        id: `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        x: Math.min(pt.x, PAGE_WIDTH - 240),
        y: Math.min(pt.y, PAGE_HEIGHT - 60),
        width: 260,
        text: '',
        fontSize: 15,
        color: '#0f172a',
        bold: false,
        italic: false,
        underline: false,
        align: 'left',
      };
      onChangePage({
        ...page,
        textBoxes: [...page.textBoxes, newBox],
      });
      onSelectText(newBox.id);
      onSelectImage(null);
      return;
    }

    if (activeTool === 'pen' || activeTool === 'highlighter') {
      e.currentTarget.setPointerCapture(e.pointerId);
      const isHighlighter = activeTool === 'highlighter';
      setDraftStroke({
        id: `str-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: activeTool,
        color: isHighlighter ? highlighterColor : penColor,
        width: isHighlighter ? highlighterWidth : penWidth,
        points: [pt],
      });
      onSelectText(null);
      onSelectImage(null);
      return;
    }

    if (activeTool === 'line') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDraftLine({
        id: `lin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        x1: pt.x,
        y1: pt.y,
        x2: pt.x,
        y2: pt.y,
        color: penColor,
        width: penWidth,
      });
      onSelectText(null);
      onSelectImage(null);
      return;
    }

    if (activeTool === 'eraser') {
      e.currentTarget.setPointerCapture(e.pointerId);
      isErasingRef.current = true;
      const remainingStrokes = page.strokes.filter((s) => !strokeHitsPoint(s, pt, 14));
      const existingLines = page.lines ?? [];
      const remainingLines = existingLines.filter((l) => !lineHitsPoint(l, pt, 14));
      if (
        remainingStrokes.length !== page.strokes.length ||
        remainingLines.length !== existingLines.length
      ) {
        onChangePage({
          ...page,
          strokes: remainingStrokes,
          lines: remainingLines,
        });
      }
    }
  };

  const handleSheetPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (exportMode) return;
    const pt = getLocalCoords(e.clientX, e.clientY);

    if (draftStroke) {
      setDraftStroke((prev) =>
        prev ? { ...prev, points: [...prev.points, pt] } : null,
      );
      return;
    }

    if (draftLine) {
      const end = e.shiftKey
        ? snapLinePoint(draftLine.x1, draftLine.y1, pt.x, pt.y)
        : pt;
      setDraftLine((prev) =>
        prev ? { ...prev, x2: end.x, y2: end.y } : null,
      );
      return;
    }

    if (isErasingRef.current && activeTool === 'eraser') {
      const remainingStrokes = page.strokes.filter((s) => !strokeHitsPoint(s, pt, 14));
      const existingLines = page.lines ?? [];
      const remainingLines = existingLines.filter((l) => !lineHitsPoint(l, pt, 14));
      if (
        remainingStrokes.length !== page.strokes.length ||
        remainingLines.length !== existingLines.length
      ) {
        onChangePage({
          ...page,
          strokes: remainingStrokes,
          lines: remainingLines,
        });
      }
    }
  };

  const handleSheetPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (exportMode) return;
    if (draftStroke) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      onChangePage({
        ...page,
        strokes: [...page.strokes, draftStroke],
      });
      setDraftStroke(null);
    }
    if (draftLine) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      const len = Math.hypot(draftLine.x2 - draftLine.x1, draftLine.y2 - draftLine.y1);
      if (len >= 2) {
        onChangePage({
          ...page,
          lines: [...(page.lines ?? []), draftLine],
        });
      }
      setDraftLine(null);
    }
    isErasingRef.current = false;
  };

  // ─── Drag & Resize helpers for TextBoxes & Images ──────────────────────────

  const startDragItem = (
    e: ReactPointerEvent,
    initialX: number,
    initialY: number,
    onMove: (newX: number, newY: number) => void,
  ) => {
    e.stopPropagation();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const rect = sheetRef.current?.getBoundingClientRect();
    const scaleX = rect ? PAGE_WIDTH / rect.width : 1;
    const scaleY = rect ? PAGE_HEIGHT / rect.height : 1;

    const handleMove = (moveEvt: PointerEvent) => {
      const dx = (moveEvt.clientX - startClientX) * scaleX;
      const dy = (moveEvt.clientY - startClientY) * scaleY;
      onMove(
        Math.max(0, Math.min(PAGE_WIDTH - 40, initialX + dx)),
        Math.max(0, Math.min(PAGE_HEIGHT - 30, initialY + dy)),
      );
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const startResizeImage = (e: ReactPointerEvent, img: ImageItem) => {
    e.stopPropagation();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const rect = sheetRef.current?.getBoundingClientRect();
    const scaleX = rect ? PAGE_WIDTH / rect.width : 1;
    const scaleY = rect ? PAGE_HEIGHT / rect.height : 1;
    const aspect = img.width / Math.max(img.height, 1);

    const handleMove = (moveEvt: PointerEvent) => {
      const dx = (moveEvt.clientX - startClientX) * scaleX;
      const dy = (moveEvt.clientY - startClientY) * scaleY;
      const nextWidth = Math.max(60, Math.min(PAGE_WIDTH - img.x, img.width + dx));
      const nextHeight = moveEvt.shiftKey
        ? Math.max(40, Math.min(PAGE_HEIGHT - img.y, img.height + dy))
        : Math.max(40, nextWidth / aspect);

      onChangePage({
        ...page,
        images: page.images.map((item) =>
          item.id === img.id
            ? { ...item, width: nextWidth, height: nextHeight }
            : item,
        ),
      });
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const updateTextBox = (id: string, patch: Partial<TextBoxItem>) => {
    onChangePage({
      ...page,
      textBoxes: page.textBoxes.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    });
  };

  const deleteTextBox = (id: string) => {
    onChangePage({
      ...page,
      textBoxes: page.textBoxes.filter((b) => b.id !== id),
    });
    if (selectedTextId === id) onSelectText(null);
  };

  const deleteImage = (id: string) => {
    onChangePage({
      ...page,
      images: page.images.filter((i) => i.id !== id),
    });
    if (selectedImageId === id) onSelectImage(null);
  };

  const allStrokes = draftStroke ? [...page.strokes, draftStroke] : page.strokes;
  const allLines = draftLine ? [...(page.lines ?? []), draftLine] : (page.lines ?? []);

  const cursorClass =
    activeTool === 'pen' || activeTool === 'highlighter' || activeTool === 'line'
      ? 'cursor-crosshair'
      : activeTool === 'text'
        ? 'cursor-text'
        : activeTool === 'eraser'
          ? 'cursor-cell'
          : 'cursor-default';

  const paperStyle = getPaperBackgroundStyle(page.paperType);

  return (
    <div
      ref={sheetRef}
      onPointerDown={handleSheetPointerDown}
      onPointerMove={handleSheetPointerMove}
      onPointerUp={handleSheetPointerUp}
      className={`relative select-none overflow-hidden ${cursorClass}`}
      style={{
        position: 'relative',
        overflow: 'hidden',
        width: `${PAGE_WIDTH}px`,
        height: `${PAGE_HEIGHT}px`,
        boxShadow: exportMode
          ? 'none'
          : '0 10px 30px rgba(15, 23, 42, 0.12), 0 1px 4px rgba(15, 23, 42, 0.08)',
        borderRadius: exportMode ? '0px' : '8px',
        touchAction: 'none',
        ...paperStyle,
      }}
    >
      {/* Layer 1: Movable & Resizable Images */}
      {page.images.map((img) => {
        const isSelected = !exportMode && selectedImageId === img.id;
        return (
          <div
            key={img.id}
            onPointerDown={(e) => {
              if (
                exportMode ||
                activeTool === 'pen' ||
                activeTool === 'highlighter' ||
                activeTool === 'line'
              ) {
                return;
              }
              onSelectImage(img.id);
              onSelectText(null);
              startDragItem(e, img.x, img.y, (nx, ny) => {
                onChangePage({
                  ...page,
                  images: page.images.map((item) =>
                    item.id === img.id ? { ...item, x: nx, y: ny } : item,
                  ),
                });
              });
            }}
            style={{
              position: 'absolute',
              left: `${img.x}px`,
              top: `${img.y}px`,
              width: `${img.width}px`,
              height: `${img.height}px`,
              outline: isSelected ? '2px solid #4f46e5' : 'none',
              zIndex: isSelected ? 15 : 5,
              cursor: activeTool === 'select' ? 'move' : 'inherit',
            }}
          >
            <img
              src={img.dataUrl}
              alt={img.name}
              draggable={false}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                display: 'block',
                pointerEvents: 'none',
              }}
            />

            {isSelected && (
              <>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteImage(img.id);
                  }}
                  title="Eliminar imagen"
                  style={{
                    position: 'absolute',
                    top: '-12px',
                    right: '-12px',
                    width: '24px',
                    height: '24px',
                    borderRadius: '9999px',
                    backgroundColor: '#ef4444',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '2px solid #ffffff',
                    cursor: 'pointer',
                  }}
                >
                  <Trash2 size={12} />
                </button>

                <div
                  onPointerDown={(e) => startResizeImage(e, img)}
                  title="Arrastrar para redimensionar (Shift = libre)"
                  style={{
                    position: 'absolute',
                    right: '-8px',
                    bottom: '-8px',
                    width: '20px',
                    height: '20px',
                    borderRadius: '4px',
                    backgroundColor: '#4f46e5',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '2px solid #ffffff',
                    cursor: 'nwse-resize',
                  }}
                >
                  <Maximize2 size={10} />
                </div>
              </>
            )}
          </div>
        );
      })}

      {/* Layer 2: Vector Freehand Pen & Highlighter SVG */}
      <svg
        width={PAGE_WIDTH}
        height={PAGE_HEIGHT}
        viewBox={`0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}`}
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 10,
        }}
      >
        {allStrokes.map((stroke) => {
          const isHighlighter = stroke.kind === 'highlighter';
          return (
            <path
              key={stroke.id}
              d={pointsToSmoothSvgPath(stroke.points)}
              fill="none"
              stroke={stroke.color}
              strokeWidth={stroke.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity={isHighlighter ? 0.36 : 1}
              style={isHighlighter ? { mixBlendMode: 'multiply' } : undefined}
            />
          );
        })}
        {allLines.map((line) => (
          <line
            key={line.id}
            x1={line.x1}
            y1={line.y1}
            x2={line.x2}
            y2={line.y2}
            stroke={line.color}
            strokeWidth={line.width}
            strokeLinecap="round"
          />
        ))}
      </svg>

      {/* Layer 3: Editable Formatted Text Boxes */}
      {page.textBoxes.map((box) => {
        const isSelected = !exportMode && selectedTextId === box.id;
        const interactiveText =
          !exportMode && (activeTool === 'select' || activeTool === 'text');

        return (
          <div
            key={box.id}
            onPointerDown={(e) => {
              if (!interactiveText) return;
              e.stopPropagation();
              onSelectText(box.id);
              onSelectImage(null);
            }}
            style={{
              position: 'absolute',
              left: `${box.x}px`,
              top: `${box.y}px`,
              width: `${box.width}px`,
              zIndex: isSelected ? 20 : 12,
              pointerEvents: interactiveText ? 'auto' : 'none',
              border: isSelected
                ? '1.5px dashed #6366f1'
                : '1.5px dashed transparent',
              borderRadius: '6px',
              backgroundColor: isSelected ? 'rgba(255,255,255,0.72)' : 'transparent',
            }}
          >
            {isSelected && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '2px 6px',
                  backgroundColor: '#eef2ff',
                  borderTopLeftRadius: '4px',
                  borderTopRightRadius: '4px',
                  cursor: 'move',
                }}
                onPointerDown={(e) =>
                  startDragItem(e, box.x, box.y, (nx, ny) => {
                    updateTextBox(box.id, { x: nx, y: ny });
                  })
                }
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '10px',
                    color: '#4338ca',
                    fontWeight: 600,
                  }}
                >
                  <GripVertical size={12} />
                  Mover
                </span>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => deleteTextBox(box.id)}
                  style={{
                    color: '#ef4444',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '2px',
                  }}
                  title="Eliminar cuadro de texto"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            )}

            {exportMode ? (
              <div
                style={{
                  padding: '4px 6px',
                  fontSize: `${box.fontSize}px`,
                  color: box.color,
                  fontWeight: box.bold ? 700 : 400,
                  fontStyle: box.italic ? 'italic' : 'normal',
                  textDecoration: box.underline ? 'underline' : 'none',
                  textAlign: box.align,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  lineHeight: 1.45,
                  fontFamily: 'Inter, Segoe UI, sans-serif',
                }}
              >
                {box.text}
              </div>
            ) : (
              <textarea
                value={box.text}
                autoFocus={box.text === '' && isSelected}
                rows={Math.max(1, box.text.split('\n').length)}
                onChange={(e) => updateTextBox(box.id, { text: e.target.value })}
                placeholder="Escribe aquí..."
                style={{
                  width: '100%',
                  resize: 'horizontal',
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  padding: '4px 6px',
                  fontSize: `${box.fontSize}px`,
                  color: box.color,
                  fontWeight: box.bold ? 700 : 400,
                  fontStyle: box.italic ? 'italic' : 'normal',
                  textDecoration: box.underline ? 'underline' : 'none',
                  textAlign: box.align,
                  lineHeight: 1.45,
                  fontFamily: 'Inter, Segoe UI, sans-serif',
                  overflow: 'hidden',
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
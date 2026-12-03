export type PaperType = 'blank' | 'ruled' | 'grid' | 'millimeter';

export type NotebookTool = 'select' | 'text' | 'pen' | 'line' | 'highlighter' | 'eraser';

export interface LineItem {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
}

export interface StrokePoint {
  x: number;
  y: number;
}

export interface StrokeItem {
  id: string;
  kind: 'pen' | 'highlighter';
  color: string;
  width: number;
  points: StrokePoint[];
}

export interface TextBoxItem {
  id: string;
  x: number;
  y: number;
  width: number;
  text: string;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  align: 'left' | 'center' | 'right';
}

export interface ImageItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
  name: string;
}

export interface NotebookPageData {
  id: string;
  paperType: PaperType;
  strokes: StrokeItem[];
  lines?: LineItem[];
  textBoxes: TextBoxItem[];
  images: ImageItem[];
}

export interface NotebookDocument {
  version: 1;
  id: string;
  title: string;
  subjectId: number | null;
  updatedAt: string;
  pages: NotebookPageData[];
}

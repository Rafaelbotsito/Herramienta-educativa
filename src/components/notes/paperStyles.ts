import type { CSSProperties } from 'react';
import type { PaperType } from '../../types';

export const PAGE_WIDTH = 794;
export const PAGE_HEIGHT = 1123;

export const PAPER_LABELS: Record<PaperType, string> = {
  blank: 'Blanca',
  ruled: 'Rayada',
  grid: 'Cuadriculada',
  millimeter: 'Milimetrada',
};

/**
 * Returns crisp CSS-gradient background styles using pure hex/rgba colors
 * so html2canvas captures all paper types cleanly without oklch() issues.
 */
export function getPaperBackgroundStyle(paperType: PaperType): CSSProperties {
  switch (paperType) {
    case 'ruled':
      return {
        backgroundColor: '#ffffff',
        backgroundImage: [
          'linear-gradient(90deg, transparent 67px, #fda4af 67px, #fda4af 68.5px, transparent 68.5px)',
          'linear-gradient(180deg, transparent 27px, #cbd5e1 27px, #cbd5e1 28px)',
        ].join(', '),
        backgroundSize: '100% 100%, 100% 28px',
        backgroundPosition: '0 0, 0 56px',
      };

    case 'grid':
      return {
        backgroundColor: '#ffffff',
        backgroundImage: [
          'linear-gradient(to right, #dbeafe 1px, transparent 1px)',
          'linear-gradient(to bottom, #dbeafe 1px, transparent 1px)',
        ].join(', '),
        backgroundSize: '24px 24px',
      };

    case 'millimeter':
      return {
        backgroundColor: '#ffffff',
        backgroundImage: [
          'linear-gradient(to right, rgba(16, 185, 129, 0.28) 1px, transparent 1px)',
          'linear-gradient(to bottom, rgba(16, 185, 129, 0.28) 1px, transparent 1px)',
          'linear-gradient(to right, rgba(16, 185, 129, 0.12) 1px, transparent 1px)',
          'linear-gradient(to bottom, rgba(16, 185, 129, 0.12) 1px, transparent 1px)',
        ].join(', '),
        backgroundSize: '40px 40px, 40px 40px, 8px 8px, 8px 8px',
      };

    case 'blank':
    default:
      return {
        backgroundColor: '#ffffff',
      };
  }
}

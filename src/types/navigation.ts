export type NavView = 'explorer' | 'notes' | 'grades' | 'calendar' | 'schedule';

export interface NavItem {
  id: NavView;
  label: string;
  description: string;
}

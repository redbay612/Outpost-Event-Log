export enum MarkerType {
  AIR_CONDITIONER = 'AIR_CONDITIONER',
  DEHUMIDIFIER = 'DEHUMIDIFIER',
  WATER_LEAK = 'WATER_LEAK',
  PEST_CONTROL = 'PEST_CONTROL',
  FIRE_HAZARD = 'FIRE_HAZARD',
  CUSTOM = 'CUSTOM'
}

export interface MarkerItem {
  id: string;
  type: MarkerType;
  x: number; // Percentage 0-100
  y: number; // Percentage 0-100
  timestamp: number;
  description: string;
  severity: 'low' | 'medium' | 'high';
  status: 'open' | 'resolved';
  customLabel?: string;
  customIcon?: string; // Key of AVAILABLE_ICONS
}

export interface FloorPlanData {
  imageUrl: string | null;
  name: string;
  width: number;
  height: number;
}
import React from 'react';
import { MarkerItem, MarkerType } from '../types';
import { MARKER_CONFIG, AVAILABLE_ICONS } from '../constants';

interface MarkerProps {
  item: MarkerItem;
  isSelected: boolean;
  isDimmed?: boolean;
  onClick: (id: string) => void;
  onDragStart: (e: React.DragEvent, id: string) => void;
}

const Marker: React.FC<MarkerProps> = ({ item, isSelected, isDimmed, onClick, onDragStart }) => {
  const config = MARKER_CONFIG[item.type];
  
  // Resolve Display Properties
  const displayLabel = item.type === MarkerType.CUSTOM && item.customLabel 
    ? item.customLabel 
    : config.label;
    
  const displayIcon = item.type === MarkerType.CUSTOM && item.customIcon 
    ? AVAILABLE_ICONS[item.customIcon] 
    : config.icon;

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, item.id)}
      onClick={(e) => {
        e.stopPropagation();
        onClick(item.id);
      }}
      className={`absolute transform -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-all duration-300
        ${isSelected ? 'z-50 scale-110' : 'z-10 hover:scale-110 active:scale-95'}
        ${isDimmed ? 'opacity-20 grayscale blur-[1px]' : 'opacity-100'}
      `}
      style={{ left: `${item.x}%`, top: `${item.y}%` }}
    >
      <div 
        className={`relative flex items-center justify-center w-10 h-10 rounded-full shadow-lg border-2 
          ${isSelected ? 'border-yellow-400' : 'border-white'} 
          ${config.color} text-white`}
      >
        {displayIcon}
        {item.severity === 'high' && item.status === 'open' && !isDimmed && (
           <span className="absolute -top-1 -right-1 flex h-3 w-3">
             <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
             <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
           </span>
        )}
      </div>
      
      {/* Tooltip on hover (only show if not dimmed) */}
      {!isDimmed && (
        <div className="absolute top-full left-1/2 transform -translate-x-1/2 mt-1 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 pointer-events-none whitespace-nowrap z-50 shadow-md">
          {displayLabel}
        </div>
      )}
    </div>
  );
};

export default Marker;
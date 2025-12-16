import React, { useState, useRef, useEffect, useMemo } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { FloorPlanData, MarkerItem, MarkerType } from './types';
import { MARKER_CONFIG, AVAILABLE_ICONS } from './constants';
import Marker from './components/Marker';
import ReportModal from './components/ReportModal';
import { generateFacilityReport } from './services/geminiService';

const STORAGE_KEY = 'FACILITY_GUARD_DATA_V1';

const App: React.FC = () => {
  // State
  const [floorPlan, setFloorPlan] = useState<FloorPlanData | null>(null);
  const [markers, setMarkers] = useState<MarkerItem[]>([]);
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const [draggedItemType, setDraggedItemType] = useState<MarkerType | null>(null);
  const [draggedExistingId, setDraggedExistingId] = useState<string | null>(null);
  
  // Search State
  const [searchQuery, setSearchQuery] = useState('');
  
  // AI Report State
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [reportContent, setReportContent] = useState<string | null>(null);

  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const isLoaded = useRef(false);

  // --- Persistence Logic ---

  // Load from Storage on Mount
  useEffect(() => {
    const savedData = localStorage.getItem(STORAGE_KEY);
    if (savedData) {
      try {
        const parsed = JSON.parse(savedData);
        if (parsed.floorPlan) setFloorPlan(parsed.floorPlan);
        if (parsed.markers) setMarkers(parsed.markers);
      } catch (error) {
        console.error("Failed to load saved data", error);
      }
    }
    isLoaded.current = true;
  }, []);

  // Save to Storage on Change
  useEffect(() => {
    if (!isLoaded.current) return;
    
    const dataToSave = {
      floorPlan,
      markers
    };
    
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(dataToSave));
    } catch (error) {
      console.warn("Storage quota exceeded or error saving data", error);
    }
  }, [floorPlan, markers]);

  // --- Handlers ---

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const result = e.target?.result as string;
        const img = new Image();
        img.onload = () => {
          setFloorPlan({
            imageUrl: result, // Store as Base64 string for persistence
            name: file.name,
            width: img.width,
            height: img.height
          });
          setMarkers([]); // Clear markers on new map load
          setSearchQuery(''); // Reset search
        };
        img.src = result;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleClearData = () => {
    if (window.confirm('確定要清除所有紀錄與平面圖嗎？此操作無法復原。')) {
      setFloorPlan(null);
      setMarkers([]);
      setSelectedMarkerId(null);
      setSearchQuery('');
      localStorage.removeItem(STORAGE_KEY);
    }
  };

  const handleDragStartNew = (e: React.DragEvent, type: MarkerType) => {
    setDraggedItemType(type);
    setDraggedExistingId(null);
    e.dataTransfer.effectAllowed = "copy";
  };

  const handleDragStartExisting = (e: React.DragEvent, id: string) => {
    setDraggedExistingId(id);
    setDraggedItemType(null);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = draggedExistingId ? "move" : "copy";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (!mapContainerRef.current) return;

    const rect = mapContainerRef.current.getBoundingClientRect();
    const xClient = e.clientX;
    const yClient = e.clientY;

    // Calculate relative percentage coordinates
    const xRel = ((xClient - rect.left) / rect.width) * 100;
    const yRel = ((yClient - rect.top) / rect.height) * 100;

    // Clamp values between 0 and 100
    const x = Math.min(Math.max(xRel, 0), 100);
    const y = Math.min(Math.max(yRel, 0), 100);

    if (draggedExistingId) {
      // Move existing marker
      setMarkers(prev => prev.map(m => 
        m.id === draggedExistingId ? { ...m, x, y } : m
      ));
      setSelectedMarkerId(draggedExistingId);
    } else if (draggedItemType) {
      // Create new marker
      const newMarker: MarkerItem = {
        id: uuidv4(),
        type: draggedItemType,
        x,
        y,
        timestamp: Date.now(),
        description: '',
        severity: 'low',
        status: 'open',
        // Initialize custom fields if type is custom
        customLabel: draggedItemType === MarkerType.CUSTOM ? '自定義組件' : undefined,
        customIcon: draggedItemType === MarkerType.CUSTOM ? 'DEFAULT' : undefined,
      };
      setMarkers(prev => [...prev, newMarker]);
      setSelectedMarkerId(newMarker.id);
    }
    
    // Reset drag state
    setDraggedItemType(null);
    setDraggedExistingId(null);
  };

  const handleMarkerUpdate = (id: string, updates: Partial<MarkerItem>) => {
    setMarkers(prev => prev.map(m => m.id === id ? { ...m, ...updates } : m));
  };

  const handleDeleteMarker = (id: string) => {
    setMarkers(prev => prev.filter(m => m.id !== id));
    if (selectedMarkerId === id) setSelectedMarkerId(null);
  };

  const handleGenerateReport = async () => {
    if (markers.length === 0) return;

    setIsReportModalOpen(true);
    setIsGeneratingReport(true);
    setReportContent(null);
    
    try {
      const report = await generateFacilityReport(markers, floorPlan?.name || "Unknown Floor Plan");
      setReportContent(report || "No analysis returned.");
    } catch (err) {
      setReportContent("Error generating report. Please check API key and try again.");
    } finally {
      setIsGeneratingReport(false);
    }
  };
  
  // --- Export Function (Read-Only Interactive Snapshot) ---
  const handleExportWebpage = () => {
    if (!floorPlan) return;

    const data = {
      floorPlan,
      markers,
      generatedAt: new Date().toLocaleString()
    };

    // We define the HTML structure manually to ensure a stable, read-only view.
    // This avoids the complexity of bundling the editor logic.
    const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>FacilityGuard Report - ${floorPlan.name}</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://unpkg.com/react@18/umd/react.production.min.js" crossorigin></script>
  <script src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js" crossorigin></script>
  <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
  <style>
    body { margin: 0; overflow: hidden; background: #f3f4f6; font-family: sans-serif; }
    ::-webkit-scrollbar { width: 8px; height: 8px; }
    ::-webkit-scrollbar-track { background: #f1f1f1; }
    ::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
    .marker-anim { animation: ping 1s cubic-bezier(0, 0, 0.2, 1) infinite; }
    @keyframes ping { 75%, 100% { transform: scale(2); opacity: 0; } }
  </style>
</head>
<body>
  <div id="root"></div>

  <script type="text/babel">
    const { useState, useMemo } = React;
    const DATA = ${JSON.stringify(data)};

    // Simplified Icon Set for Export
    const IconPaths = {
      DEFAULT: "M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z",
      AC: "M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636",
      WATER: "M12 2.25c-5.385 5.965-9.635 11.348-9.635 15.877 0 4.07 3.815 6.623 7.828 6.623 2.055 0 3.996-1.125 5.093-2.735 1.488 1.626 4.301 1.532 5.068-1.52 1.354-5.438-2.618-12.712-8.354-18.245z",
      PEST: "M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z",
      FIRE: "M15.362 5.214A8.252 8.252 0 0112 21 8.25 8.25 0 016.038 7.047 8.287 8.287 0 009 9.601a8.983 8.983 0 013.361-6.867 8.21 8.21 0 003 2.48z",
      WARNING: "M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z",
      INFO: "M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z",
      CHECK: "M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
      CAMERA: "M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z",
      TOOL: "M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75",
      QUESTION: "M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9 5.25h.008v.008H12v-.008z",
      EXIT: "M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75"
    };

    const MarkerTypeConfig = {
      'AIR_CONDITIONER': { label: '空調設備', color: 'bg-blue-500', iconPath: IconPaths.AC },
      'DEHUMIDIFIER': { label: '除濕機', color: 'bg-cyan-500', iconPath: IconPaths.WATER }, // Reusing waterish icon
      'WATER_LEAK': { label: '漏水點', color: 'bg-indigo-600', iconPath: IconPaths.WATER },
      'PEST_CONTROL': { label: '鼠患/蟲害', color: 'bg-orange-600', iconPath: IconPaths.PEST },
      'FIRE_HAZARD': { label: '火災隱患', color: 'bg-red-600', iconPath: IconPaths.FIRE },
      'CUSTOM': { label: '自定義', color: 'bg-purple-600', iconPath: IconPaths.DEFAULT }
    };

    const App = () => {
      const [selectedId, setSelectedId] = useState(null);
      const { floorPlan, markers, generatedAt } = DATA;

      const selectedMarker = useMemo(() => markers.find(m => m.id === selectedId), [selectedId]);

      return (
        <div className="flex h-screen overflow-hidden">
           {/* LEFT MAP */}
           <div className="flex-1 bg-gray-200 relative overflow-hidden flex flex-col">
             <div className="bg-white p-4 shadow z-10 flex justify-between items-center">
                <h1 className="font-bold text-gray-700">FacilityGuard Snapshot - {floorPlan.name}</h1>
                <span className="text-sm text-gray-500">{generatedAt}</span>
             </div>
             <div className="flex-1 overflow-auto flex items-center justify-center p-8" onClick={() => setSelectedId(null)}>
                <div className="relative shadow-2xl bg-white" style={{
                   width: '100%', maxWidth: '1200px', height: '100%', maxHeight: '800px',
                   backgroundImage: 'url(' + floorPlan.imageUrl + ')',
                   backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: 'center'
                }}>
                   {markers.map(m => {
                     const config = MarkerTypeConfig[m.type];
                     const isSelected = m.id === selectedId;
                     let path = config.iconPath;
                     if (m.type === 'CUSTOM' && m.customIcon && IconPaths[m.customIcon]) {
                        path = IconPaths[m.customIcon];
                     }
                     
                     return (
                       <div key={m.id}
                            onClick={(e) => { e.stopPropagation(); setSelectedId(m.id); }}
                            className={\`absolute transform -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-transform duration-200 \${isSelected ? 'z-50 scale-125' : 'z-10 hover:scale-110'}\`}
                            style={{ left: m.x + '%', top: m.y + '%' }}>
                          <div className={\`w-10 h-10 rounded-full flex items-center justify-center text-white shadow-md border-2 \${isSelected ? 'border-yellow-400' : 'border-white'} \${config.color}\`}>
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                                <path strokeLinecap="round" strokeLinejoin="round" d={path} />
                              </svg>
                              {m.severity === 'high' && m.status === 'open' && (
                                <span className="absolute -top-1 -right-1 flex h-3 w-3">
                                   <span className="marker-anim absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                                   <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                                </span>
                              )}
                          </div>
                       </div>
                     );
                   })}
                </div>
             </div>
           </div>
           
           {/* RIGHT SIDEBAR */}
           <div className="w-96 bg-white shadow-xl flex flex-col border-l border-gray-200">
             <div className="p-6 border-b bg-gray-50">
               <h2 className="font-bold text-gray-800">Incident Details</h2>
               <p className="text-xs text-gray-500 mt-1">Total Markers: {markers.length}</p>
             </div>
             <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
               {selectedMarker ? (
                 <div className="bg-white p-6 rounded-lg shadow border border-gray-100 space-y-4">
                    <div className="flex items-center gap-3 mb-2">
                       <div className={\`w-3 h-3 rounded-full \${MarkerTypeConfig[selectedMarker.type].color}\`}></div>
                       <h3 className="font-bold text-lg">{selectedMarker.type === 'CUSTOM' && selectedMarker.customLabel ? selectedMarker.customLabel : MarkerTypeConfig[selectedMarker.type].label}</h3>
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                       <div><span className="block text-gray-400 text-xs">Severity</span><span className="capitalize">{selectedMarker.severity}</span></div>
                       <div><span className="block text-gray-400 text-xs">Status</span><span className="capitalize">{selectedMarker.status}</span></div>
                    </div>
                    <div>
                       <span className="block text-gray-400 text-xs mb-1">Description</span>
                       <p className="text-gray-700 bg-gray-50 p-3 rounded text-sm">{selectedMarker.description || "No description provided."}</p>
                    </div>
                    <div className="pt-4 border-t text-xs text-gray-400">
                       Time: {new Date(selectedMarker.timestamp).toLocaleString()}
                    </div>
                 </div>
               ) : (
                 <div className="text-center text-gray-400 py-10">
                    <p>Select a marker on the map to view details.</p>
                    <div className="mt-8 space-y-2 text-left">
                       <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Overview</p>
                       {markers.map(m => (
                         <div key={m.id} onClick={() => setSelectedId(m.id)} className="p-2 bg-white rounded border border-gray-100 hover:border-blue-300 cursor-pointer flex items-center gap-2">
                            <div className={\`w-2 h-2 rounded-full \${MarkerTypeConfig[m.type].color}\`}></div>
                            <span className="text-sm truncate flex-1">{m.type === 'CUSTOM' && m.customLabel ? m.customLabel : MarkerTypeConfig[m.type].label}</span>
                            <span className={\`text-[10px] px-1 rounded \${m.status==='open'?'bg-red-100 text-red-600':'bg-green-100 text-green-600'}\`}>{m.status}</span>
                         </div>
                       ))}
                    </div>
                 </div>
               )}
             </div>
           </div>
        </div>
      );
    };

    const root = ReactDOM.createRoot(document.getElementById('root'));
    root.render(<App />);
  </script>
</body>
</html>`;
    if (floorPlan) {
      const blob = new Blob([htmlContent], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `FacilityGuard_${floorPlan.name.split('.')[0]}_Report.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  const selectedMarker = markers.find(m => m.id === selectedMarkerId);

  // Search Logic
  const processedMarkers = useMemo(() => {
    if (!searchQuery.trim()) {
      return markers.map(m => ({ ...m, isMatch: true }));
    }
    const query = searchQuery.toLowerCase();
    return markers.map(m => {
      const config = MARKER_CONFIG[m.type];
      const severityMap: Record<string, string> = { low: '輕微', medium: '中等', high: '嚴重' };
      const statusMap: Record<string, string> = { open: '未解決', resolved: '已解決' };
      
      const label = m.type === MarkerType.CUSTOM && m.customLabel ? m.customLabel : config.label;
      
      const isMatch = 
        label.toLowerCase().includes(query) ||
        (m.description || '').toLowerCase().includes(query) ||
        severityMap[m.severity].includes(query) ||
        statusMap[m.status].includes(query);
        
      return { ...m, isMatch };
    });
  }, [markers, searchQuery]);

  const matchCount = processedMarkers.filter(m => m.isMatch).length;

  return (
    <div className="flex h-screen bg-gray-100 text-gray-800 font-sans overflow-hidden">
      
      {/* --- LEFT SIDE: Floor Plan Area --- */}
      <div className="flex-1 flex flex-col relative bg-gray-200 overflow-hidden">
        <header className="bg-white p-4 shadow-sm flex justify-between items-center z-20">
          <div className="flex items-center gap-4">
             <h1 className="text-xl font-bold text-gray-700 tracking-tight">FacilityGuard Map</h1>
             {floorPlan && (
               <span className="text-sm bg-gray-100 px-3 py-1 rounded-full text-gray-600 truncate max-w-[200px]">
                 {floorPlan.name}
               </span>
             )}
          </div>
          <div className="flex gap-2">
            <input 
              type="file" 
              accept="image/*" 
              className="hidden" 
              ref={fileInputRef} 
              onChange={handleFileUpload}
            />
            {floorPlan && (
              <>
              <button 
                onClick={handleClearData}
                className="flex items-center gap-2 px-3 py-2 text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors text-sm font-medium"
                title="清除所有資料"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                </svg>
              </button>
              <button
                onClick={handleExportWebpage}
                className="flex items-center gap-2 px-3 py-2 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors text-sm font-medium"
                title="另存網頁 (匯出唯讀報告)"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                </svg>
                另存網頁
              </button>
              </>
            )}
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg shadow hover:bg-indigo-700 transition-all active:scale-95"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
              {floorPlan ? '更換平面圖' : '導入平面圖'}
            </button>
            <button
               onClick={handleGenerateReport}
               disabled={markers.length === 0}
               className={`flex items-center gap-2 px-4 py-2 rounded-lg shadow transition-all active:scale-95 ${markers.length === 0 ? 'bg-gray-300 cursor-not-allowed text-gray-500' : 'bg-emerald-600 text-white hover:bg-emerald-700'}`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
              </svg>
              AI 分析報告
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-8 flex items-center justify-center relative">
          {floorPlan ? (
            <div 
              ref={mapContainerRef}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              onClick={() => setSelectedMarkerId(null)}
              className="relative shadow-2xl bg-white select-none transition-all duration-300"
              style={{ 
                backgroundImage: `url(${floorPlan.imageUrl})`,
                backgroundSize: 'contain',
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'center',
                width: '100%',
                height: '100%',
                maxWidth: '1200px',
                maxHeight: '800px',
              }}
            >
              {processedMarkers.map(marker => (
                <Marker 
                  key={marker.id}
                  item={marker}
                  isSelected={selectedMarkerId === marker.id}
                  isDimmed={!marker.isMatch}
                  onClick={setSelectedMarkerId}
                  onDragStart={handleDragStartExisting}
                />
              ))}
              
              {/* Overlay instructions if empty */}
              {markers.length === 0 && (
                <div className="absolute top-4 left-4 bg-white/90 p-4 rounded shadow-lg max-w-xs pointer-events-none">
                  <p className="text-gray-600 font-medium">✨ 從右側拖曳組件到此區域</p>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center p-12 border-4 border-dashed border-gray-300 rounded-3xl bg-gray-50 text-gray-400">
               <svg xmlns="http://www.w3.org/2000/svg" className="h-24 w-24 mx-auto mb-4 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
               </svg>
               <p className="text-xl font-medium">請導入平面圖以開始作業</p>
               <p className="text-sm mt-2 text-gray-400">系統會自動儲存您的編輯進度</p>
               <button onClick={() => fileInputRef.current?.click()} className="mt-4 text-indigo-600 hover:underline">
                 點擊選擇文件
               </button>
            </div>
          )}
        </div>
      </div>

      {/* --- RIGHT SIDE: Sidebar (Tools & Editor) --- */}
      <div className="w-96 bg-white shadow-xl z-30 flex flex-col border-l border-gray-200">
        
        {/* Search Bar */}
        <div className="p-4 bg-white border-b border-gray-100">
          <div className="relative">
             <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
               <svg className="h-5 w-5 text-gray-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
               </svg>
             </div>
             <input
               type="text"
               value={searchQuery}
               onChange={(e) => setSearchQuery(e.target.value)}
               placeholder="搜尋組件、事件描述..."
               className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg leading-5 bg-gray-50 placeholder-gray-400 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 sm:text-sm transition-colors"
             />
             {searchQuery && (
               <button 
                 onClick={() => setSearchQuery('')}
                 className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600"
               >
                 <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                 </svg>
               </button>
             )}
          </div>
          {searchQuery && (
             <div className="mt-2 text-xs text-indigo-600 font-medium px-1 flex justify-between">
                <span>搜尋結果: {matchCount} 筆</span>
                {matchCount === 0 && <span className="text-red-500">查無資料</span>}
             </div>
          )}
        </div>

        {/* Top: Draggable Tools */}
        <div className="p-6 bg-gray-50 border-b border-gray-200">
          <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-4">組件庫 (可拖曳)</h2>
          <div className="grid grid-cols-3 gap-2">
            {Object.entries(MARKER_CONFIG).map(([type, config]) => (
              <div
                key={type}
                draggable
                onDragStart={(e) => handleDragStartNew(e, type as MarkerType)}
                className={`flex flex-col items-center justify-center p-2 rounded-lg border border-gray-200 bg-white cursor-grab hover:shadow-md hover:border-${config.color.replace('bg-', '')} transition-all active:cursor-grabbing text-center`}
              >
                <div className={`p-1.5 rounded-full ${config.color} text-white mb-1 scale-90`}>
                   {config.icon}
                </div>
                <span className="text-[10px] font-medium text-gray-700 leading-tight">{config.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom: Editor Panel */}
        <div className="flex-1 flex flex-col overflow-hidden bg-gray-50">
           {selectedMarker ? (
             <div className="flex-1 overflow-y-auto p-6 bg-white">
                <div className="flex justify-between items-start mb-6">
                  <div>
                    <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                       {/* Display dynamic icon if custom */}
                       {selectedMarker.type === MarkerType.CUSTOM && selectedMarker.customIcon 
                         ? <div className="text-purple-600">{AVAILABLE_ICONS[selectedMarker.customIcon]}</div>
                         : MARKER_CONFIG[selectedMarker.type].icon
                       }
                       {selectedMarker.type === MarkerType.CUSTOM && selectedMarker.customLabel 
                         ? selectedMarker.customLabel
                         : MARKER_CONFIG[selectedMarker.type].label
                       }
                    </h2>
                    <p className="text-xs text-gray-400 mt-1">ID: {selectedMarker.id.slice(0, 8)}</p>
                  </div>
                  <button 
                    onClick={() => handleDeleteMarker(selectedMarker.id)}
                    className="text-red-500 hover:bg-red-50 p-2 rounded-lg transition-colors"
                    title="刪除紀錄"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>

                <div className="space-y-6">
                   {/* Custom Marker Fields */}
                   {selectedMarker.type === MarkerType.CUSTOM && (
                     <div className="p-4 bg-purple-50 rounded-lg border border-purple-100 space-y-4">
                       <div>
                         <label className="block text-xs font-bold text-purple-700 uppercase tracking-wider mb-2">自定義名稱</label>
                         <input
                           type="text"
                           value={selectedMarker.customLabel || ''}
                           onChange={(e) => handleMarkerUpdate(selectedMarker.id, { customLabel: e.target.value })}
                           className="w-full rounded-md border-purple-200 shadow-sm focus:border-purple-500 focus:ring-purple-500 py-2 px-3 bg-white border text-sm"
                           placeholder="輸入組件名稱"
                         />
                       </div>
                       <div>
                         <label className="block text-xs font-bold text-purple-700 uppercase tracking-wider mb-2">選擇圖示</label>
                         <div className="grid grid-cols-4 gap-2">
                           {Object.entries(AVAILABLE_ICONS).map(([key, icon]) => (
                             <button
                               key={key}
                               onClick={() => handleMarkerUpdate(selectedMarker.id, { customIcon: key })}
                               className={`p-2 rounded flex items-center justify-center border transition-colors ${selectedMarker.customIcon === key 
                                 ? 'bg-purple-600 text-white border-purple-600 shadow-inner' 
                                 : 'bg-white text-gray-600 border-gray-200 hover:bg-purple-100'}`}
                               title={key}
                             >
                               {icon}
                             </button>
                           ))}
                         </div>
                       </div>
                     </div>
                   )}

                   <div>
                     <label className="block text-sm font-medium text-gray-700 mb-2">嚴重程度</label>
                     <div className="flex gap-2">
                       {(['low', 'medium', 'high'] as const).map(level => (
                         <button
                           key={level}
                           onClick={() => handleMarkerUpdate(selectedMarker.id, { severity: level })}
                           className={`flex-1 py-2 text-sm rounded-md border capitalize ${selectedMarker.severity === level 
                             ? (level === 'high' ? 'bg-red-100 border-red-500 text-red-700' : level === 'medium' ? 'bg-yellow-100 border-yellow-500 text-yellow-700' : 'bg-green-100 border-green-500 text-green-700')
                             : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                           }`}
                         >
                           {level === 'low' ? '輕微' : level === 'medium' ? '中等' : '嚴重'}
                         </button>
                       ))}
                     </div>
                   </div>

                   <div>
                     <label className="block text-sm font-medium text-gray-700 mb-2">狀態</label>
                     <select
                       value={selectedMarker.status}
                       onChange={(e) => handleMarkerUpdate(selectedMarker.id, { status: e.target.value as 'open' | 'resolved' })}
                       className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-2 px-3 bg-white border"
                     >
                       <option value="open">未解決 (Open)</option>
                       <option value="resolved">已解決 (Resolved)</option>
                     </select>
                   </div>

                   <div>
                     <label className="block text-sm font-medium text-gray-700 mb-2">事件描述 / 備註</label>
                     <textarea
                       rows={5}
                       value={selectedMarker.description}
                       onChange={(e) => handleMarkerUpdate(selectedMarker.id, { description: e.target.value })}
                       className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 bg-white border resize-none text-sm"
                       placeholder="請輸入詳細情況..."
                     />
                   </div>

                   <div className="text-xs text-gray-400 pt-4 border-t">
                      最後更新: {new Date(selectedMarker.timestamp).toLocaleString()}
                   </div>
                </div>
             </div>
           ) : (
             <div className="flex-1 flex flex-col items-center justify-center text-gray-400 p-8 text-center bg-white">
               <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16 mb-4 text-gray-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" />
               </svg>
               <p>點擊平面圖上的組件<br/>以編輯詳細資訊</p>
               
               {markers.length > 0 && (
                 <div className="mt-8 w-full border-t border-gray-100 pt-4">
                    <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3 text-left">
                       {searchQuery ? '搜尋結果列表' : '最近紀錄'}
                    </h3>
                    <ul className="space-y-2 overflow-y-auto max-h-[200px]">
                      {(searchQuery ? processedMarkers.filter(m => m.isMatch) : markers.slice(-5).reverse()).map(m => {
                         const displayLabel = m.type === MarkerType.CUSTOM && m.customLabel ? m.customLabel : MARKER_CONFIG[m.type].label;
                         return (
                        <li key={m.id} 
                            onClick={() => setSelectedMarkerId(m.id)}
                            className="text-left text-sm p-2 hover:bg-gray-50 rounded cursor-pointer border border-transparent hover:border-gray-200 flex items-center gap-2 group transition-colors">
                           <div className={`w-2 h-2 rounded-full ${MARKER_CONFIG[m.type].color}`}></div>
                           <div className="flex-1 min-w-0">
                             <div className="truncate font-medium text-gray-700">{displayLabel}</div>
                             {m.description && <div className="truncate text-xs text-gray-400">{m.description}</div>}
                           </div>
                           <span className={`text-xs px-1.5 py-0.5 rounded flex-shrink-0 ${m.status === 'open' ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>
                             {m.status === 'open' ? '未' : '已'}
                           </span>
                        </li>
                      )})}
                    </ul>
                 </div>
               )}
             </div>
           )}
        </div>
      </div>

      <ReportModal 
        isOpen={isReportModalOpen} 
        onClose={() => setIsReportModalOpen(false)}
        loading={isGeneratingReport}
        report={reportContent}
        markers={markers}
      />
    </div>
  );
};

export default App;
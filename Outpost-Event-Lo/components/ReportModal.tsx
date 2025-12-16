import React from 'react';
import ReactMarkdown from 'react-markdown';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { MarkerItem, MarkerType } from '../types';
import { MARKER_CONFIG } from '../constants';

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  loading: boolean;
  report: string | null;
  markers: MarkerItem[];
}

const ReportModal: React.FC<ReportModalProps> = ({ isOpen, onClose, loading, report, markers }) => {
  if (!isOpen) return null;

  // Prepare data for chart
  const dataMap = markers.reduce((acc, curr) => {
    const label = MARKER_CONFIG[curr.type].label;
    acc[label] = (acc[label] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const chartData = Object.entries(dataMap).map(([name, value]) => ({ name, value }));
  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100] p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
          <h2 className="text-2xl font-bold text-gray-800">設施分析報告 (AI Analysis)</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        <div className="p-6 overflow-y-auto flex-1 bg-white">
          {loading ? (
             <div className="flex flex-col items-center justify-center h-64 space-y-4">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
                <p className="text-gray-500 animate-pulse">Gemini 正在分析平面圖數據...</p>
             </div>
          ) : report ? (
            <div className="flex flex-col md:flex-row gap-8">
               <div className="w-full md:w-1/3 min-h-[300px] border rounded-lg p-4 bg-gray-50">
                  <h3 className="text-lg font-semibold text-center mb-4 text-gray-700">事件分佈</h3>
                  <ResponsiveContainer width="100%" height={250}>
                    <PieChart>
                      <Pie
                        data={chartData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        fill="#8884d8"
                        paddingAngle={5}
                        dataKey="value"
                      >
                        {chartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend verticalAlign="bottom" height={36}/>
                    </PieChart>
                  </ResponsiveContainer>
               </div>
               
               <div className="w-full md:w-2/3 prose prose-indigo max-w-none">
                 <ReactMarkdown>{report}</ReactMarkdown>
               </div>
            </div>
          ) : (
            <div className="text-center text-gray-500 py-12">
              無法生成報告
            </div>
          )}
        </div>
        
        <div className="p-4 border-t bg-gray-50 flex justify-end">
          <button 
            onClick={onClose}
            className="px-6 py-2 bg-gray-800 text-white rounded-lg hover:bg-gray-700 transition-colors"
          >
            關閉
          </button>
        </div>
      </div>
    </div>
  );
};

export default ReportModal;
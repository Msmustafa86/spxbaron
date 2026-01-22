import React from 'react';
import { Bot, Sparkles } from 'lucide-react';

interface Props {
  text: string;
  loading: boolean;
}

export const BenOlsam: React.FC<Props> = ({ text, loading }) => {
  return (
    <div className="w-full bg-slate-850 rounded-xl p-5 border border-slate-700 mt-4 relative overflow-hidden group">
      {/* Header */}
      <div className="flex items-center gap-2 mb-3 text-emerald-450">
        <Bot size={20} />
        <h3 className="font-bold text-sm uppercase tracking-wide">Ben Olsam...</h3>
        <Sparkles size={14} className="opacity-50 animate-pulse" />
      </div>

      {/* Content */}
      <div className="relative z-10">
        {loading ? (
          <div className="animate-pulse flex space-x-4">
            <div className="flex-1 space-y-2 py-1">
              <div className="h-2 bg-slate-700 rounded col-span-3"></div>
              <div className="h-2 bg-slate-700 rounded col-span-2"></div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-300 leading-relaxed font-mono whitespace-pre-wrap">
            "{text}"
          </p>
        )}
      </div>

      {/* Decorative gradient */}
      <div className="absolute top-0 right-0 w-64 h-full bg-gradient-to-l from-slate-800 to-transparent opacity-20 pointer-events-none"></div>
    </div>
  );
};

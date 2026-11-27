import React, { useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface InfoHintProps {
  text: string;
  align?: 'left' | 'right' | 'center';
}

export const InfoHint: React.FC<InfoHintProps> = ({ text, align = 'center' }) => {
  const [open, setOpen] = useState(false);

  const alignClass =
    align === 'left'
      ? 'left-0'
      : align === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <span
      className="relative inline-flex items-center align-middle ml-1"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        aria-label={text}
        className="text-slate-400 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-[#2563EB] rounded-full cursor-pointer transition-colors"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {open && (
        <span
          role="tooltip"
          className={`absolute bottom-full mb-2 ${alignClass} z-50 w-64 px-3 py-2 text-[11px] font-sans font-normal leading-relaxed text-slate-100 bg-slate-900 rounded-md shadow-md pointer-events-none whitespace-normal text-left`}
        >
          {text}
        </span>
      )}
    </span>
  );
};

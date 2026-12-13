import React from 'react';
import {AlertCircle} from './icons';

interface InlineFormErrorProps {
  message: string;
  className?: string;
}

export const InlineFormError: React.FC<InlineFormErrorProps> = ({message, className = ''}) => {
  if (!message) return null;
  return (
    <div
      role="alert"
      data-form-error
      className={`flex items-start gap-2 rounded-xl border border-[#DC4C4C]/30 dark:border-[#FB7185]/30 bg-[#FEF2F2] dark:bg-[#351822] px-3.5 py-2.5 text-xs font-medium text-[#A62938] dark:text-[#FDA4AF] ${className}`}
    >
      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#DC4C4C] dark:text-[#FB7185]" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
};

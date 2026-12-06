import React from 'react';
import {SheetModal} from './SheetModal';

export interface BottomSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Reusable mobile-first bottom sheet (with swipe-down-to-dismiss handle + scroll-safe
 * pull-to-dismiss at scrollTop === 0) that adapts cleanly into a centered modal on desktop.
 */
export const BottomSheet: React.FC<BottomSheetProps> = (props) => <SheetModal {...props} />;

import { useState } from 'react';
import ConfirmDialog from '../components/ui/ConfirmDialog';

let resolveCallback;

export const useConfirmDialog = () => {
  const [dialogState, setDialogState] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Confirm',
    cancelText: 'Cancel',
    confirmButtonColor: 'bg-rose-600',
    confirmButtonHoverColor: 'hover:bg-rose-700'
  });

  const confirm = ({ title, message, confirmText, cancelText, confirmButtonColor, confirmButtonHoverColor }) => {
    setDialogState({
      isOpen: true,
      title: title || 'Confirm Action',
      message: message || 'Are you sure?',
      confirmText: confirmText || 'Confirm',
      cancelText: cancelText || 'Cancel',
      confirmButtonColor: confirmButtonColor || 'bg-rose-600',
      confirmButtonHoverColor: confirmButtonHoverColor || 'hover:bg-rose-700'
    });

    return new Promise((resolve) => {
      resolveCallback = resolve;
    });
  };

  const handleClose = (result) => {
    setDialogState((prev) => ({ ...prev, isOpen: false }));
    if (resolveCallback) {
      resolveCallback(result);
      resolveCallback = null;
    }
  };

  const ConfirmDialogComponent = () => (
    <ConfirmDialog
      isOpen={dialogState.isOpen}
      onClose={handleClose}
      title={dialogState.title}
      message={dialogState.message}
      confirmText={dialogState.confirmText}
      cancelText={dialogState.cancelText}
      confirmButtonColor={dialogState.confirmButtonColor}
      confirmButtonHoverColor={dialogState.confirmButtonHoverColor}
    />
  );

  return { confirm, ConfirmDialogComponent };
};

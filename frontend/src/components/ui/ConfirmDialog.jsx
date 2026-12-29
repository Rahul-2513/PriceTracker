const ConfirmDialog = ({
  isOpen,
  onClose,
  title,
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  confirmButtonColor = "bg-rose-600",
  confirmButtonHoverColor = "hover:bg-rose-700"
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-zinc-950/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl border border-zinc-200 max-w-md w-full shadow-2xl animate-dialog-enter overflow-hidden">
        <div className="p-6">
          <h2 className="text-lg font-semibold text-zinc-900 mb-2">{title}</h2>
          <p className="text-sm text-zinc-600 leading-relaxed mb-6">{message}</p>

          <div className="flex justify-end gap-2.5">
            <button
              onClick={() => onClose(false)}
              className="px-4 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-medium text-zinc-700 transition-colors cursor-pointer"
            >
              {cancelText}
            </button>
            <button
              onClick={() => onClose(true)}
              className={`px-4 py-2 rounded-lg ${confirmButtonColor} ${confirmButtonHoverColor} text-white text-sm font-medium transition-colors cursor-pointer`}
            >
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;

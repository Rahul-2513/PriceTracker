import toast from 'react-hot-toast';

const renderToast = ({ t, accentClass, icon, title, message }) => (
  <div
    className={`${
      t.visible ? 'animate-custom-enter' : 'animate-custom-leave'
    } max-w-sm w-full bg-white rounded-xl border border-zinc-200 shadow-lg shadow-zinc-200/60 pointer-events-auto flex items-start gap-3 p-3.5`}
  >
    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${accentClass}`}>
      {icon}
    </div>
    <div className="flex-1 min-w-0 pt-0.5">
      <p className="text-xs font-semibold text-zinc-900">{title}</p>
      <p className="mt-0.5 text-xs text-zinc-600 leading-relaxed">{message}</p>
    </div>
    <button
      onClick={() => toast.dismiss(t.id)}
      className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0"
      aria-label="Dismiss notification"
    >
      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
      </svg>
    </button>
  </div>
);

export const showSuccessToast = (message, duration = 4000) => {
  toast.custom(
    (t) =>
      renderToast({
        t,
        title: 'Success',
        message,
        accentClass: 'bg-emerald-50 text-emerald-600 border border-emerald-200/80',
        icon: (
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
          </svg>
        ),
      }),
    { duration }
  );
};

export const showErrorToast = (message, duration = 4000) => {
  toast.custom(
    (t) =>
      renderToast({
        t,
        title: 'Error',
        message,
        accentClass: 'bg-rose-50 text-rose-600 border border-rose-200/80',
        icon: (
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
          </svg>
        ),
      }),
    { duration }
  );
};

export const showWarningToast = (message, duration = 4000) => {
  toast.custom(
    (t) =>
      renderToast({
        t,
        title: 'Warning',
        message,
        accentClass: 'bg-amber-50 text-amber-600 border border-amber-200/80',
        icon: (
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m0 3.75h.008v.008H12v-.008ZM10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
          </svg>
        ),
      }),
    { duration }
  );
};

export const showInfoToast = (message, duration = 4000) => {
  toast.custom(
    (t) =>
      renderToast({
        t,
        title: 'Info',
        message,
        accentClass: 'bg-indigo-50 text-indigo-600 border border-indigo-200/80',
        icon: (
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z" />
          </svg>
        ),
      }),
    { duration }
  );
};

export const showCustomToast = (title, message, icon = null, duration = 4000) => {
  toast.custom(
    (t) =>
      renderToast({
        t,
        title,
        message,
        accentClass: 'bg-zinc-100 text-zinc-700 border border-zinc-200',
        icon,
      }),
    { duration }
  );
};

export const toastUtils = {
  success: showSuccessToast,
  error: showErrorToast,
  warning: showWarningToast,
  info: showInfoToast,
  custom: showCustomToast,
};

export default toastUtils;

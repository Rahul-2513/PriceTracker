import { Link } from "react-router-dom";

function ErrPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-50 px-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-zinc-200/80 shadow-xs p-8 text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-zinc-100 text-zinc-900 font-semibold text-sm mb-5">
          404
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950 mb-2">
          Page not found
        </h1>
        <p className="text-sm text-zinc-500 mb-6 leading-relaxed">
          The page you are looking for does not exist or has been moved.
        </p>
        <Link
          to="/"
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors"
        >
          Back to home
        </Link>
      </div>
    </div>
  );
}

export default ErrPage;

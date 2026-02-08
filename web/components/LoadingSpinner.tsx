export function LoadingSpinner() {
  return (
    <div className="flex items-center gap-2 text-textMuted text-sm">
      <div className="spinner" />
      <span>Loading...</span>
    </div>
  );
}

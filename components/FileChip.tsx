interface FileChipProps {
  files: { name: string; size: number }[];
}

export function FileChipBar({ files }: FileChipProps) {
  if (files.length === 0) return null;

  return (
    <div className="flex shrink-0 items-center gap-1 border-t border-faint bg-surface px-3.5 py-1.5">
      <span className="font-mono text-[8px] uppercase text-muted">Files</span>
      {files.map((f, i) => (
        <div
          key={i}
          className="rounded-sm border border-faint bg-bg px-1.5 py-0.5 font-mono text-[9px] text-secondary"
        >
          {f.name}
        </div>
      ))}
    </div>
  );
}

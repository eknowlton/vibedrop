export function VibeToolChip({ tool }: { tool: string }) {
  return (
    <span className="inline-flex items-center rounded-md border border-zinc-700/80 bg-zinc-800/80 px-2 py-0.5 text-xs font-medium text-zinc-300">
      {tool}
    </span>
  );
}

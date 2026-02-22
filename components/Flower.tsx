interface FlowerProps {
  size?: number;
}

export function Flower({ size = 14 }: FlowerProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 5 5"
      className="shrink-0 animate-breathe"
      style={{ imageRendering: "pixelated" }}
      aria-hidden="true"
    >
      <rect x={2} y={0} width={1} height={1} className="fill-accent" />
      <rect x={0} y={2} width={1} height={1} className="fill-accent" />
      <rect x={4} y={2} width={1} height={1} className="fill-accent" />
      <rect x={2} y={4} width={1} height={1} className="fill-accent" />
      <rect x={2} y={2} width={1} height={1} className="fill-ink" />
    </svg>
  );
}

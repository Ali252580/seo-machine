import { brandPaths } from "../../shared/brandMark";
export function BrandMark({
  size = 32,
  label,
}: {
  size?: number;
  label?: string;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="currentColor"
      className="sm-symbol"
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
    >
      {brandPaths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
export function Brand({ size = 30 }: { size?: number }) {
  return (
    <span className="sm-lockup" dir="ltr">
      <BrandMark size={size} />
      <span>
        <b>SEO</b> Machine
      </span>
    </span>
  );
}

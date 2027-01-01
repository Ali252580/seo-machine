import { useId } from "react";
import { brandPaths } from "../../shared/brandMark";
export function BrandMark({
  size = 32,
  label,
}: {
  size?: number;
  label?: string;
}) {
  const maskId = useId();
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
      <defs>
        <mask
          id={maskId}
          maskUnits="userSpaceOnUse"
          x="-2"
          y="-2"
          width="36"
          height="36"
        >
          <path
            className="sm-trace"
            d="M0 27.5H21a5.75 5.75 0 0 0 0-11.5H11A5.75 5.75 0 0 1 11 4.5H32"
            fill="none"
            stroke="white"
            strokeWidth="10.5"
            pathLength="100"
          />
        </mask>
      </defs>
      <g className="sm-ink" mask={`url(#${maskId})`}>
        {brandPaths.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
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

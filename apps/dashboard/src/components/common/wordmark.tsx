import { cn } from "@/lib/utils";

export function Wordmark({
  size = 24,
  showText = false,
  className,
  href = "https://openstatus.dev",
  target = "_blank",
  rel = "noreferrer",
  ...props
}: Omit<React.ComponentProps<"a">, "children"> & {
  size?: 24 | 32;
  showText?: boolean;
}) {
  return (
    <a
      href={href}
      target={target}
      rel={rel}
      className={cn("flex items-center gap-2", className)}
      {...props}
    >
      <span className="relative block" style={{ height: size, width: size }}>
        {/* the shape of `app/icon.svg`, in the colour of the chosen theme */}
        <svg
          viewBox="0 0 330 330"
          height={size}
          width={size}
          role="img"
          aria-label="openstatus"
          className="text-foreground"
        >
          <mask id="wordmark-slits">
            <circle cx="165" cy="165" r="165" fill="#fff" />
            <path d="M122 96h208v15H122zM0 219h208v15H0z" fill="#000" />
          </mask>
          <circle
            cx="165"
            cy="165"
            r="165"
            fill="currentColor"
            mask="url(#wordmark-slits)"
          />
        </svg>
      </span>
      {showText ? (
        <span
          className={cn(
            "font-cal text-foreground",
            size === 32 ? "text-base" : "text-sm",
          )}
        >
          openstatus
        </span>
      ) : null}
    </a>
  );
}

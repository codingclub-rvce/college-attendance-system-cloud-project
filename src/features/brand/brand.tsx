import Image from "next/image";
import "./brand.css";

/**
 * College emblem. Ships as dark-ink and light-ink PNGs; CSS switches between them based on the
 * active `.sx` theme without layout flash or client JavaScript.
 */
function ThemedImage({
  name,
  alt,
  width,
  height,
  className,
  priority = false,
}: {
  name: string;
  alt: string;
  width: number;
  height: number;
  className: string;
  priority?: boolean;
}) {
  return (
    <span className={`brand-img ${className}`}>
      <Image
        className="brand-ink-dark"
        src={`/brand/${name}-black.png`}
        alt={alt}
        width={width}
        height={height}
        priority={priority}
        unoptimized
      />
      <Image
        className="brand-ink-light"
        src={`/brand/${name}-white.png`}
        alt={alt}
        width={width}
        height={height}
        priority={priority}
        unoptimized
      />
    </span>
  );
}

/** Full RVCE emblem for the home page and sign-in card. */
export function CollegeEmblem({ priority = false }: { priority?: boolean }) {
  return (
    <ThemedImage
      name="rv-emblem"
      alt="RV College of Engineering"
      width={200}
      height={197}
      className="brand-college-hero"
      priority={priority}
    />
  );
}

/** Compact college mark for headers, scanner bars, and login cards. */
export function CollegeMark({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  return (
    <ThemedImage
      name="rv-emblem"
      alt=""
      width={200}
      height={197}
      className={`brand-college-mark brand-college-mark-${size}`}
    />
  );
}

/** Footer credit line with the RV College of Engineering emblem. */
export function CollegeCredit() {
  return (
    <p className="brand-college">
      <ThemedImage
        name="rv-emblem"
        alt=""
        width={200}
        height={197}
        className="brand-college-emblem"
      />
      <span>RV College of Engineering</span>
    </p>
  );
}

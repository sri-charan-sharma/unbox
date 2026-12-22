export function UnboxLogo({ theme = "dark", size = 28, showWordmark = true }) {
  const strokeColor = theme === "light" ? "#111111" : "#FFFFFF";
  const textColor = theme === "light" ? "#111111" : "#FFFFFF";
  const accentColor = "#FF5024";

  return (
    <span
      className="unbox-logo-lockup"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: Math.round(size * 0.36),
        userSelect: "none",
      }}
    >
      <svg
        width={size}
        height={Math.round(size * 1.15)}
        viewBox="0 0 44 50"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Floating lifted lid */}
        <path
          d="M22 3L38 11.5L22 20L6 11.5L22 3Z"
          stroke={accentColor}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {/* Inner brand sphere */}
        <circle cx="22" cy="24" r="4.2" fill={accentColor} />
        {/* Open cube top rim */}
        <path
          d="M6 25L22 16.5L38 25L22 33.5L6 25Z"
          stroke={strokeColor}
          strokeWidth="2.3"
          strokeLinejoin="round"
        />
        {/* Cube lower walls */}
        <path
          d="M6 25V39.5L22 48L38 39.5V25"
          stroke={strokeColor}
          strokeWidth="2.3"
          strokeLinejoin="round"
        />
        {/* Front vertical spine */}
        <path
          d="M22 33.5V48"
          stroke={strokeColor}
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      </svg>
      {showWordmark && (
        <span
          style={{
            fontFamily: "var(--display, 'Plus Jakarta Sans', sans-serif)",
            fontWeight: 800,
            fontSize: Math.round(size * 0.72),
            letterSpacing: "-0.045em",
            lineHeight: 1,
            color: textColor,
          }}
        >
          unbox
        </span>
      )}
    </span>
  );
}

export function Badge({
  variant = "neutral",
  className = "",
  children,
}) {
  return (
    <span className={`ui-badge ui-badge-${variant} ${className}`.trim()}>
      {children}
    </span>
  );
}

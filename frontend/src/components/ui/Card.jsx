export function Card({ className = "", children, ...props }) {
  return (
    <div className={`ui-card ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}

export function StatCard({ label, value }) {
  return (
    <div className="ui-stat-card">
      <strong className="ui-stat-value">{value}</strong>
      <span className="ui-stat-label">{label}</span>
    </div>
  );
}

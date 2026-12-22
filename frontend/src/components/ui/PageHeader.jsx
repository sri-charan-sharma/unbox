export function PageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <header className="ui-page-header">
      <div className="ui-page-header-text">
        {eyebrow && <span className="ui-page-eyebrow">{eyebrow}</span>}
        <h2 className="ui-page-title">{title}</h2>
        {subtitle && <p className="ui-page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="ui-page-actions">{actions}</div>}
    </header>
  );
}

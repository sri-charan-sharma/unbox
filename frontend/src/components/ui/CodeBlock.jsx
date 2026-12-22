export function CodeBlock({ title, meta, code }) {
  return (
    <div className="ui-code-block">
      {(title || meta) && (
        <div className="ui-code-header">
          <strong className="ui-code-title">{title}</strong>
          {meta && <span className="ui-code-meta">{meta}</span>}
        </div>
      )}
      <pre className="ui-code-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}

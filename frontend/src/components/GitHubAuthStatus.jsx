import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";

export function GitHubAuthStatus({
  authenticated,
  user,
  loading,
  error,
  onConnect,
  onDisconnect,
}) {
  return (
    <section className="auth-panel" aria-label="GitHub Authentication">
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="auth-status-text">Checking GitHub session...</p>
      ) : authenticated && user ? (
        <div className="auth-connected">
          <div className="auth-user-row">
            <Badge variant="success">Connected</Badge>
            <strong className="auth-username">@{user.login}</strong>
          </div>
          {user.name && <span className="auth-fullname">{user.name}</span>}
          <Button variant="secondary" size="sm" onClick={onDisconnect}>
            Disconnect GitHub
          </Button>
        </div>
      ) : (
        <Button variant="primary" size="md" onClick={onConnect}>
          Connect GitHub
        </Button>
      )}
    </section>
  );
}

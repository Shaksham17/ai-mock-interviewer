import { ArrowRight, Info } from "lucide-react";
import { Link } from "react-router-dom";

export function PageHeader({ eyebrow, title, description, action }) {
  return (
    <div className="page-header">
      <div>
        {eyebrow && <div className="page-eyebrow">{eyebrow}</div>}
        <h1 className="page-title">{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {action && <div className="page-header-action">{action}</div>}
    </div>
  );
}

export function Button({
  children,
  to,
  variant = "primary",
  className = "",
  ...props
}) {
  const classes = `button button-${variant} ${className}`.trim();
  if (to) {
    return <Link className={classes} to={to} {...props}>{children}</Link>;
  }
  return <button className={classes} type="button" {...props}>{children}</button>;
}

export function Card({ children, className = "", ...props }) {
  return <section className={`card ${className}`.trim()} {...props}>{children}</section>;
}

export function CardHeading({ eyebrow, title, action }) {
  return (
    <div className="card-heading">
      <div>
        {eyebrow && <div className="card-eyebrow">{eyebrow}</div>}
        <h2 className="card-title">{title}</h2>
      </div>
      {action}
    </div>
  );
}

export function SampleNotice({ children }) {
  return (
    <div className="sample-notice">
      <Info size={15} />
      <span>{children}</span>
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="state-panel">
      <div className="state-icon"><Info size={19} /></div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function ErrorState({ title, description, action }) {
  return (
    <div className="state-panel state-error" role="alert">
      <div className="state-icon"><Info size={19} /></div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function TextLink({ children, to, ...props }) {
  return (
    <Link className="text-link" to={to} {...props}>
      {children}<ArrowRight size={14} />
    </Link>
  );
}

export function ScorePill({ score }) {
  if (score == null) return <span className="score-pending">—</span>;
  const tone = score >= 85 ? "score-strong" : score >= 75 ? "score-steady" : "score-grow";
  return <span className={`score-pill ${tone}`}>{score}</span>;
}

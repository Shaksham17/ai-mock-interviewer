import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { EmptyState } from "../components/ui.jsx";

export default function NotFoundPage() {
  return (
    <div className="content-page">
      <EmptyState
        title="We couldn’t find that page"
        description="The address may have changed, or this page may not be part of your workspace."
        action={
          <Link className="button button-secondary" to="/">
            <ArrowLeft size={15} /> Back to dashboard
          </Link>
        }
      />
    </div>
  );
}

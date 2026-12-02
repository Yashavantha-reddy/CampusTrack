import { useEffect } from "react";
import { useAuth } from "../../context/AuthContext";

export default function ToastNotification() {
  const { toast, clearToast } = useAuth();

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(clearToast, 4000);
    return () => clearTimeout(timer);
  }, [toast, clearToast]);

  if (!toast) return null;

  const variantMap = {
    success: "text-bg-success",
    danger: "text-bg-danger",
    warning: "text-bg-warning",
    info: "text-bg-dark",
  };

  return (
    <div
      className="position-fixed bottom-0 end-0 p-3"
      style={{ zIndex: 1080 }}
    >
      <div
        className={`toast show align-items-center border-0 shadow ${
          variantMap[toast.variant] || "text-bg-dark"
        }`}
        role="alert"
      >
        <div className="d-flex">
          <div className="toast-body fw-medium">{toast.message}</div>
          <button
            type="button"
            className="btn-close btn-close-white me-2 m-auto"
            aria-label="Close"
            onClick={clearToast}
          />
        </div>
      </div>
    </div>
  );
}

export function extractApiError(err, fallback = "An unexpected error occurred.") {
  const data = err?.response?.data;
  if (!data) return err?.message || fallback;
  if (typeof data === "string") return data;
  if (data.detail) return data.detail;

  const firstKey = Object.keys(data)[0];
  if (firstKey) {
    const val = data[firstKey];
    if (Array.isArray(val) && val.length > 0) {
      return `${firstKey === "non_field_errors" ? "" : `${firstKey}: `}${val[0]}`;
    }
    if (typeof val === "string") {
      return `${firstKey}: ${val}`;
    }
  }
  return fallback;
}

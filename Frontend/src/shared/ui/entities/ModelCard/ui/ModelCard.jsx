import { Check, Clock3, Maximize2, Ship, TriangleAlert } from "lucide-react";
import styles from "./ModelCard.module.scss";

const statuses = { success: "Completed", pending: "Processing", error: "Failed", cancelled: "Cancelled" };

export default function ModelCard({ job, onOpen }) {
  const { status, url, created_at, inference } = job;
  const count = inference?.detections?.length;
  const label = job.source_name || "Image " + job.prompt_id;
  const date = new Date(created_at).toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
  const StateIcon = status === "success" ? Check : status === "pending" ? Clock3 : TriangleAlert;
  return (
    <button type="button" className={styles.card} onClick={onOpen} aria-label={`Open ${label}`}>
      <div className={styles.preview}>
        {url && <img src={url} alt={label} loading="lazy" />}
        <span className={styles.badge} data-state={status}><StateIcon size={14} strokeWidth={2.4}/>{statuses[status]}</span>
        <span className={styles.expand}><Maximize2 size={18} /></span>
      </div>
      <div className={styles.caption}>
        <div><strong title={label}>{label}</strong><time dateTime={created_at}>{date}</time></div>
        {count != null && <span title="Detected vessels"><Ship size={17}/>{count}</span>}
      </div>
    </button>
  );
}

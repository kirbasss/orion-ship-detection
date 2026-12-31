import { useRef, useState } from "react";
import { Archive, CloudUpload, FolderOpen, X } from "lucide-react";
import Dialog from "@/shared/ui/Dialog";
import { prepareBatch, uploadImage } from "@/shared/lib/imageBatch";
import styles from "./ImageUploader.module.scss";

export default function ImageUploader({ onComplete }) {
  const input = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [batch, setBatch] = useState(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);
  const [busy, setBusy] = useState(false);

  async function select(files) {
    if (!files.length || busy) return;
    setBusy(true);
    setProgress(null);
    setError("");
    try {
      setBatch(await prepareBatch(Array.from(files)));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function upload() {
    if (busy) return;
    setBusy(true);
    const failures = batch.filter(item => item.error);
    const queue = batch.filter(item => !item.error);
    let sent = 0;
    setProgress({ done: 0, total: queue.length, failures: [] });
    for (const [index, item] of queue.entries()) {
      try {
        await uploadImage(await item.read());
        sent += 1;
      } catch (err) {
        failures.push({ name: item.name, error: err.message });
      }
      setProgress({ done: index + 1, total: queue.length, sent, failures });
    }
    setBatch(null);
    setBusy(false);
    if (sent) onComplete(sent);
  }

  const valid = batch?.filter(item => !item.error).length;
  return (
    <div>
      <input ref={input} type="file" hidden multiple accept=".jpg,.jpeg,.png,.webp,.zip" onChange={event => {
        select(Array.from(event.target.files));
        event.target.value = "";
      }} />
      <div
        className={styles.dropZone}
        data-dragging={dragging}
        onDragOver={event => { event.preventDefault(); setDragging(true); }}
        onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
        onDrop={event => { event.preventDefault(); setDragging(false); select(event.dataTransfer.files); }}
      >
        <div className={styles.icon}><CloudUpload size={32} /></div>
        <div className={styles.text}>
          <strong>Drop images or a ZIP archive here</strong>
          <span>JPG, PNG, WebP · 10 MB per image · Up to 100 files</span>
        </div>
        <button type="button" className="primary" onClick={() => input.current.click()} disabled={busy}>
          <FolderOpen size={21}/>{busy ? "Preparing…" : "Upload images"}
        </button>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {batch && (
        <Dialog title="Upload images" onClose={() => { if (!busy) setBatch(null); }}>
          <div className={styles.confirm}>
            <p><Archive size={19}/> {valid} of {batch.length} files ready for detection</p>
            <ul>{batch.map(({name, error}, i) => (
              <li key={i}><span>{name}</span>{error && <small>{error}</small>}</li>
            ))}</ul>
            {progress && <progress value={progress.done} max={progress.total} />}
            <button className="primary" disabled={busy || !valid} onClick={upload}>
              {busy ? `Uploading ${progress.done} / ${progress.total}` : `Upload ${valid} image${valid === 1 ? "" : "s"}`}
            </button>
          </div>
        </Dialog>
      )}
      {progress && !busy && <div className={styles.summary} role="status">
        {progress.sent} submitted for detection.
        {progress.failures.length > 0 && <details>
          <summary>{progress.failures.length} skipped or failed</summary>
          {progress.failures.map((item, i) => <div key={i}>{item.name} · {item.error}</div>)}
        </details>}
        <button aria-label="Dismiss upload summary" onClick={() => setProgress(null)}><X size={16}/></button>
      </div>}
    </div>
  );
}

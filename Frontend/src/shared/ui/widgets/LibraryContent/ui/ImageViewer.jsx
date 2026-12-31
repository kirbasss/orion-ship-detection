import { useEffect, useState } from "react";
import { Download, ScanLine } from "lucide-react";
import Dialog from "@/shared/ui/Dialog";
import styles from "./ImageViewer.module.scss";

const api = import.meta.env.VITE_API_BASE_URL ?? "";
const colors = ["#00efcf", "#ffd34e", "#f6a3ff", "#ff966c", "#a2fe70", "#7abaff"];

export default function ImageViewer({ job, onClose }) {
  const [raw, setRaw] = useState("");
  const [mode, setMode] = useState(job.status === "success" ? "detections" : "original");
  const [threshold, setThreshold] = useState(25);
  const [size, setSize] = useState("");
  const [error, setError] = useState("");
  const { prompt_id, created_at, inference, url } = job;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    fetch(api + "/core/prompt/s3/presigned-get", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      signal,
      body: JSON.stringify({ prompts: [{ prompt_id, status: "pending" }] }),
    })
      .then(response => response.ok ? response.json() : Promise.reject(new Error("Original unavailable")))
      .then(([link]) => {
        const image = new URL(link.url);
        setRaw(api + "/s3" + image.pathname + image.search);
      })
      .catch(() => { if (!signal.aborted) setError("Could not load original image."); });
    return () => controller.abort();
  }, [prompt_id]);

  const detections = inference?.detections;
  const overlays = detections?.every(item => item.corners?.length === 4);
  const visible = (detections ?? []).filter(item => item.confidence >= threshold / 100);
  const labels = [...new Set(detections?.map(item => item.label))];
  const color = label => colors[labels.indexOf(label) % colors.length];
  const annotated = mode === "detections" && job.status === "success";
  const source = annotated && !overlays ? url : raw;
  const name = job.source_name || "Image " + prompt_id;

  return (
    <Dialog title={name} className={styles.viewer} onClose={onClose}>
      <div className={styles.layout}>
        <div className={styles.stage}>
          {source && (
            <div className={styles.frame}>
              <img
                src={source}
                alt={annotated ? "Detection result" : "Original image"}
                onLoad={({ currentTarget: img }) => setSize(img.naturalWidth + " × " + img.naturalHeight)}
                onError={() => setError("Image unavailable. Try reloading the library.")}
              />
              {annotated && overlays && (
                <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
                  {visible.map((box, index) => (
                    <polygon key={index} points={box.corners.flat().join(" ")}
                      stroke={color(box.label)} fill={color(box.label)} fillOpacity=".10"
                      strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
                  ))}
                </svg>
              )}
            </div>
          )}
        </div>
        <aside>
          <div className={styles.switcher}>
            <button onClick={() => setMode("detections")} aria-pressed={annotated} disabled={job.status !== "success"}>Detections</button>
            <button onClick={() => setMode("original")} aria-pressed={!annotated}>Original</button>
          </div>
          {error && <p role="alert">{error}</p>}
          <dl>
            <dt>Uploaded</dt><dd>{new Date(created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</dd>
            <dt>Dimensions</dt><dd>{size || "—"} px</dd>
            <dt>Status</dt><dd>{job.status === "success" ? "Completed" : job.status}</dd>
            {inference?.model && <><dt>Model</dt><dd>{inference.model.replace(/\.ya?ml$/i, "").toUpperCase()}</dd></>}
          </dl>
          {detections ? (
            <>
              {overlays && <label>
                <span>Confidence threshold <output>{(threshold / 100).toFixed(2)}</output></span>
                <input type="range" min={25} max={100} value={threshold}
                  onChange={event => setThreshold(event.target.valueAsNumber)} disabled={!annotated} />
              </label>}
              <h3><ScanLine size={17} />Detections ({visible.length})</h3>
              {visible.length ? (
                <ul>{visible.map((item, i) => (
                  <li key={i}><span style={{ borderColor: color(item.label) }}>{item.label}</span>
                    <strong>{(item.confidence * 100).toFixed(1)}%</strong>
                  </li>
                ))}</ul>
              ) : <p>No detections above this threshold.</p>}
            </>
          ) : <p>{job.status === "pending" ? "Detection in progress…" : "Detection details are unavailable for this image."}</p>}
          {job.status === "success" && <a href={url} target="_blank" rel="noreferrer" download={name + ".png"}>
            <Download size={17}/>Download annotated PNG
          </a>}
        </aside>
      </div>
    </Dialog>
  );
}

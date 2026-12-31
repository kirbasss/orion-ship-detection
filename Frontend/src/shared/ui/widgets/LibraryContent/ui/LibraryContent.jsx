import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Images } from "lucide-react";
import classes from "./LibraryContent.module.scss";
import { ModelCard } from "@/shared/ui/entities/ModelCard";
import { ImageUploader } from "@/shared/ui/entities/ImageUploader";
import ImageViewer from "./ImageViewer";

const api = import.meta.env.VITE_API_BASE_URL ?? "";
const protocol = location.protocol === "https:" ? "wss:" : "ws:";
const socketUrl = import.meta.env.VITE_API_WS_URL || `${protocol}//${location.host}/notifier/prompt/result`;
const pageSize = 50;

async function loadLibrary(signal, pages) {
  const jobs = [];
  let next = true;
  while (next && pages-- > 0) {
    const query = new URLSearchParams({ size: pageSize });
    const last = jobs.at(-1);
    if (last) {
      query.set("created_at", last.created_at);
      query.set("prompt_id", last.id);
    }
    const response = await fetch(`${api}/core/prompt?${query}`, { credentials: "include", signal });
    if (response.status === 404) {
      next = false;
      break;
    }
    if (response.status === 401) return null;
    if (!response.ok) throw new Error("Could not load the library.");
    const page = await response.json();
    jobs.push(...page);
    next = page.length === pageSize;
  }

  const prompts = jobs.filter(job => ["pending", "success"].includes(job.status))
    .map(({ prompt_id, status }) => ({ prompt_id, status }));
  if (!prompts.length) return { jobs, next };
  const response = await fetch(api + "/core/prompt/s3/presigned-get", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    signal,
    body: JSON.stringify({ prompts }),
  });
  if (!response.ok) throw new Error("Could not load image links.");
  const urls = new Map((await response.json()).map(({ prompt_id, url }) => {
    const object = new URL(url);
    return [prompt_id, api + "/s3" + object.pathname + object.search];
  }));
  return { jobs: jobs.map(job => ({ ...job, url: urls.get(job.prompt_id) })), next };
}

export default function LibraryContent() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [pages, setPages] = useState(1);
  const [more, setMore] = useState(false);
  const [selected, setSelected] = useState(null);
  const [filter, setFilter] = useState("all");
  const pending = jobs.some(job => job.status === "pending");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function refresh() {
      try {
        const result = await loadLibrary(signal, pages);
        if (signal.aborted) return;
        if (result === null) {
          navigate("/", { replace: true });
          return;
        }
        setJobs(result.jobs);
        setMore(result.next);
        setError("");
      } catch (err) {
        if (!signal.aborted) setError(err.message);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    refresh();
    // Re-sign links before the storage TTL elapses.
    const timer = setInterval(refresh, 15 * 60 * 1000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [revision, pages, navigate]);

  useEffect(() => {
    if (!pending) return;
    const refresh = () => setRevision(value => value + 1);
    const socket = new WebSocket(socketUrl);
    socket.onmessage = refresh;
    const timer = setInterval(refresh, 5000);
    return () => {
      clearInterval(timer);
      socket.close();
    };
  }, [pending]);

  function submitted(count) {
    setFilter("all");
    setPages(value => Math.max(value, Math.ceil(count / pageSize)));
    setRevision(value => value + 1);
  }

  const current = jobs.find(job => job.id === selected);
  const subset = filter === "all" ? jobs : jobs.filter(job => job.status === filter);
  return (
    <section className={classes.container}>
      <div className={classes.title}><h1>Image library</h1></div>
      <ImageUploader onComplete={submitted} />
      {error && <div className={classes.error} role="alert">{error}</div>}
      <div className={classes.toolbar}>
        <h2>Recent images</h2><span>{subset.length}{more ? "+" : ""}</span>
        <select aria-label="Filter images" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">All statuses</option>
          <option value="success">Completed</option>
          <option value="pending">Processing</option>
          <option value="error">Failed</option>
        </select>
      </div>
      {loading ? <div className={classes.loading}>Loading…</div> : !subset.length && !error ? (
        <div className={classes.empty}>
          <Images size={38} strokeWidth={1.5}/>
          <h3>{jobs.length ? "No images with this status" : "Your images will appear here"}</h3>
        </div>
      ) : (
        <div className={classes.grid}>
          {subset.map(job => <ModelCard key={job.id} job={job} onOpen={() => setSelected(job.id)} />)}
        </div>
      )}
      {more && <div className={classes.more}>
        <button onClick={() => setPages(value => value + 1)}>Load more images</button>
      </div>}
      {current && <ImageViewer job={current} onClose={() => setSelected(null)} />}
    </section>
  );
}

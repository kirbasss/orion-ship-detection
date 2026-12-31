import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lightbulb, ArrowRight, FileText, LogOut, MailCheck, Waves } from "lucide-react";
import { useUser } from "@/shared/lib/context/UserContext";
import Dialog from "@/shared/ui/Dialog";
import styles from "./Header.module.scss";

const api = import.meta.env.VITE_API_BASE_URL ?? "";

function localTime(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function Report({ email, onClose }) {
  const [start, setStart] = useState(() => localTime(new Date(Date.now() - 7 * 86400000)));
  const [end, setEnd] = useState(() => localTime(new Date()));
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");

  async function send(event) {
    event.preventDefault();
    if (state === "sending") return;
    if (start >= end) {
      setError("Choose an end time after the start time.");
      return;
    }
    setError("");
    setState("sending");
    try {
      const response = await fetch(api + "/core/prompt/pdf", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          start_time: new Date(start).toISOString(),
          end_time: new Date(end + ":59.999").toISOString(),
        }),
      });
      if (response.status === 404) throw new Error("No completed images in this period.");
      if (response.status !== 202) throw new Error("Could not request the report. Try again.");
      setState("queued");
    } catch (err) {
      setState("idle");
      setError(err.message);
    }
  }

  return (
    <Dialog title="Email report" onClose={onClose}>
      {state === "queued" ? (
        <div className={styles.notice} role="status">
          <MailCheck size={32} />
          <h3>Report queued</h3>
          <p>We’ll email the PDF to <strong>{email}</strong> when it’s ready.</p>
          <button className="primary" onClick={onClose}>Done</button>
        </div>
      ) : (
        <form className={styles.report} onSubmit={send}>
          <p>The PDF includes each original image and its detection result for the selected period. Only completed images are included.</p>
          <div className={styles.recipient}><MailCheck size={19} />{email}</div>
          <fieldset disabled={state === "sending"}>
            <label>From<input required type="datetime-local" value={start} onChange={e => setStart(e.target.value)} /></label>
            <label>To<input required type="datetime-local" value={end} onChange={e => setEnd(e.target.value)} /></label>
          </fieldset>
          <small>Local time · {Intl.DateTimeFormat().resolvedOptions().timeZone}</small>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={state === "sending" || !email}>
            {state === "sending" ? "Requesting…" : "Send PDF to email"} <ArrowRight size={17} />
          </button>
        </form>
      )}
    </Dialog>
  );
}

export default function Header({ theme, onToggleTheme }) {
  const navigate = useNavigate();
  const themeAction = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
  const { userEmail: email, updateUserEmail } = useUser();
  const [report, setReport] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (email) return;
    const controller = new AbortController();
    fetch(api + "/core/auth/test", { credentials: "include", signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(user => {
        if (user) updateUserEmail(user.email);
        else navigate("/", { replace: true });
      })
      .catch(() => { if (!controller.signal.aborted) setError("Could not load profile"); });
    return () => controller.abort();
  }, [email, updateUserEmail, navigate]);

  async function logout() {
    try {
      const response = await fetch(api + "/core/auth/logout", { method: "POST", credentials: "include" });
      if (!response.ok && response.status !== 401) throw new Error();
      updateUserEmail(null);
      navigate("/", { replace: true });
    } catch {
      setError("Could not log out. Try again.");
    }
  }

  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        <div className={styles.brand}><Waves size={32} strokeWidth={2.5} />Orion</div>
        <button className={styles.reportButton} onClick={() => setReport(true)}><FileText size={18} />Report</button>
        <span className={styles.profile}>{email}</span>
        <button
          type="button"
          className={styles.themeButton}
          onClick={onToggleTheme}
          aria-label={themeAction}
          title={themeAction}
        >
          <Lightbulb size={20} aria-hidden="true" />
        </button>
        <button className={styles.logout} title="Log out" aria-label="Log out" onClick={logout}><LogOut size={19} /></button>
      </div>
      {error && <p role="alert">{error}</p>}
      {report && <Report email={email} onClose={() => setReport(false)} />}
    </header>
  );
}

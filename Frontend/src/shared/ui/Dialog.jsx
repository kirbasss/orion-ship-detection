import { useEffect, useRef } from "react";
import { X } from "lucide-react";

export default function Dialog({ title, className = "", onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const element = ref.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={title}
      onCancel={onClose}
      onClick={event => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div className="dialogBody">
        <div className="dialogTitle">
          <h2>{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose}><X size={20}/></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

import React, { useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import * as classes from "@/shared/ui/entities/ConfirmCode/ui/ConfirmCode.module.scss";

const ConfirmCode = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const email = location.state?.email;

  const URL = import.meta.env.VITE_API_BASE_URL ?? "";

  const inputCount = 6;
  const [values, setValues] = useState(Array(inputCount).fill(""));
  const [errorMessage, setErrorMessage] = useState("");
  const inputsRef = useRef([]);

  const submitting = useRef(false);

  const enterDigits = (index, text) => {
    if (submitting.current) return;
    const digits = text.replace(/[\s-]/g, "");
    if (!/^\d{0,6}$/.test(digits)) return;

    // A complete code replaces all cells, regardless of which one has focus.
    const start = digits.length === inputCount ? 0 : index;
    if (start + digits.length > inputCount) return;

    const next = [...values];
    if (!digits) next[start] = "";
    for (const [offset, digit] of [...digits].entries()) {
      next[start + offset] = digit;
    }
    setValues(next);
    setErrorMessage("");
    inputsRef.current[Math.min(start + digits.length, inputCount - 1)]?.focus();

    if (next.every(Boolean)) submitCode(next.join(""));
  };

  const handlePaste = (index, event) => {
    event.preventDefault();
    const text = event.clipboardData.getData("text/plain");
    if (text.trim()) enterDigits(index, text);
  };

  const handleKeyDown = (index, event) => {
    if (event.key !== "Backspace") return;
    event.preventDefault();
    if (!values[index]) {
      inputsRef.current[index - 1]?.focus();
      return;
    }
    enterDigits(index, "");
  };

  const submitCode = async (code) => {
    if (submitting.current) return;
    submitting.current = true;

    try {
      const response = await fetch(`${URL}/core/user/confirmation`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email,
          confirmation_code: code,
        }),
      });

      if (response.status === 200) {
        navigate("/");
      } else if (response.status === 400 || response.status === 404) {
        const errorData = await response.json();
        setErrorMessage(errorData.detail?.[0] || "Произошла ошибка.");
      } else if (response.status === 422) {
        const errorData = await response.json();
        setErrorMessage("Error validation: " + JSON.stringify(errorData.detail));
      } else {
        setErrorMessage(`Undefined error: ${response.status}`);
      }
    } catch (error) {
      setErrorMessage("Network error. Try again later");
      console.error("Network or unexpected error:", error);
    } finally {
      submitting.current = false;
    }
  };

  if (!email) return <Navigate to='/signup' replace />;

  return (
    <div className={classes.verification_wrapper}>
      <div className={classes.verification_content}>
        <h1 className={classes.verification_content_text}>
          The code has been sent to your email<br />Enter your code
        </h1>

        <div className={classes.verification_input}>
          {values.map((val, idx) => (
            <input
              key={idx}
              type="text"
              inputMode="numeric"
              maxLength={inputCount}
              aria-label={`Digit ${idx + 1} of ${inputCount}`}
              autoComplete={idx === 0 ? "one-time-code" : "off"}
              onFocus={event => event.target.select()}
              onPaste={event => handlePaste(idx, event)}
              value={val}
              onChange={event => enterDigits(idx, event.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              ref={(el) => (inputsRef.current[idx] = el)}
              className={classes.verification_input__cell}
            />
          ))}
        </div>

        {errorMessage && (
          <div className={classes.error__message}>
            {errorMessage}
          </div>
        )}
      </div>
    </div>
  );
};

export default ConfirmCode;

"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState } from "react";

type Props = {
  label?: string;
  name?: string;
  hint?: string;
  placeholder?: string;
  current?: boolean;
  optional?: boolean;
};

export function PasswordField({ label = "Contraseña", name = "password", hint, placeholder, current, optional }: Props) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const action = visible ? "Ocultar contraseña" : "Mostrar contraseña";
  const Icon = visible ? EyeOff : Eye;

  return (
    <div className="form-field min-w-0">
      <label className="form-label" htmlFor={id}>{label}</label>
      <div className="relative min-w-0">
        <input id={id} name={name} type={visible ? "text" : "password"}
          className="input password-entry" placeholder={placeholder} required={!optional}
          autoComplete={current ? "current-password" : "new-password"}
          autoCapitalize="none" autoCorrect="off" spellCheck={false}
          aria-describedby={hint ? id + "-hint" : undefined} />
        <button type="button" aria-controls={id} aria-label={action} title={action}
          className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-slate-600 hover:text-black"
          onMouseDown={event => event.preventDefault()} onClick={() => setVisible(value => !value)}>
          <Icon size={19} aria-hidden="true" />
        </button>
      </div>
      {hint && <span id={id + "-hint"} className="form-hint">{hint}</span>}
    </div>
  );
}

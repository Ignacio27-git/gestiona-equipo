import { useId } from "react";

type TextFieldProps = {
  label: string;
  name: string;
  type?: "text" | "email" | "password" | "date" | "time" | "url";
  autoComplete?: string;
  required?: boolean;
  defaultValue?: string;
};

/** Labelled input, 56px tall for thumbs; the label stays visible (no placeholder-as-label). */
export function TextField({ label, name, type = "text", autoComplete, required = false, defaultValue }: TextFieldProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="type-label text-ink-2">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        required={required}
        defaultValue={defaultValue}
        className="type-body min-h-14 w-full rounded-md border-2 border-line-strong bg-board px-3 text-ink"
      />
    </div>
  );
}

import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";

interface FieldProps {
  id: string;
  label: string;
  error?: string;
  optional?: boolean;
}

const control =
  "mt-2 block w-full rounded-sm border bg-surface px-4 text-base placeholder:text-muted";

const borderFor = (error?: string) => (error ? "border-danger" : "border-control");

function Label({ id, label, optional }: FieldProps) {
  return (
    <label htmlFor={id} className="font-semibold">
      {label}
      {optional && <span className="ml-2 text-sm font-medium text-muted">Optional</span>}
    </label>
  );
}

export function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={`${id}-error`} className="mt-1.5 text-sm text-danger">
      {error}
    </p>
  );
}

export function TextField(
  props: FieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className">,
) {
  const { id, label, error, optional, ...input } = props;
  return (
    <div>
      <Label id={id} label={label} optional={optional} />
      <input
        {...input}
        id={id}
        name={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        aria-required={!optional}
        className={`${control} min-h-13 ${borderFor(error)}`}
      />
      <FieldError id={id} error={error} />
    </div>
  );
}

export function TextArea(
  props: FieldProps & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id" | "className">,
) {
  const { id, label, error, optional, ...textarea } = props;
  return (
    <div>
      <Label id={id} label={label} optional={optional} />
      <textarea
        {...textarea}
        id={id}
        name={id}
        className={`${control} resize-none py-3 ${borderFor(error)}`}
      />
      <FieldError id={id} error={error} />
    </div>
  );
}

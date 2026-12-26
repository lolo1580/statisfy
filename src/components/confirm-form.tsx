"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

function SubmitButton({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      aria-busy={pending}
    >
      {children}
    </button>
  );
}

/**
 * Formulaire lié à une server action, avec confirmation avant envoi.
 * Utilisé pour les actions destructrices (suppression, révocation).
 */
export function ConfirmForm({
  action,
  fields,
  message,
  className,
  children,
}: {
  action: (formData: FormData) => void | Promise<void>;
  fields: Record<string, string>;
  message: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <SubmitButton className={className}>{children}</SubmitButton>
    </form>
  );
}

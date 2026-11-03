"use client";

import { useActionState, type ReactNode } from "react";
import { Feedback } from "@/components/form-ui";

export type ActionFormState =
  { ok?: boolean; error?: string; message?: string } | undefined;

/**
 * Formulaire générique pour une Server Action : gère l'état pending, le
 * retour de succès/erreur et une confirmation optionnelle avant envoi.
 */
export function ActionForm({
  action,
  children,
  className = "",
  buttonLabel,
  pendingLabel,
  buttonClassName,
  confirmMessage,
}: {
  action: (
    formData: FormData,
  ) => Promise<ActionFormState | void> | ActionFormState | void;
  children?: ReactNode;
  className?: string;
  buttonLabel: string;
  pendingLabel?: string;
  buttonClassName?: string;
  confirmMessage?: string;
}) {
  const [state, formAction, pending] = useActionState(
    async (_previous: ActionFormState, formData: FormData) => {
      const result = await action(formData);
      return result ?? undefined;
    },
    undefined as ActionFormState,
  );

  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(event) => {
        if (confirmMessage && !window.confirm(confirmMessage)) {
          event.preventDefault();
        }
      }}
    >
      {children}
      <Feedback state={state} />
      <button
        type="submit"
        disabled={pending}
        className={
          buttonClassName ??
          "rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition-opacity hover:opacity-90 disabled:opacity-50"
        }
      >
        {pending ? (pendingLabel ?? buttonLabel) : buttonLabel}
      </button>
    </form>
  );
}

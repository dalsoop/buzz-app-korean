// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { type ReactNode, useState } from "react";
import { Button } from "../../shared/design-system/ui/Button";
import { Field } from "../../shared/design-system/ui/Field";
import { Input } from "../../shared/design-system/ui/Input";

/**
 * The invite page's code field, with Join last among the page's `actions`;
 * `children` sit between the two. A refusal shows under the field until the
 * code is edited; the typed code is kept either way.
 */
export function InviteCodeField({
  error,
  busy,
  pending,
  onSubmit,
  actions,
  children,
}: {
  /** Why the relay refused the last code. */
  error?: string | undefined;
  /** Something on the page is in flight: nothing can be submitted. */
  busy: boolean;
  /** This field's own claim is the one in flight. */
  pending: boolean;
  onSubmit: (code: string) => void;
  /** The page's other actions, before Join. */
  actions?: ReactNode;
  children?: ReactNode;
}) {
  useUiLanguage();

  const [code, setCode] = useState("");
  const [edited, setEdited] = useState(false);
  const shown = edited ? undefined : error;
  const value = code.trim();
  const submit = () => {
    if (!value || busy) return;
    setEdited(false);
    onSubmit(value);
  };
  return (
    <>
      <Field
        label={uiT("Invite code")}
        error={shown && uiT(shown)}
        disabled={busy}
      >
        <Input
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={256}
          value={code}
          disabled={busy}
          onChange={(event) => {
            setCode(event.target.value);
            setEdited(true);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            submit();
          }}
        />
      </Field>
      {children}
      <div data-onboarding-actions="">
        {actions}
        <Button variant="prominent" disabled={busy || !value} onClick={submit}>
          {pending ? uiT("Joining…") : uiT("Join")}
        </Button>
      </div>
    </>
  );
}

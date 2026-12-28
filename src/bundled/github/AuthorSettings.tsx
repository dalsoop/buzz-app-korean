// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { useEffect, useState } from "react";
import { Accordion } from "../../shared/design-system/ui/Accordion";
import { Button } from "../../shared/design-system/ui/Button";
import { Field } from "../../shared/design-system/ui/Field";
import { InlineHeader } from "../../shared/design-system/ui/Header";
import { Select } from "../../shared/design-system/ui/Select";
import { SettingsGroup } from "../../shared/design-system/ui/SettingsGroup";
import { Textarea } from "../../shared/design-system/ui/Textarea";
import { loadPolicy, open, parse, savePolicy, type Rule } from "./authors";
import type { GitHubCli } from "./gh";

/** Whose pull request comments and reviews wake agents watching it. */
export function AuthorSettings({
  active,
  gh,
}: {
  active(): boolean;
  gh?: GitHubCli | undefined;
}) {
  useUiLanguage();

  const [saved, setSaved] = useState(loadPolicy);
  const [draft, setDraft] = useState(saved.text);
  const [fallback, setFallback] = useState(saved.fallback);
  /** Why the rules could not be saved, apart from why they are not rules. */
  const [error, setError] = useState("");
  // After a Save, each edit checks the rules again.
  const [checked, setChecked] = useState(saved.error !== undefined);
  const parsed = parse(draft);
  const dirty =
    typeof parsed === "string" ||
    parsed.text !== saved.text ||
    fallback !== saved.fallback;
  return (
    <section aria-label={uiT("GitHub comment authors settings")}>
      <InlineHeader
        title={uiT("Comment authors")}
        subtitle={uiT("Agents watching a pull request are woken by CI, and by the comments and reviews these rules allow.")}
      />
      <form
        aria-label={uiT("GitHub comment author rules")}
        onSubmit={(event) => {
          event.preventDefault();
          if (!active() || !dirty) return;
          setChecked(true);
          if (typeof parsed === "string") return;
          try {
            const policy = savePolicy(draft, fallback);
            setSaved(policy);
            setDraft(policy.text);
            setChecked(false);
            setError("");
          } catch (reason) {
            setError(reason instanceof Error ? reason.message : String(reason));
          }
        }}
      >
        <SettingsGroup layout="form">
          <Account gh={gh} />
          {saved.error !== undefined && (
            <p role="status" className="m-0 text-body-sm text-subtle">{uiT("Your saved rules no longer parse, so no comment or review wakes your agents until you fix them.")}</p>
          )}
          {open(saved) && (
            <p role="status" className="m-0 text-body-sm text-subtle">{uiT("Comments from anyone no rule denies can wake your agents.")}</p>
          )}
          <Field
            label={uiT("Rules")}
            error={checked && typeof parsed === "string" ? parsed : undefined}
            description={uiT("One rule per line. The first rule that matches decides.")}
          >
            <Textarea
              rows={6}
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="off"
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
              }}
            />
          </Field>
          <Accordion
            variant="form"
            items={[
              {
                value: "syntax",
                get title() { return uiT("Rule syntax"); },
                content: (
                  <ul className="m-0 flex flex-col gap-1 pl-5 text-body-sm text-subtle">
                    <li>{uiT("allow or deny, then any of author:login, author:/pattern/, org:organization, body:/pattern/ and prefix:text, which runs to the end of the line. A bare allow or deny matches everyone.")}</li>
                    <li>{uiT("author:@me is your GitHub account, a bot’s login ends in [bot], and logins match case aside.")}</li>
                    <li>{uiT("body: sees a comment’s first 1,000 characters, the most a wake quotes.")}</li>
                    <li>{uiT("Patterns are JavaScript regular expressions without backreferences, lookaround or escapes JavaScript reads as plain letters, such as \\q.")}</li>
                    <li>{uiT("Membership your GitHub account cannot see, or of a misspelled organization, counts as none.")}</li>
                  </ul>
                ),
              },
            ]}
          />
          <Select
            label={uiT("When no rule matches")}
            value={fallback}
            groups={[
              {
                label: "",
                options: [
                  { value: "allow", get label() { return uiT("Wake the agent"); } },
                  { value: "deny", get label() { return uiT("Don’t wake it"); } },
                ],
              },
            ]}
            onValueChange={(value) => setFallback(value as Rule["effect"])}
          />
          {error && (
            <p role="alert" className="m-0 text-body-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-3">
            <Button type="submit" variant="primary" disabled={!dirty}>{uiT("Save")}</Button>
          </div>
        </SettingsGroup>
      </form>
    </section>
  );
}
/** Who author:@me is: the account the person's `gh` is signed in to. */
function Account({ gh }: { gh: GitHubCli | undefined }) {
  useUiLanguage();

  /** The login, or why `gh` could not say. */
  const [answer, setAnswer] = useState<{ login: string } | Error>();
  useEffect(() => {
    if (!gh) return;
    const stop = new AbortController();
    gh<{ viewer: { login: string } }>(
      "query{viewer{login}}",
      {},
      stop.signal,
    ).then(
      ({ viewer }) => setAnswer(viewer),
      (reason) => {
        if (!stop.signal.aborted)
          setAnswer(reason instanceof Error ? reason : Error(String(reason)));
      },
    );
    return () => stop.abort();
  }, [gh]);
  return (
    <p className="m-0 text-body-sm text-subtle">
      {!gh
        ? uiT("Your GitHub account is the one gh is signed in to in the desktop app.")
        : !answer
          ? uiT("Checking which GitHub account gh is signed in to…")
          : answer instanceof Error
            ? uiT("gh couldn’t read your GitHub account: {0}", { p0: answer.message })
            : uiT("Signed in to GitHub as {0} through gh.", { p0: answer.login })}
    </p>
  );
}

// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../shared/i18n/uiTranslation";
import {
  ArrowUpRightIcon,
  GitBranchIcon,
  GithubLogoIcon,
  WarningCircleIcon,
} from "../shared/design-system/icons/index";
import { useState } from "react";
import { Button } from "../shared/design-system/ui/Button";
import { Tooltip } from "../shared/design-system/ui/Tooltip";

function shortened(value: string, length: number) {
  return value.length > length * 2 + 1
    ? `${value.slice(0, length)}…${value.slice(-length)}`
    : value;
}

function sourceLabel(source: string) {
  if (!source.includes(" · ") && URL.canParse(source)) {
    const url = new URL(source);
    if (url.protocol === "https:" || url.protocol === "http:") return url.host;
  }
  return shortened(source, 14);
}

function CheckoutValue({ value, label }: { value: string; label: string }) {
  useUiLanguage();

  const [open, setOpen] = useState(false);
  return (
    <Tooltip
      content={value}
      open={open}
      onOpenChange={setOpen}
      closeOnClick={false}
    >
      <Button
        variant="plain"
        style={{ cursor: "default" }}
        size="inline"
        aria-label={value}
        onClick={() => setOpen(true)}
      >
        <span className="whitespace-normal wrap-anywhere">{label}</span>
      </Button>
    </Tooltip>
  );
}

export function GitInstallDetails({
  repository,
  reference,
  commit,
}: {
  repository: string;
  reference: string;
  commit: string;
}) {
  const github = /^https:\/\/github\.com\/([a-z0-9-]+)\/([\w.-]+)\/?$/i.exec(
    repository,
  );
  // GitHub serves forks' commits from the original repository by pull request ref
  // or bare hash, so its owner may not have written them.
  const ref = reference.trim();
  const pullRequest = /^(?:refs\/)?pull\/(\d+)\//.exec(ref)?.[1];
  const maybeFork =
    !!pullRequest || /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(ref);
  const owner = github?.[1];
  const repo = github?.[2]?.replace(/\.git$/i, "");
  const codeUrl =
    owner &&
    repo &&
    repo !== "." &&
    repo !== ".." &&
    /^[a-f0-9]{40}$/i.test(commit)
      ? `https://github.com/${owner}/${repo}/tree/${commit}`
      : undefined;
  const SourceIcon = github ? GithubLogoIcon : GitBranchIcon;
  return (
    <section
      aria-label={uiT("Source")}
      className="grid gap-4 p-2 text-body-sm wrap-anywhere"
    >
      <div className="flex items-start gap-3">
        <SourceIcon
          size={20}
          className="shrink-0 text-muted"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <div className="font-medium">
            {codeUrl
              ? uiT("From {0}/{1} on GitHub", { p0: owner, p1: repo })
              : uiT("From {0}", { p0: repository.replace(/^https:\/\//, "") })}
          </div>
          {(pullRequest || !maybeFork) && (
            <div className="text-muted">
              {pullRequest
                ? uiT("Pull request #{0}", { p0: pullRequest })
                : ref
                  ? uiT("Branch or tag: {0}", { p0: ref })
                  : uiT("Default branch")}
            </div>
          )}
          <div className="text-muted">
            {codeUrl ? (
              <Tooltip content={commit}>
                <a
                  href={codeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={uiT("View commit {0} on GitHub", { p0: commit })}
                  className="inline-flex items-center gap-1 underline underline-offset-2"
                >{uiT("View commit {0}", { p0: commit.slice(0, 8) })}<ArrowUpRightIcon size={16} aria-hidden="true" />
                </a>
              </Tooltip>
            ) : (
              <>{uiT("Commit")}{" "}
                <CheckoutValue value={commit} label={commit.slice(0, 8)} />
              </>
            )}
          </div>
        </div>
      </div>
      {maybeFork && (
        <div className="flex items-start gap-3">
          <WarningCircleIcon
            size={20}
            className="shrink-0 text-warning"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="font-medium">{uiT("This code may come from someone else’s fork")}</div>
            <div className="text-muted">{uiT("The repository’s owner may not have written or reviewed it.")}</div>
          </div>
        </div>
      )}
    </section>
  );
}

export function checkoutDescription(
  summary:
    | {
        id: string;
        source: string;
        release?: { label: string; value: string } | undefined;
      }
    | undefined,
  description?: string,
) {
  if (!summary) return description;
  const { id, source, release } = summary;
  return (
    <span className="grid min-w-0 gap-2">
      <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-metadata wrap-anywhere">
        <span>{uiT("Plugin ID")}{" "}<code className="text-secondary">{id}</code>
        </span>
        <span>{uiT("Source")}{" "}
          <CheckoutValue
            key={source}
            value={source}
            label={sourceLabel(source)}
          />
        </span>
        {release && (
          <span>
            {release.label}{" "}
            <CheckoutValue
              key={release.value}
              value={release.value}
              label={shortened(release.value, 8)}
            />
          </span>
        )}
      </span>
      {description}
    </span>
  );
}

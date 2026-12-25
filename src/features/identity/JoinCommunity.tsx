// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import { Avatar } from "../../shared/design-system/ui/Avatar";
import { Button } from "../../shared/design-system/ui/Button";
import type { OwnedCommunity } from "./builderlab-account";
import { CommunityUrlField } from "./CommunityUrlField";
import { OnboardingChoice, OnboardingChoices } from "./OnboardingChoices";
import { SignedInAs } from "./SignedInAs";
import { WireframeScreen } from "./Wireframe";

/**
 * First-run landing after setup. The community URL is the live action; a
 * linked account's owned communities are offered as rows that take the same
 * path with their address, and, with `onCreate`, Or create a community sits under the field.
 * With `viewer`, it says who Buzz is signed in as; with `onSwitchAccount` too
 * and nothing owned, it says a missing community may be another identity's.
 */
export function JoinCommunity({
  url,
  onUrlChange,
  onFind,
  owned = [],
  onCreate,
  viewer,
  name,
  onSwitchAccount,
}: {
  url: string;
  onUrlChange: (url: string) => void;
  /** Receives the canonical secure origin, and an invite link's code when one was pasted. */
  onFind: (origin: string, code?: string) => void;
  owned?: readonly OwnedCommunity[] | undefined;
  /** Offers Create a community, where the account may create one. */
  onCreate?: (() => void) | undefined;
  /** The key on this device. */
  viewer?: string | undefined;
  /** The signed-in account's email, when there is one. */
  name?: string | undefined;
  /** Leaves for another account, for someone who expected their communities here. */
  onSwitchAccount?: (() => void) | undefined;
}) {
  return (
    <WireframeScreen step="join">
      <h1
        id="welcome-title"
        tabIndex={-1}
        className="text-heading text-standard"
      >
        {uiT("Connect to a community")}
      </h1>
      <p className="text-body text-subtle">
        {uiT("Communities are where you work with people and agents.")}
        {onCreate && <> {uiT("Join an existing one or create your own.")}</>}
      </p>
      {viewer && (
        <SignedInAs
          viewer={viewer}
          name={name}
          hint={
            onSwitchAccount &&
            owned.length === 0 && (
              <>
                {uiT(
                  "Don’t see your communities? You might be signed in with a different identity.",
                )}{" "}
                <Button size="inline" variant="link" onClick={onSwitchAccount}>
                  {uiT("Use a different account")}
                </Button>
              </>
            )
          }
        />
      )}
      {owned.length > 0 && (
        // min-w-0 keeps a long hostname truncating rather than widening the page.
        <div className="flex min-w-0 flex-col gap-2">
          <h2 className="m-0 text-body-sm text-standard">
            {uiT("Communities you own")}
          </h2>
          <ul
            aria-label={uiT("Communities you own")}
            className="m-0 flex list-none flex-col gap-3 p-0"
          >
            {owned.map(({ host, url: origin }) => (
              <li key={origin} className="flex items-center gap-3">
                <Avatar alt="" fallback={host} />
                <p className="m-0 min-w-0 flex-1 truncate text-label-sm text-standard">
                  {host}
                </p>
                <Button
                  size="sm"
                  aria-label={uiT("Connect to {0}", { p0: host })}
                  onClick={() => onFind(origin)}
                >
                  {uiT("Connect")}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <CommunityUrlField url={url} onUrlChange={onUrlChange} onSubmit={onFind}>
        {onCreate && (
          <OnboardingChoices>
            <OnboardingChoice
              label={uiT("Or create a community")}
              returnFocus="create"
              onClick={onCreate}
            />
          </OnboardingChoices>
        )}
      </CommunityUrlField>
    </WireframeScreen>
  );
}

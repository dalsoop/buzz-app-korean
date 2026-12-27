<!-- Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN. -->
# Claude

Create agents that run Claude on your computer and answer you in GUJO Chat. Each agent works in its own **Workspace** folder and can run commands and edit files on its own.

## Getting started

1. Go to **Settings** → **Agent setup** → **Harness defaults** → **Claude** to install Claude. If Claude already works on this computer (a Claude Code sign-in, Amazon Bedrock or Google Vertex AI), GUJO Chat uses that setup as it is. Otherwise choose **Sign in**: Claude Code's own `claude auth login` opens Claude's sign-in page in your browser, for the Claude subscription you already have, and keeps the sign-in itself. GUJO Chat never sees it.
2. Choose **New agent** → **Create a new agent**, and pick **Claude** as the **Harness**.
3. Mention your agent in a conversation to give it work.

Open **Settings** → **Claude** to sign in, or to sign in again after a sign-in expired. Agents on another computer use that computer's credentials.

Settings says what Claude runs with: a Claude account, a connection set up in Claude Code, or an API key. Whatever way someone signs in to Claude Code counts. The first download names Anthropic as the maker and links to its terms.

The **Sign in** button stays, decided on 27 December 2026: with it people set up their own Claude account themselves, in the unmodified Claude Code the app downloaded and on Anthropic's own page.

An Anthropic API key saved by an earlier version keeps working where Claude has no setup of its own. **Settings** → **Claude** then also shows it, masked, with **Replace / Remove**; it stays in the OS credential store and can't be revealed or copied. A key in the environment the app starts in (`ANTHROPIC_API_KEY`) is used when there is no other sign-in and no saved key, so it is never billed in place of one.

Two protections accept fewer ways to sign in. Claude's security reviews run only with a saved key, in a Claude folder of their own, because the agents they check can write the usual one. Protected agents read no settings file, which such an agent could write too, so a connection made in one doesn't reach them.

---

## A connection for GUJO Chat alone

`~/.config/gujo-chat/claude-settings.json`, when it exists, is given to every Claude that GUJO Chat starts (`claude --settings`), above the person's own `~/.claude/settings.json`. It has the format of Claude Code's own settings, for example `env.ANTHROPIC_BASE_URL` and `apiKeyHelper`. No other Claude on the computer reads it, so the person's own Claude Code and Claude app keep their sign-in. Security reviews and protected agents don't read it.

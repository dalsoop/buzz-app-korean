<!-- Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN. -->
# Claude

Create agents that run Claude on your computer and answer you in GUJO Chat. Each agent works in its own **Workspace** folder and can run commands and edit files on its own.

## Getting started

1. Go to **Settings** → **Agent setup** → **Harness defaults** → **Claude** to install Claude. If Claude already works on this computer (a Claude Code sign-in, Amazon Bedrock or Google Vertex AI), GUJO Chat uses that setup as it is. Otherwise choose **Sign in**: Claude Code's own `claude auth login` opens Claude's sign-in page in your browser, for the Claude subscription you already have, and keeps the sign-in itself. GUJO Chat never sees it.
2. Choose **New agent** → **Create a new agent**, and pick **Claude** as the **Harness**.
3. Mention your agent in a conversation to give it work.

Open **Settings** → **Claude** to sign in, or to sign in again after a sign-in expired. Agents on another computer use that computer's credentials.

An Anthropic API key saved by an earlier version keeps working where Claude has no setup of its own. **Settings** → **Claude** then also shows it, masked, with **Replace / Remove**; it stays in the OS credential store and can't be revealed or copied. Claude's security reviews run only with such a key, never with a sign-in.

---

## A connection for GUJO Chat alone

`~/.config/gujo-chat/claude-settings.json`, when it exists, is given to every Claude that GUJO Chat starts (`claude --settings`), above the person's own `~/.claude/settings.json`. It has the format of Claude Code's own settings, for example `env.ANTHROPIC_BASE_URL` and `apiKeyHelper`. No other Claude on the computer reads it, so the person's own Claude Code and Claude app keep their sign-in. Security reviews and protected agents don't read it.

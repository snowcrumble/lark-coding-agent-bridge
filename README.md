# lark-channel-bridge

A lightweight bot that bridges Feishu / Lark with your local Claude Code or Codex CLI. Send a message in Feishu, get a reply from your local coding agent.

[中文 README](./README.zh.md) · [Product walkthrough](https://larkcommunity.feishu.cn/docx/OaRIdFIRFoLM3xxTmKwcetHqn5e)

## Install from source

```bash
git clone <repo-url>
cd lark-coding-agent-bridge
pnpm install
pnpm build
pnpm link --global
```

Then start the bridge:

```bash
lark-channel-bridge start
```

The first run opens a QR-code wizard — scan it with Feishu / Lark, pick or create a PersonalAgent app, and you're done. Config is saved to `~/.lark-channel/config.json`.

> **Prerequisites**: Node.js >= 20.12.0, and `claude` (Claude Code) or `codex` (Codex CLI) installed and logged in locally.

## Service commands

```bash
lark-channel-bridge start    # start background service
lark-channel-bridge status   # check status
lark-channel-bridge stop     # stop service
lark-channel-bridge restart
```

Use `run` instead of `start` for a foreground/debug session.

## Key features

- Forwards Feishu DMs and `@bot` group messages to your local agent
- Streaming card: replies and tool calls update in real time on one Lark card
- Session continuity per chat / topic / doc comment thread
- Multiple workspaces: `/cd <path>` or `/ws use <name>` to switch projects
- Images and files: send to bot, bridge downloads them for the agent
- Access control: private by default, `/invite user @them` to share

## Slash commands (inside Feishu)

| Command | Effect |
|---|---|
| `/new` | Start a new session |
| `/cd <path>` | Switch working directory |
| `/ws save <name>` / `/ws use <name>` | Save / switch named workspace |
| `/status` | Show current state |
| `/config` | Adjust presentation and access settings |
| `/stop` | Stop current run |
| `/help` | Help card |

## Multiple agents / profiles

```bash
lark-channel-bridge start --profile claude --agent claude
lark-channel-bridge start --profile codex  --agent codex
```

## License

[MIT](./LICENSE)

<img src="./assets/feedback-group-qr.png" alt="Feedback group QR code" width="360">

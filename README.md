# Session status colors

A [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) plugin that colors each session name in the left sidebar by its state.

| State | Color |
| --- | --- |
| Waiting for your decision (approval, plan review, question) | Amber |
| Latest turn ended with an error, was blocked, or hit the output limit; goal blocked; needs a format migration | Red |
| Running, including subagents and provider retries | Blue |
| Finished in the background and not opened yet | Green |
| Idle, stopped, archived | Default |

A pending decision outranks a fault, which outranks running work, which outranks an unopened completion. A session that has a fault also shows a red dot at the end of its row and a line naming the fault on its hover card, whatever color its title has.

## Install

In DeepSeek Harness, open **Plugins** > **Add plugin**, paste the repository address, and install:

```
https://github.com/MaGonglei/dsh-session-status-colors
```

A local checkout works too: paste the absolute path of the directory instead.

To remove it, turn the plugin off or uninstall it in **Plugins**.

## How it works

- The Host half registers one session projection (`localSessionHealth`) that folds `turn/start`, `turn/end`, `llm/retry`, and `llm/retry-started`, and reports the result through the session list.
- The Client half registers one entry in the Session row's trailing slot and one in its hover card. The trailing entry colors the row's title through a scoped style rule.

Colors come from the host's theme tokens, so light and dark both read correctly. There is nothing to configure.

## Limits

- Only the main sidebar list is colored. Search result rows have no row key and keep the default color.
- A failed turn stays red until its session is opened or a new turn starts; the durable log keeps the failure, so the alarm has to end when the user reads it.
- The red dot is hidden while the row is hovered or its menu is open; the title color and the hover-card line stay.
- A session that is not currently mounted reads its state from the persisted projection cache; a session whose cache has no entry shows no fault.
- The title color depends on the host row markup carrying `data-row-key="session:<id>"`. If a future host version changes it, titles fall back to the default color.

Verified against DeepSeek Harness 0.2.2-rc.5.

## License

[MIT](LICENSE)

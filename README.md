# master-prompt-bar

**Deutsch:** [Einfache Anleitung zum Installieren](ANLEITUNG.md)

A Claude Code mod that adds one bar above the prompt box, in the terminal and in the Desktop app:

```
◑ context 42%   ◕ 5h 62%   ● 7d 90%   ● cache warm 48m left   [ Master prompt ]
```

- **Rings**: how full the context window is, and how much of the 5-hour and 7-day usage limits is used. Green under 60%, amber under 85%, red above. The Desktop app draws real rings; the terminal draws ring glyphs (○ ◔ ◑ ◕ ●).
- **Prompt cache**: `warm` with the minutes left until it expires, or `cold`. The figure is Claude Code's own expiry time for the cache (one hour after the last request on a 1-hour cache), refreshed every 15 seconds.
- **Master prompt**: press it (or focus the bar and press `m`) to rewrite the draft in the prompt box into a stronger, more ambitious prompt. The rewrite goes back into the box, unsent, so you can read and edit it first. If you edit the draft while the rewrite runs, your edits are kept.

The bar only reads Claude Code's own numbers (`$.session.usage()`): it makes no model calls. Only a press of Master prompt calls the model, once, on the session's model.

Figures Claude Code has not reported yet show as `–` (context before the first reply; the 5h/7d limits off a Claude subscription).

## Install

You need [Git](https://git-scm.com/downloads) installed: Claude Code uses it to fetch the mod.

From a shell:

```
claude plugin install master-prompt-bar --marketplace Joko686/master-prompt-bar
```

Or at the prompt of a Claude Code terminal session:

```
/plugin install master-prompt-bar --marketplace Joko686/master-prompt-bar
```

Answer `y` if asked to add the marketplace, and pick the user scope if asked. The bar then loads in every new terminal session and in the Desktop app's Code tab.

In the Desktop app, without a terminal: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `Joko686/master-prompt-bar`, then **Add plugin**.

The 5h and 7d rings need a Claude subscription. Each press of Master prompt is one model call and counts towards your own usage.

### From a local copy

```
claude plugin install master-prompt-bar --marketplace "C:\path\to\master-prompt-bar"
```

Keep the folder where it is: the mod is read from it. To try it without installing: `claude --plugin-dir "C:\path\to\master-prompt-bar"`.

## Uninstall

```powershell
claude plugin uninstall master-prompt-bar
```

## Tests

```powershell
claude plugin test "C:\path\to\master-prompt-bar"
```

## License

[MIT](LICENSE)

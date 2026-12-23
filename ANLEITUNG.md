# Master-Prompt-Leiste installieren (Windows)

Die Leiste erscheint in Claude Code über dem Eingabefeld. Sie zeigt deine Limits, wie lange der Cache noch warm ist, und den Button **Master prompt**, der deinen Entwurf in einen besseren Prompt umschreibt.

Du brauchst kein GitHub-Konto und musst hier nichts herunterladen.

## 1. Git installieren

Claude holt sich die Leiste mit dem Programm Git. Falls du es noch nicht hast: Startmenü öffnen, **PowerShell** eintippen, öffnen und diese Zeile einfügen:

```powershell
winget install --id Git.Git -e
```

Danach PowerShell und Claude einmal ganz schließen und neu öffnen.

## 2. Leiste installieren

**Mit PowerShell:**

```powershell
claude plugin install master-prompt-bar --marketplace Joko686/master-prompt-bar
```

**Oder in der Claude-Desktop-App** (Tab „Code“), falls PowerShell den Befehl `claude` nicht kennt:

1. Neben dem Eingabefeld auf **+** klicken, dann auf **Plugins**.
2. **Add marketplace** wählen und `Joko686/master-prompt-bar` eingeben.
3. **Add plugin** anklicken.

## 3. Neue Session starten

Starte in Claude Code eine neue Session. Die Leiste ist jetzt über dem Eingabefeld.

## So benutzt du den Button

Schreib einen groben Entwurf ins Eingabefeld und klick auf **Master prompt**. Der bessere Prompt steht dann im Feld. Abschicken musst du ihn selbst.

Jeder Klick zählt zu deinem eigenen Claude-Limit. Die Anzeigen `5h` und `7d` gibt es nur mit einem Claude-Abo.

## Wieder entfernen

```powershell
claude plugin uninstall master-prompt-bar
```

# Idealo development notes

- The public idealo.at site can return HTTP 403 to command-line and headless clients. Test the same-origin request in Chrome. Pause on access errors and respect rate limits.
- The web search tool can return plain text. Check the return type before reading structured fields.

- The default SSH remote lacks a verified GitHub host key on this machine. Use the HTTPS remote with the GitHub CLI credential helper.
- Use Get-Content -AsByteStream for binary input in PowerShell 7.

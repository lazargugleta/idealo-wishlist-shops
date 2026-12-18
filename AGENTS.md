# Idealo development notes

- Geizhals renders its comparison in a temporary dialog. Use the offline fixture to test list changes. Stop live checks on HTTP 429.

- When Vercel cannot find a visible GitHub repository, check its GitHub login connection. The Git namespaces API needs personal scope (`-q 'teamId='` in the Vercel CLI). A 401 can look like a missing repository during linking.

- Chromium can reject cross-origin font preloads from a local file URL. Use the local CSS font declaration for the offline website tests.

- On Windows, Firefox child processes can hold temporary test profile files briefly after the main process exits. Wait for them to release their handles before cleaning up a test profile.

- The public idealo.at site can return HTTP 403 to command-line and headless clients. Test the same-origin request in Chrome. Pause on access errors and respect rate limits.
- The web search tool can return plain text. Check the return type before reading structured fields.

- The default SSH remote lacks a verified GitHub host key on this machine. Use the HTTPS remote with the GitHub CLI credential helper.
- Use Get-Content -AsByteStream for binary input in PowerShell 7.
- The GitHub connector can return 404 on newly created private repositories. Confirm access with gh repo view and use the authenticated GitHub CLI for the PR.
- Chrome's native Windows folder picker may report inaccessible control IDs. Verify the focused field visually and use keyboard navigation.
- A wishlist may contain direct retailer offers and unavailable products. Neither should prevent a completed scan from refreshing.
- If Chrome's accessibility capture times out during a live test, verify the window visually and avoid taking focus while the user is working.
- Offline grid fixtures need Idealo's relative positioning on each tile. Otherwise all absolute selection controls overlap.
- Chrome may confirm tab creation before Playwright exposes the pages. Register page listeners before clicking the shop button and wait for the expected pages.
- Browser-initiated tabs can bypass Playwright routes. Disable external name resolution in the fixture browser and assert the navigation timing URL since the error page hides it. Give direct-offer fixtures distinct product titles as used by the live list.
- Parfum-Zentrum can redirect a cart addition to the referring product. Read the cart again to verify the result. Retrying the add can double the quantity.
- Native cart submissions can replace the page before the extension receives a reply. Verify the resulting cart row without repeating the click. In live test logs, a navigation request can arrive before its frame exists. Use the request URL instead of request.frame().

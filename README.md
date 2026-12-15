# Idealo Wishlist Shops

A Chrome extension for the Austrian [Idealo Merkzettel](https://www.idealo.at/wishlist/at). It adds the cheapest seller found to each card. The default comparison uses the total for one unit with shipping.

## Install

1. Keep the unpacked `extension` folder in a permanent location. If you have the release ZIP, extract it first.
2. Open `chrome://extensions` in Chrome. Turn on **Developer mode** and click **Load unpacked**.
3. Select the folder that contains `manifest.json`. Reload your Idealo wishlist and open a list.

## Compare

- Click **Shops prüfen**. Keep the tab open. The extension requests one product page at a time and waits 1.4 seconds between requests. A list of 69 items takes at least 95 seconds.
- Use **Alle Shops** to show the products for which one seller wins. **Nach Shop gruppieren** puts sellers with the most wins first. This only changes your view. Your saved items stay in place.
- Switch between **Inkl. Versand** and **Ohne Versand** without another scan. **Gutschein** flags a price that may require a coupon. Move the pointer over a result to see its check time.
- Click **Anhalten** to pause or **Weiter prüfen** to check missing products. **Aktualisieren** rechecks a completed list. If the site limits access, wait before continuing. Open the product to verify an offer before buying.

## Limits and privacy

The comparison covers the offers present in each product page's initial HTML. Extra pages, interactive variants, personalised delivery charges and combined basket discounts can change the best choice. Items with no known delivered price stay unresolved in shipping mode. The seller filter includes winning offers only. It does not show every other product a shop stocks.

**Einzelangebot** means a card leads to one retailer without a comparison page. Check shipping at that shop. Items marked **Kein Angebot verfügbar** have no current offer. Both stay under **Ohne Ergebnis** and do not prevent refreshing the other prices.

This extension runs only on `https://www.idealo.at/wishlist/*`. It reads product links or image IDs from the current list and requests product pages from the same site. It does not send data to a separate service, open merchant links automatically or edit the list. Chrome's local extension storage holds product IDs, the best offers and timestamps. On page load, it discards entries older than one hour. Uninstalling clears that storage.

## Test

Run `node test/extension.cjs` with Playwright Core and its Chromium browser available. Set `PWCORE` to an existing absolute module directory if needed. The test uses an isolated profile, local fixtures and intercepted requests. No build step or runtime packages are needed.

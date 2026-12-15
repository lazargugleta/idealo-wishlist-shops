# Idealo Wishlist Shops

A Chrome extension for the Austrian [Idealo Merkzettel](https://www.idealo.at/wishlist/at). It adds the cheapest seller found to each card. The default comparison uses the total for one unit with shipping.

It works across categories that use Idealo's standard product and offer pages. For heavy or oversized products, check per-item, freight and multi-parcel charges with the shop.

## Install

1. Keep the unpacked `extension` folder in a permanent location. If you have the release ZIP, extract it first.
2. Open `chrome://extensions` in Chrome. Turn on **Developer mode** and click **Load unpacked**.
3. Select the folder that contains `manifest.json`. Reload your Idealo wishlist and open a list.

## Compare

- Click **Shops prüfen**. Keep the tab open. The extension requests one product page at a time and waits 1.4 seconds between requests. A list of 69 items takes at least 95 seconds.
- Use **Alle Shops** to show the products for which one seller wins. **Nach Shop gruppieren** puts sellers with the most wins first. This only changes your view. Your saved items stay in place.
- Switch between **Inkl. Versand** and **Ohne Versand** without another scan. **Gutschein** flags a price that may require a coupon. Move the pointer over a result to see its check time.
- Click **Anhalten** to pause or **Weiter prüfen** to check missing products. **Aktualisieren** rechecks a completed list. If the site limits access, wait before continuing. Open the product to verify an offer before buying.
- Click **Zum Shop** to open the seller's page for the listed offer in a new tab. **Alle Angebote** opens the Idealo comparison. Hover over a shortened seller name for its full label. After upgrading, use **Aktualisieren** to add links to older cached cards.

## Pick a basket

1. Tick **Auswählen** on the cards you want, then click **Warenkorb berechnen**. You can skip the full list scan. Only selected products without recent basket data need a new request.
2. Read the recommended products, item prices, postage and subtotal for each seller. The comparison uses one unit per selected product. Savings compare this plan with buying each product separately at its cheapest delivered price under the same rules. Click **Zum Shop** beside each perfume for the recommended offer. The perfume name opens the price comparison. The basket can recommend a different seller from the card.
3. Clear **Gutscheinpreise berücksichtigen** to exclude offers that require coupons. Verify voucher eligibility at checkout. Discounts may not combine.
4. Open **Versandkosten und Grenzen bearbeiten**. Enter a flat fee in **Versand** or leave it blank for the highest individual postage. Enter a threshold in **Ab** and a reduced fee in **Dann** (0 for free shipping). Clear **Ab** to turn off a threshold. Click **Speichern und neu berechnen** to save for this shop across all wishlists in this Chrome profile. The base fee and threshold settings can be edited independently.
5. **Gespeichert** marks a shop with saved settings. To restore its detected rates on all lists, click **Zurücksetzen** next to that shop and then **Speichern und neu berechnen**. Reopen an existing basket to pick up changes saved in another tab. The cards still show Idealo's single-item quotes.
6. Press Escape to return to the list. Chrome remembers your checks separately for each wishlist in this profile, including after a browser restart. **Auswahl löschen** clears the saved selection for that list and keeps your shop rules. One-off product details entered for **Einzelangebot** reset on reload.

Click **Alle öffnen (N)** next to a shop name to open its recommended products in separate background tabs in the same Chrome window. The basket stays open. The count includes each available shop link once. Items marked **Kein Shoplink** are skipped. The status shows how many tabs Chrome created. It cannot verify whether each retailer still has the offer.

The extension reads free shipping thresholds from the listed offers. For Austria it also uses the published [Parfimo](https://www.parfimo.at/agb/) and [Deloox](https://www.deloox.at/kundenservice.php) rules when the offer does not specify a threshold. Below a threshold, or if none is known, it charges the highest individual postage in each seller group once. It uses discounted item totals for eligibility. A marketplace merchant and its platform form one group. For direct listings, enter the seller name exactly as displayed on other cards to combine the shipping.

The calculation checks alternative sellers, including those that win no single product. It uses integer cents and a branch-and-bound search. **Günstigste Kombination** means the minimum was proved for the loaded offers and modeled rates. When the search budget runs out, **Beste gefundene Kombination** indicates an estimate that may improve with a longer search. Missing prices block the total until resolved or deselected.

Shop buttons follow Idealo's offer-specific redirect, which can expire. Refresh prices if needed. If Idealo has no usable link, the basket shows **Kein Shoplink**. For a manually entered single offer you can supply an HTTPS product URL when needed. Check the seller, variant and price before adding an item to the retailer's cart. The extension never adds items or submits an order.

## Limits and privacy

The comparison covers the offers present in each product page's initial HTML. Extra pages, interactive variants, personalised delivery charges and basket promotions can change the best choice. The seller filter includes winning offers only. A merchant may ship multiple parcels or apply other rules. Check the actual total before ordering.

**Einzelangebot** means a card leads to one retailer without a comparison page. Check shipping at that shop. Items marked **Kein Angebot verfügbar** have no current offer. Both stay under **Ohne Ergebnis** and do not prevent refreshing the other prices.

This extension runs only on `https://www.idealo.at/wishlist/*`. It reads product links or image IDs from the current list and requests product pages from the same site. It does not send data to a separate service, open merchant links automatically or edit the list. Chrome's local extension storage holds product IDs, offer prices, Idealo offer links, shop names, delivery information and timestamps. On page load, it discards price results older than one hour. Selections use the wishlist path and product IDs (titles for direct offers). Saved shipping rates use the exact shop name, including the marketplace where applicable. Both remain in the Chrome profile until cleared. Uninstalling clears that storage.

## Test

Run `node test/basket.cjs` for the pricing checks and `node test/extension.cjs` with Playwright Core and its Chromium browser available for the interaction checks. Set `PWCORE` to an existing absolute module directory if needed. The browser test uses an isolated profile, local fixtures and intercepted requests. No build step or runtime packages are needed.

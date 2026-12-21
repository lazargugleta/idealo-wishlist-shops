# Wishlist Shops

[Try the demo](https://wishlist-shops.vercel.app/) · [Download version 1.8.0](https://github.com/lazargugleta/idealo-wishlist-shops/releases/tag/v1.8.0) · [Privacy](PRIVACY.md)

Select items, compare sellers and see what you would pay including delivery. The demo and screenshots use fictional offers. The extension controls are in German.

## Which lists work?

| Website | How to compare |
| --- | --- |
| [idealo.at](https://www.idealo.at/wishlist/at) and [idealo.de](https://www.idealo.de/wishlist/de) | Choose **Shops prüfen** to load product offers. Filter by seller or tick **Nach Shop gruppieren** to group items. |
| [Geizhals.at](https://geizhals.at/wishlists) and [Geizhals.de](https://geizhals.de/wishlists) | Run **Günstigste Anbieter für alle Produkte ermitteln** on Geizhals. Choose **Angebote im Shopvergleich ansehen** in its results to reuse them for a smaller basket. |
| [Amazon.de](https://www.amazon.de/hz/wishlist/ls) | Open a list, scroll to load the items you want, then expand **Shopvergleich**. Check the seller and shipping. Use **Angebot ergänzen** to fill gaps or compare another offer. |

Geizhals [already compares whole lists](https://blog.geizhals.at/2019/05/20/smart-shopping-mit-geizhals-teil-2/). Use its own filters to set the maximum number of shops and delivery preferences. Wishlist Shops compares only offers present in those results or added by you. It remembers your selection, applies your shipping rules and can open a whole shop’s offers at once.

<details>
<summary>See Geizhals results grouped by shop</summary>

![Geizhals offers for two items, grouped by seller with prices including delivery](docs/geizhals.png)

</details>

On Amazon, a list price alone does not identify a seller or include delivery. Check the product page and enter the actual shipping fee, including **0** for confirmed free delivery. A standard Amazon product link may open a different seller. Add an exact HTTPS offer link when available. Neither Amazon nor Geizhals triggers background product requests.

<details>
<summary>See where to add Amazon shipping</summary>

![Amazon list with one incomplete offer and the input fields for seller, price, shipping and link](docs/amazon.png)

</details>

**Test coverage.** Geizhals.at and Amazon.de were tested with public lists. Geizhals.de loaded a public list but its live comparison could not be verified. Idealo.de and the German Geizhals comparison were tested with offline samples. Layout changes, unsupported list views and unavailable offers can leave gaps.

## Install

**Mozilla Firefox** — [Install from Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/merkzettel-shopvergleich/). Select **Add to Firefox** and confirm the installation. The extension stays installed when you restart Firefox.

**Microsoft Edge** — [Install from Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/merkzettel-%C2%B7-shopvergleic/fhgpkejjgofgaiamcakakfhdoihmgbkh). Select **Get** and confirm the installation. The store version supports all five wishlist sites.

### Manual install 1.8.0 for all five sites

1. Download the [Chrome and Edge ZIP](https://github.com/lazargugleta/idealo-wishlist-shops/releases/download/v1.8.0/Idealo-Wishlist-Shops-Chrome-1.8.0.zip). Extract it to a permanent folder.
2. Open **chrome://extensions** or **edge://extensions**, enable **Developer mode** and click **Load unpacked**.
3. Choose the folder containing `manifest.json` (`extension` in this repository). Reload your wishlist.

On Firefox desktop 140 or later, download the [Firefox ZIP](https://github.com/lazargugleta/idealo-wishlist-shops/releases/download/v1.8.0/Idealo-Wishlist-Shops-Firefox-1.8.0.zip). Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and select the ZIP. Firefox removes temporary installations when you restart it.

When upgrading from 1.6.0, allow access to the additional wishlist pages you want to use. The cart helper can also request access to a shop when you choose to add items.

**Before scanning Idealo**, obtain permission for automated access. Section 10.2 of the [Austrian](https://www.idealo.at/legal/agb) and [German](https://www.idealo.de/legal/agb) terms prohibits it. This project is independent.

## 1. Choose your items

The wishlist starts with **Ohne Versand** to compare item prices. Switch to **Inkl. Versand** to compare prices with delivery. The basket includes shipping in both modes.

Tick **Auswählen** and click **Warenkorb berechnen**. On Idealo, this loads just the selected products if needed. Keep the tab open.

![Sample wishlist with Iris and Ambra selected and the Warenkorb berechnen button below the cards](docs/wishlist.png)

## 2. Compare the total

In this example, Ambra costs €1 more at Duftgarten. Buying both perfumes there qualifies for free shipping. **You save €7.80** compared with ordering separately.

![Duftgarten sells both items for €51 delivered. Separate orders cost €58.80.](docs/basket.png)

Tick **Nur ein Shop** to buy everything from one seller. The basket shows the difference from the best combination it found across shops, including shipping. If no seller has every item in the loaded offers, untick the box to see the split order.

Click **Zum Shop** for one item or **Alle öffnen (2)** for both in separate tabs.

### From a wishlist to a shop’s cart

1. Choose **Zum Warenkorb** beside a shop. Check off anything already in its cart. Most shops cannot report existing quantities to the extension.
2. Select **In den Warenkorb** and allow access to that shop. The helper follows your offers in one tab and attempts to add one of each remaining item. It looks for a clear product match, an add button and confirmation from the shop.
3. If a product needs a size, the seller is unclear or the shop does not confirm an addition, check the shop tab before continuing. Use the linked checklist for marketplaces and unsupported shops. Verify the final contents, prices, shipping and coupons before ordering.

The helper works across product categories. Automatic transfer depends on the shop’s layout. For parfum-zentrum.de with complete Idealo links, **In den Warenkorb** opens the cart directly and skips existing items. The extension never places an order.

An offer listed as **notino.de** can open **notino.at**. The helper asks for access to both and keeps the basket on the first confirmed storefront. Check the country, delivery costs and product details there. Other cross-domain redirects require a manual check. If a shop asks for verification, check its cart before trying again. An item may already be there.

## 3. Save a shop’s shipping rules

Open **Versandkosten und Grenzen bearbeiten**. For €4.90 shipping and free delivery from €50, enter **4,90** under **Versand**, **50,00** under **Ab** and **0,00** under **Dann**.

![The saved Duftgarten rule with its three amounts, Zurücksetzen and the save button](docs/shipping.png)

Click **Speichern und neu berechnen**. The rule applies to baskets across all your wishlists on that website. To restore one shop’s defaults, click **Zurücksetzen** beside it and save again.

<details>
<summary>What does the browser remember?</summary>

The extension saves selections by website and list, and shipping rules by website and seller. **Auswahl löschen** clears only the current selection. Manually entered offers reset on reload.

Idealo offers are cached locally for one hour. Other sites’ offers stay on the page. It has no separate tracking service. Uninstalling clears the saved data. Read the [privacy notice](PRIVACY.md).

</details>

<details>
<summary>Why might checkout cost more?</summary>

The basket uses one of each selected item and only the offers it can load. By default, it counts the highest shipping charge once per shop and applies known discounts. Large parcels, coupon restrictions and changing prices can affect checkout. **Beste gefundene Kombination** means the search reached its time limit.

Use **Aktualisieren** for fresh offers. If Idealo limits access, pause and wait.

</details>

<details>
<summary>Developer tests</summary>

Run `node test/basket.cjs` and `node test/extension.cjs`, then `node test/lists.cjs`. Browser tests use Playwright Core and Chromium with local sample data. Set `PWCORE` to the installed module directory if needed.

Run `node build-firefox.cjs` to create `dist/firefox` from the shared source. Use `web-ext lint --source-dir dist/firefox` and `web-ext build --source-dir dist/firefox` to validate and package it.

Run `node scripts/build-site.cjs` to assemble the [website](site/) in `dist/site`. Run `node test/site.cjs` to check the demo and browser guides. The website uses the same basket calculator as the extension, [Inter](https://github.com/rsms/inter) under the [SIL Open Font License](site/Inter-LICENSE.txt), and [browser logos](https://github.com/alrra/browser-logos) that belong to their respective owners.

For store updates, see the [release guide](docs/releases.md).

</details>

Released under the [MIT license](LICENSE).

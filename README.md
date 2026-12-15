# Idealo Wishlist Shops

Compare sellers on your [idealo.at wishlist](https://www.idealo.at/wishlist/at). Select several items to find a cheaper basket including delivery to Austria. The screenshots use fictional products, shops and prices.

## Install in Chrome

1. Extract the ZIP and keep the folder on your computer.
2. Open `chrome://extensions`, enable **Developer mode** and click **Load unpacked**.
3. Choose the folder containing `manifest.json` (`extension` in this repository). Reload your wishlist.

## 1. Choose your items

Click **Shops prüfen** to compare the full list. Keep the tab open. **Inkl. Versand** includes shipping. Filter with **Alle Shops** or tick **Nach Shop gruppieren** to group items by their cheapest seller.

For a quick basket, skip the full scan. Tick **Auswählen** on the items you want and click **Warenkorb berechnen**.

![Sample wishlist with Iris and Ambra selected and the Warenkorb berechnen button below the cards](docs/wishlist.png)

## 2. Compare the total

In this example, Ambra costs €1 more at Duftgarten. Buying both perfumes there qualifies for free shipping. **You save €7.80** compared with ordering separately.

![Duftgarten sells both items for €51 delivered. Separate orders cost €58.80.](docs/basket.png)

Click **Zum Shop** for one item or **Alle öffnen (2)** for both in separate tabs. Check the final price and coupons at the shop. The extension never adds items to a cart or places orders.

## 3. Save a shop’s shipping rules

Open **Versandkosten und Grenzen bearbeiten**. For €4.90 shipping and free delivery from €50, enter **4,90** under **Versand**, **50,00** under **Ab** and **0,00** under **Dann**.

![The saved Duftgarten rule with its three amounts, Zurücksetzen and the save button](docs/shipping.png)

Click **Speichern und neu berechnen**. The rule applies to baskets across all your wishlists. To restore one shop’s defaults, click **Zurücksetzen** beside it and save again.

<details>
<summary>What does Chrome remember?</summary>

Chrome saves selections per wishlist and shipping rules per shop in this profile. **Auswahl löschen** clears only the current selection. One-off **Einzelangebot** details reset on reload.

The extension requests product pages from idealo.at and caches offers locally for one hour. It has no separate tracking service. Uninstalling clears the saved data.

</details>

<details>
<summary>Why might checkout cost more?</summary>

The basket uses one of each selected item and only the offers it can load. By default, it counts the highest shipping charge once per shop and applies known discounts. Large parcels, coupon restrictions and changing prices can affect checkout. **Beste gefundene Kombination** means the search reached its time limit.

Use **Aktualisieren** for fresh offers. If Idealo limits access, pause and wait. Review [Idealo’s terms](https://www.idealo.at/legal/agb) on automated access before use.

</details>

<details>
<summary>Developer tests</summary>

Run `node test/basket.cjs` and `node test/extension.cjs`. The latter uses Playwright Core and Chromium with local sample data. Set `PWCORE` to the installed module directory if needed.

</details>

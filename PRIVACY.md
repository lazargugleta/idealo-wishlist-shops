# Privacy notice for Merkzettel · Shopvergleich

This independent extension reads wishlist items on these HTTPS pages.

- `www.idealo.at/wishlist/*` and `www.idealo.de/wishlist/*`
- `geizhals.at/wishlists/*` and `geizhals.de/wishlists/*`
- `www.amazon.de/hz/wishlist/ls/*` and `www.amazon.de/registry/wishlist/*`

It uses product IDs, titles, links, availability, sellers, prices and shipping details. It has no analytics, advertising SDK or developer-operated server.

## What leaves your browser

On Idealo, starting or refreshing a comparison or calculating a basket with missing offers requests product pages from the same Idealo site. These requests include product URLs and IDs. Idealo receives normal request information such as your IP address, browser headers and applicable session cookies. The extension does not read passwords or export cookies.

On Geizhals and Amazon, the extension reads the current list and any Geizhals results loaded by you. It makes no automatic product requests. It does not send offers, selections or shipping rules to another wishlist website.

Opening a product, seller or shipping link navigates to the destination, sometimes through an Idealo or Geizhals redirect. The destination receives ordinary web requests. Opening a group sends a request for each linked product. Check manually entered URLs before opening them.

In the development build, **Zum Warenkorb** opens a local checklist. The extension passes the shop name, product titles, prices and links through temporary browser session storage. It removes the transfer data when the checklist loads. If the tab never loads, the data expires with the browser session.

**In den Warenkorb** can request optional HTTPS access for the selected shop and its www address. For notino.de offers, it also requests notino.at and www.notino.at because the offer may redirect to Austria. The browser may remember this permission until you revoke it in extension settings. The helper runs a script in the shop tab to check product details, use the shop’s own add button or cart API and verify the cart after a redirect. The shop receives normal product and cart requests in your current session. You can decline and use the links manually.

The development build also includes a script on `https://www.parfum-zentrum.de/*_z*`. It checks product IDs and purchase forms locally for the direct Idealo transfer. The extension does not save cart contents, remove items or place orders. Shop carts can persist after uninstalling the extension.

## What stays in your profile

Selections use the website, wishlist path and product IDs or direct-offer titles. Shipping rules are saved per website and seller. The original idealo.at keys are preserved. Idealo prices, sellers, postage and offer links are cached locally for one hour. Expired entries are cleared on a subsequent visit to that site. Amazon and Geizhals offers and manual entries stay in the current page and reset on reload.

Use **Auswahl löschen** to clear a selection. Use **Zurücksetzen** and **Speichern und neu berechnen** to remove a shop rule. Uninstall the extension to clear its local storage. These actions leave your accounts unchanged.

For questions, use the [project issue tracker](https://github.com/lazargugleta/idealo-wishlist-shops/issues). Issues are public. Omit private wishlist URLs and account information.

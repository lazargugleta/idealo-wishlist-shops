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

The development build has a script on product pages matching `https://www.parfum-zentrum.de/*_z*`. It checks the product ID and purchase form locally. Only **In den Warenkorb** starts a cart transfer. It follows the selected Idealo offers for that shop in one tab and uses the shop’s own session to read the cart and add missing products. The extension does not save cart contents, remove items or place orders. The shop keeps its cart even if you uninstall the extension.

## What stays in your profile

Selections use the website, wishlist path and product IDs or direct-offer titles. Shipping rules are saved per website and seller. The original idealo.at keys are preserved. Idealo prices, sellers, postage and offer links are cached locally for one hour. Expired entries are cleared on a subsequent visit to that site. Amazon and Geizhals offers and manual entries stay in the current page and reset on reload.

Use **Auswahl löschen** to clear a selection. Use **Zurücksetzen** and **Speichern und neu berechnen** to remove a shop rule. Uninstall the extension to clear its local storage. These actions leave your accounts unchanged.

For questions, use the [project issue tracker](https://github.com/lazargugleta/idealo-wishlist-shops/issues). Issues are public. Omit private wishlist URLs and account information.

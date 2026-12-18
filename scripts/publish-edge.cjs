'use strict';
const {readFileSync} = require('node:fs');
const {setTimeout: wait} = require('node:timers/promises');

// Microsoft Edge Add-ons API v1.1 uses the /v1/ endpoint and API key headers.
const product = '6dcf8e9d-d5af-4e40-a73c-05a23d2be598';
const submissions = 'https://api.addons.microsoftedge.microsoft.com/v1/products/' + product + '/submissions';

async function publish(zip, credentials, request = fetch, delay = wait) {
  const {EDGE_CLIENT_ID, EDGE_API_KEY} = credentials;
  if (!EDGE_CLIENT_ID || !EDGE_API_KEY) throw Error('Missing Edge credentials');
  const headers = {Authorization: 'ApiKey ' + EDGE_API_KEY, 'X-ClientID': EDGE_CLIENT_ID};

  async function submit(url, type, body) {
    const response = await request(url, {
      method: 'POST', headers: {...headers, 'Content-Type': type}, body, redirect: 'error'
    });
    if (response.status !== 202) throw Error('Edge submission HTTP ' + response.status);
    // Location is an operation ID. Never forward credentials to a returned URL.
    const id = response.headers.get('location')?.split('/').pop();
    if (!id || !/^[a-z0-9_-]+$/i.test(id)) throw Error('Missing or invalid Edge operation ID');
    for (let attempt = 0; attempt < 60; attempt++) {
      await delay(10000);
      const result = await request(url + '/operations/' + id, {headers, redirect: 'error'});
      if (!result.ok) throw Error('Edge status HTTP ' + result.status);
      const {status, errorCode} = await result.json();
      if (status === 'Succeeded') return;
      if (status !== 'InProgress') throw Error('Edge operation failed: ' + (errorCode || status));
    }
    throw Error('Check the operation in Partner Center before retrying');
  }

  await submit(submissions + '/draft/package', 'application/zip', zip);
  console.log('Edge accepted the package. Submitting for review.');
  await submit(submissions, 'application/json', JSON.stringify({
    notes: 'Open an Idealo (AT/DE), Geizhals (AT/DE) or Amazon.de wishlist. Shops prüfen requests Idealo offer pages. Select products and choose Warenkorb berechnen. Zum Warenkorb opens a checklist. In den Warenkorb may request access to the selected shop to add products. No purchase is made. See https://github.com/lazargugleta/idealo-wishlist-shops#readme for test steps and privacy details.'
  }));
}

module.exports = publish;
if (require.main === module) {
  publish(readFileSync('dist/edge.zip'), process.env).then(() => {
    console.log('Edge submission succeeded. Check Partner Center for certification.');
  });
}

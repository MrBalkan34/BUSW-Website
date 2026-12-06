// BUSW — shows the "from" prices on the Services page.
//
// The numbers are not written here or in the page: js/pricing-data.js is generated from the Website Builder's price
// catalogue (apps/website-builder/tools/update-site-prices.mjs). A block is revealed only when every price it needs is
// present, so a missing or out-of-date data file shows no price at all rather than a wrong one.

(function () {
  var data = window.BUSW_PRICES;
  if (!data || !data.prices) {
    return;
  }
  var blocks = document.querySelectorAll("[data-price-item]");
  for (var i = 0; i < blocks.length; i += 1) {
    var block = blocks[i];
    var prices = data.prices[block.getAttribute("data-price-item")];
    var cells = block.querySelectorAll("[data-price-region]");
    var complete = !!prices && cells.length > 0;
    for (var j = 0; complete && j < cells.length; j += 1) {
      complete = typeof prices[cells[j].getAttribute("data-price-region")] === "string";
    }
    if (!complete) {
      continue;
    }
    for (var k = 0; k < cells.length; k += 1) {
      cells[k].textContent = prices[cells[k].getAttribute("data-price-region")];
    }
    block.hidden = false;
  }
})();

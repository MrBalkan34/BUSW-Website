// BUSW — WhatsApp contact.
//
// >>> TO TURN WHATSAPP ON, SET THE NUMBER BELOW. <<<
// Digits only, with the country code, no "+", spaces or dashes. For a Turkish mobile number 0555 123 45 67 that is
// "905551234567". While it is empty, every WhatsApp link on the site stays hidden, so no visitor ever sees a dead link.
var BUSW_WHATSAPP_NUMBER = "";

(function () {
  // Every element marked data-whatsapp (a link, or a list item holding one) is shown only when the number is valid.
  // The text the chat opens with comes from the link's data-whatsapp-text attribute, which the page translates.
  var valid = /^[1-9][0-9]{7,14}$/.test(BUSW_WHATSAPP_NUMBER);

  function apply() {
    var items = document.querySelectorAll("[data-whatsapp]");
    for (var i = 0; i < items.length; i += 1) {
      var item = items[i];
      if (!valid) {
        item.hidden = true;
        continue;
      }
      var link = item.tagName === "A" ? item : item.querySelector("a");
      if (!link) {
        continue;
      }
      var text = link.getAttribute("data-whatsapp-text") || "";
      link.setAttribute("href", "https://wa.me/" + BUSW_WHATSAPP_NUMBER + (text ? "?text=" + encodeURIComponent(text) : ""));
      item.hidden = false;
    }
  }

  apply();
  // The prefilled text follows the page's language.
  document.addEventListener("busw:languagechange", apply);
})();

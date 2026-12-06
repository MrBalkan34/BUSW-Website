// BUSW — the cookie consent banner. It reads and sets the choice through window.BUSW_CONSENT (js/consent-init.js).
//
// Accepting and declining are the same size and weight on purpose. The banner is not modal and does not take the focus when
// it first appears; it takes it only when the visitor opens it again from the footer's "Cookie settings" link. It follows
// the page's language (the <html lang> attribute, which both the site and the builders keep up to date).

(function () {
  var consent = window.BUSW_CONSENT;
  if (!consent) {
    return;
  }

  var TEXT = {
    en: {
      title: "Cookies and advertising",
      body: "We use Google Tag Manager and Google Ads to measure our advertising and to show relevant ads. They set cookies only if you accept, and nothing is loaded from Google until you choose.",
      accept: "Accept",
      decline: "Decline",
      privacy: "Privacy policy",
      status: { granted: "Your choice: accepted.", denied: "Your choice: declined.", none: "You have not chosen yet." }
    },
    tr: {
      title: "Çerezler ve reklamlar",
      body: "Reklamlarımızı ölçmek ve ilgili reklamlar göstermek için Google Tag Manager ve Google Ads kullanıyoruz. Yalnızca kabul ederseniz çerez ayarlarlar ve siz seçene kadar Google'dan hiçbir şey yüklenmez.",
      accept: "Kabul et",
      decline: "Reddet",
      privacy: "Gizlilik politikası",
      status: { granted: "Seçiminiz: kabul edildi.", denied: "Seçiminiz: reddedildi.", none: "Henüz bir seçim yapmadınız." }
    }
  };

  function words() {
    return TEXT[(document.documentElement.lang || "en").toLowerCase().slice(0, 2) === "tr" ? "tr" : "en"];
  }

  var link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "/css/consent.css";
  document.head.appendChild(link);

  var banner = document.createElement("div");
  banner.className = "busw-consent";
  banner.setAttribute("role", "dialog");
  banner.setAttribute("aria-labelledby", "busw-consent-title");
  banner.setAttribute("aria-describedby", "busw-consent-body");
  banner.hidden = true;
  banner.innerHTML =
    '<div class="busw-consent-inner">' +
    '<h2 id="busw-consent-title" tabindex="-1"></h2>' +
    '<p id="busw-consent-body"></p>' +
    '<p class="busw-consent-status" role="status"></p>' +
    '<div class="busw-consent-actions">' +
    '<button type="button" data-choice="accept"></button>' +
    '<button type="button" data-choice="decline"></button>' +
    '<a href="/privacy.html"></a>' +
    "</div></div>";

  function render() {
    var t = words();
    var state = consent.state();
    banner.setAttribute("lang", document.documentElement.lang || "en");
    banner.querySelector("h2").textContent = t.title;
    banner.querySelector("#busw-consent-body").textContent = t.body;
    banner.querySelector(".busw-consent-status").textContent = state === "granted" ? t.status.granted : state === "denied" ? t.status.denied : t.status.none;
    banner.querySelector('[data-choice="accept"]').textContent = t.accept;
    banner.querySelector('[data-choice="decline"]').textContent = t.decline;
    banner.querySelector("a").textContent = t.privacy;
  }

  function show(takeFocus) {
    render();
    banner.hidden = false;
    if (takeFocus) {
      banner.querySelector("h2").focus();
    }
  }

  function hide() {
    banner.hidden = true;
  }

  banner.addEventListener("click", function (event) {
    var button = event.target.closest ? event.target.closest("button[data-choice]") : null;
    if (!button) {
      return;
    }
    if (button.getAttribute("data-choice") === "accept") {
      consent.accept();
    } else {
      consent.decline();
    }
    hide();
  });

  banner.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && consent.state() !== null) {
      hide();
    }
  });

  // "Cookie settings" in the footer (and on the privacy page) opens the banner again.
  document.addEventListener("click", function (event) {
    var opener = event.target.closest ? event.target.closest("[data-consent-open]") : null;
    if (opener) {
      event.preventDefault();
      show(true);
    }
  });

  // The words follow the page's language when it changes.
  new MutationObserver(function () {
    if (!banner.hidden) {
      render();
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  function ready() {
    document.body.appendChild(banner);
    if (consent.state() === null) {
      show(false);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ready);
  } else {
    ready();
  }
})();

// BUSW — cookie consent state and the Google tag loader. It is the first script in <head> on every page.
//
// Nothing is loaded from Google until the visitor accepts. Until then Google Consent Mode v2 is set to "denied" for
// everything except security, and Google Tag Manager is not requested at all. The visitor's choice is kept in
// localStorage and lasts a year. js/consent.js draws the banner and handles the footer's "Cookie settings" link.
//
// Google's install page for a web container shows the head block as an async gtm.js script plus
// "window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date());".
// The loader below is that same block, run only after consent, with the consent defaults set first (Google: the default
// command must run before the tag loads).

(function () {
  var CONTAINER = "GTM-NSQ73H8C";
  var KEY = "busw.consent";
  var MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;

  var GRANTED = {
    ad_storage: "granted",
    ad_user_data: "granted",
    ad_personalization: "granted",
    analytics_storage: "granted",
    functionality_storage: "granted",
    personalization_storage: "granted",
    security_storage: "granted"
  };
  var DENIED = {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "denied",
    functionality_storage: "denied",
    personalization_storage: "denied",
    security_storage: "granted"
  };

  window.dataLayer = window.dataLayer || [];
  function gtag() {
    window.dataLayer.push(arguments);
  }
  window.gtag = gtag;

  // Denied until the visitor says otherwise. This runs before anything from Google can.
  gtag("consent", "default", DENIED);

  // "granted", "denied", or null when there is no choice yet, it has expired, or storage is unavailable.
  function read() {
    try {
      var raw = window.localStorage.getItem(KEY);
      if (!raw) {
        return null;
      }
      var saved = JSON.parse(raw);
      if (!saved || (saved.choice !== "granted" && saved.choice !== "denied")) {
        return null;
      }
      if (Date.now() - Date.parse(saved.at) > MAX_AGE_MS) {
        return null;
      }
      return saved.choice;
    } catch (error) {
      return null;
    }
  }

  function write(choice) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ choice: choice, at: new Date().toISOString() }));
    } catch (error) {
      // Storage can be blocked. The choice then applies to this page view only.
    }
  }

  var loaded = false;
  function loadTagManager() {
    if (loaded) {
      return;
    }
    loaded = true;
    gtag("js", new Date());
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtm.js?id=" + CONTAINER;
    document.head.appendChild(script);
  }

  // Google's own first-party cookies, removed when consent is withdrawn.
  function clearGoogleCookies() {
    var names = document.cookie.split(";").map(function (part) {
      return part.split("=")[0].trim();
    });
    var domains = ["", window.location.hostname, "." + window.location.hostname.replace(/^www\./, "")];
    names.forEach(function (name) {
      if (/^(_ga|_gid|_gat|_gcl_|_gac_|_dc_gtm_|_gads|_gpi)/.test(name)) {
        domains.forEach(function (domain) {
          document.cookie = name + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/" + (domain ? "; domain=" + domain : "");
        });
      }
    });
  }

  var listeners = [];
  function notify() {
    var state = read();
    listeners.forEach(function (listener) {
      listener(state);
    });
  }

  window.BUSW_CONSENT = {
    /** "granted", "denied" or null (no choice yet). */
    state: read,
    accept: function () {
      write("granted");
      gtag("consent", "update", GRANTED);
      loadTagManager();
      notify();
    },
    decline: function () {
      var wasLoaded = loaded;
      write("denied");
      gtag("consent", "update", DENIED);
      if (wasLoaded) {
        clearGoogleCookies();
      }
      notify();
    },
    onChange: function (listener) {
      listeners.push(listener);
    },
    /** Records a conversion event for the tag container. It does nothing unless the visitor has accepted. */
    track: function (name, details) {
      if (read() !== "granted") {
        return;
      }
      var event = { event: name };
      for (var key in details) {
        if (Object.prototype.hasOwnProperty.call(details, key)) {
          event[key] = details[key];
        }
      }
      window.dataLayer.push(event);
    }
  };

  if (read() === "granted") {
    gtag("consent", "update", GRANTED);
    loadTagManager();
  }
})();

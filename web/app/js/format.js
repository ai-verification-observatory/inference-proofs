/* format.js: how the cards print a number. Adds to window.IP (data/ip.js), before any other script reads it.
   The site prints four significant figures. */
IP.sig = (x, n = 4) => x == null ? "" : Number(x).toLocaleString("en-US",
  {minimumSignificantDigits: n, maximumSignificantDigits: n});
IP.x = (x) => x == null ? "" : IP.sig(x) + "×";
IP.bytes = (b) => { if (b == null) return ""; const u = ["B", "kB", "MB", "GB", "TB"]; let i = 0;
  while (b >= 1000 && i < u.length - 1) { b /= 1000; i++; } return IP.sig(b, 3) + " " + u[i]; };
IP.dur = (s) => s == null ? "" : s < 1 ? IP.sig(s * 1000, 3) + " ms" : s < 60 ? IP.sig(s, 3) + " s"
  : s < 3600 ? IP.sig(s / 60, 3) + " min" : IP.sig(s / 3600, 3) + " h";
IP.trim = (t) => t.includes(".") ? t.replace(/0+$/, "").replace(/\.$/, "") : t;
IP.params = (p) => p >= 1e9 ? IP.trim(IP.sig(p / 1e9, 3)) + "B" : IP.trim(IP.sig(p / 1e6, 3)) + "M";

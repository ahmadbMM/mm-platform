// The site in development mode as a visitor will have it with the strict policy for scripts in force (apps/web/src/lib/
// csp-nonce.ts, STRICT_CSP=enforce): a small front before `next dev`, which has none of its own. Every page passes through with
// one nonce on its scripts and on their preloads and with the policy the live front makes, by the same function; all else
// passes as it is. Development mode's eval is let through, and nothing more. What a browser refuses it reports to the site's
// /api/csp-report, through here: written to REPORTS, a line each, when that is set.
//
//   STRICT_CSP=enforce npx playwright test -c playwright.booking.config.ts      (strict.ts puts this front before the site)
import { appendFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { connect } from "node:net";
import { randomBytes } from "node:crypto";
import { named, strictPolicy } from "../../apps/web/src/lib/csp-nonce.ts";

const PORT = Number(process.env.FRONT_PORT), SITE = Number(process.env.SITE_PORT), REPORTS = process.env.REPORTS;
const at = { host: "localhost", port: SITE };
const FRONT = `localhost:${PORT}`, BACK = `localhost:${SITE}`;
// The site believes its own address, and its forms and saves ask that a request comes from it: to it, this front is it.
const inward = (h) => { const o = { ...h, host: BACK }; for (const k of ["origin", "referer"]) if (o[k]) o[k] = o[k].replace(`//${FRONT}`, `//${BACK}`); return o; };
const outward = (h) => (h.location ? { ...h, location: h.location.replace(`//${BACK}`, `//${FRONT}`) } : h);
// Here there is no https to move a request up to, and a browser sends the newer kind of report from https alone.
const here = (policy) => policy.replace("'strict-dynamic'", "'strict-dynamic' 'unsafe-eval'").replace(/;\s*(upgrade-insecure-requests|report-to [\w-]+)(?=;|$)/g, "");
// Development mode compares each tag with what the site wrote, which holds no nonce here: it is taken off a script the
// browser is done reading (the live site's own pages are not compared).
const OFF = `(function(){var f=function(){document.querySelectorAll("script[nonce],link[nonce]").forEach(function(e){if(e.nextSibling||(e.parentNode&&e.parentNode.nextSibling)||document.readyState!=="loading")e.removeAttribute("nonce")})};new MutationObserver(f).observe(document,{childList:true,subtree:true});document.addEventListener("readystatechange",f);document.currentScript.remove()})()`;

createServer((req, res) => {
  const heard = [];
  if (REPORTS && req.url.startsWith("/api/csp-report")) { req.on("data", (d) => heard.push(d)); req.on("end", () => appendFileSync(REPORTS, Buffer.concat(heard).toString().replace(/\s+/g, " ") + "\n")); }
  const up = request({ ...at, method: req.method, path: req.url, headers: { ...inward(req.headers), "accept-encoding": "identity" } }, (r) => {
    r.headers = outward(r.headers);
    const own = String(r.headers["content-security-policy"] || ""), nonce = randomBytes(18).toString("base64");
    const strict = /text\/html/.test(r.headers["content-type"] || "") ? strictPolicy(own, nonce, true) : null;
    if (!strict) { res.writeHead(r.statusCode, r.headers); r.pipe(res); return; }
    const headers = { ...r.headers, "content-security-policy": here(strict.policy) };
    delete headers["content-length"]; delete headers.etag;
    res.writeHead(r.statusCode, headers);
    const page = `http://localhost:${PORT}${req.url}`;
    // a tag's end may come with the next piece: what follows the last "<" waits for it, and a script goes out whole (OFF
    // would take the nonce off one the browser is still reading)
    let held = "";
    let first = `<script>${OFF}</script>`; // its nonce is put on with the others
    const mark = (html) => html.replace(/<head[^>]*>/, (tag) => { const add = first; first = ""; return tag + add; }).replace(/<script(?=[\s>])[^>]*|<link(?=[^>]*\sas="script")[^>]*/g, (tag) => {
      const from = /\s(?:src|href)="([^"]*)"/.exec(tag);
      return !from || named(from[1], page, strict.sources) ? tag.replace(/^<(script|link)/, `<$1 nonce="${nonce}"`) : tag;
    });
    r.setEncoding("utf8");
    r.on("data", (d) => { held += d; const open = held.lastIndexOf("<script"), cut = open > held.lastIndexOf("</script>") ? open : held.lastIndexOf("<"); if (cut > 0) { res.write(mark(held.slice(0, cut))); held = held.slice(cut); } });
    r.on("end", () => res.end(mark(held)));
  });
  up.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end(); });
  res.on("close", () => up.destroy());
  req.pipe(up);
}).on("upgrade", (req, socket, head) => { // development mode's own socket
  const up = connect(SITE, "localhost", () => {
    up.write(`${req.method} ${req.url} HTTP/1.1\r\n${Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join("\r\n")}\r\n\r\n`);
    up.write(head); up.pipe(socket); socket.pipe(up);
  });
  up.on("error", () => socket.destroy()); socket.on("error", () => up.destroy());
}).listen(PORT);

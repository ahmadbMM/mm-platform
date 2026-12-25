// The headers a form names the database's PUBLIC key with (the website's lib/public-key.ts, the same rule): a legacy key is
// a JWT ("eyJ...") and goes both as apikey and as the Bearer token; a publishable key ("sb_publishable_...") goes in
// apikey alone, as the database refuses it as a Bearer token. `more` is added after them.
function mmKeyHeaders(key, more) {
  var h = { apikey: key };
  if (/^eyJ/.test(key)) h.Authorization = "Bearer " + key;
  for (var k in more || {}) h[k] = more[k];
  return h;
}

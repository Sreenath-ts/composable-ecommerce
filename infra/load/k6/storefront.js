import http from 'k6/http';
import { check } from 'k6';
import { Trend } from 'k6/metrics';

const config = JSON.parse(open('../config.json'));
const baseUrl = __ENV.LOADTEST_BASE_URL || config.baseUrl;
const checkoutLatency = new Trend('checkout_order_ms', true);
const JSON_HEADERS = { 'Content-Type': 'application/json' };
const SKU_PATTERN = /"sku":"([^"]+)"/g;
const SKU_PREFIX_LENGTH = '"sku":"'.length;

export const options = {
  scenarios: {
    browse: {
      executor: 'constant-vus',
      exec: 'browse',
      vus: config.browse.vus,
      duration: config.browse.duration,
    },
    cart: {
      executor: 'constant-vus',
      exec: 'cartFlow',
      vus: config.cart.vus,
      duration: config.cart.duration,
    },
    checkout: {
      executor: 'constant-vus',
      exec: 'checkoutFlow',
      vus: config.checkout.vus,
      duration: config.checkout.duration,
    },
  },
  thresholds: {
    'http_req_duration{scenario:browse}': [`p(95)<${config.thresholds.httpP95Ms}`],
    'http_req_duration{scenario:cart}': [`p(95)<${config.thresholds.httpP95Ms}`],
    checkout_order_ms: [`p(95)<${config.thresholds.checkoutP95Ms}`],
    http_req_failed: [`rate<${config.thresholds.httpFailureRate}`],
  },
};

// Credentials come from the shell and the account is created per run, so reruns never clash on email.
export function setup() {
  const email = __ENV.LOADTEST_EMAIL;
  const password = __ENV.LOADTEST_PASSWORD;
  if (!email || !password) {
    throw new Error(
      'Set LOADTEST_EMAIL and LOADTEST_PASSWORD before running the storefront script',
    );
  }
  http.post(`${baseUrl}/api/auth/register`, JSON.stringify({ email, password }), {
    headers: JSON_HEADERS,
  });
  const products = http.get(`${baseUrl}/api/catalog/products`);
  const skus = [...new Set(products.body.match(SKU_PATTERN) ?? [])].map((match) =>
    match.slice(SKU_PREFIX_LENGTH, -1),
  );
  if (skus.length === 0) {
    throw new Error('No SKUs found in the catalog; seed the isolated test database first');
  }
  return { email, password, skus };
}

// k6 resets its cookie jar every iteration, so each virtual user signs in once and reuses the session cookie.
// Signing in on every iteration would put password hashing into the cart timings.
let sessionCookie = '';

function sessionHeaders(data) {
  if (!sessionCookie) {
    const response = http.post(
      `${baseUrl}/api/auth/login`,
      JSON.stringify({ email: data.email, password: data.password }),
      { headers: JSON_HEADERS },
    );
    check(response, { 'login is 200': (r) => r.status === 200 });
    const setCookies = [].concat(response.headers['Set-Cookie'] ?? []);
    sessionCookie = setCookies.map((cookie) => cookie.split(';')[0]).join('; ');
  }
  return { ...JSON_HEADERS, Cookie: sessionCookie };
}

function skuForVu(data) {
  return data.skus[__VU % data.skus.length];
}

export function browse() {
  const response = http.get(`${baseUrl}/api/catalog/products`, { tags: { scenario: 'browse' } });
  check(response, { 'catalog is 200': (r) => r.status === 200 });
}

export function cartFlow(data) {
  const headers = sessionHeaders(data);
  const add = http.put(`${baseUrl}/api/cart/lines/${skuForVu(data)}`, JSON.stringify({ qty: 1 }), {
    headers,
    tags: { scenario: 'cart' },
  });
  check(add, { 'cart line is saved': (r) => r.status === 200 });
  const read = http.get(`${baseUrl}/api/cart`, { headers, tags: { scenario: 'cart' } });
  check(read, { 'cart is readable': (r) => r.status === 200 });
}

export function checkoutFlow(data) {
  const headers = sessionHeaders(data);
  http.put(`${baseUrl}/api/cart/lines/${skuForVu(data)}`, JSON.stringify({ qty: 1 }), { headers });
  const order = http.post(`${baseUrl}/api/orders`, null, { headers });
  checkoutLatency.add(order.timings.duration);
  check(order, { 'order is created': (r) => r.status === 201 });
}

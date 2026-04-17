/**
 * Symbol Validator
 * Validates ticker symbols and resolves common company names
 */

// Common stock symbols and their company names
const SYMBOL_MAP = {
  // Tech Giants
  apple: 'AAPL',
  microsoft: 'MSFT',
  tesla: 'TSLA',
  google: 'GOOGL',
  alphabet: 'GOOGL',
  amazon: 'AMZN',
  meta: 'META',
  facebook: 'META',
  nvidia: 'NVDA',
  netflix: 'NFLX',
  amd: 'AMD',
  intel: 'INTC',
  // Financial
  jpmorgan: 'JPM',
  'goldman sachs': 'GS',
  'bank of america': 'BAC',
  visa: 'V',
  mastercard: 'MA',
  paypal: 'PYPL',
  // Other popular
  disney: 'DIS',
  nike: 'NKE',
  walmart: 'WMT',
  'coca-cola': 'KO',
  pepsi: 'PEP',
  boeing: 'BA',
  uber: 'UBER',
  airbnb: 'ABNB',
  spotify: 'SPOT',
  coinbase: 'COIN',
  palantir: 'PLTR',
  snowflake: 'SNOW',
  shopify: 'SHOP',
  salesforce: 'CRM',
  oracle: 'ORCL',
  ibm: 'IBM',
  qualcomm: 'QCOM',
  broadcom: 'AVGO',
  adobe: 'ADBE',
  zoom: 'ZM',
  snap: 'SNAP',
  twitter: 'TWTR',
  pinterest: 'PINS',
  rivian: 'RIVN',
  lucid: 'LCID',
  sofi: 'SOFI',
  robinhood: 'HOOD',
};

// Valid ticker pattern: 1-5 uppercase letters
const TICKER_REGEX = /^[A-Z]{1,5}$/;

/**
 * Resolve user input to a valid ticker symbol
 * Returns { valid: boolean, symbol: string, error?: string }
 */
function resolveSymbol(input) {
  if (!input || typeof input !== 'string') {
    return { valid: false, symbol: null, error: 'empty_input' };
  }

  const trimmed = input.trim();

  // Check if it's already a valid ticker
  const upper = trimmed.toUpperCase();
  if (TICKER_REGEX.test(upper)) {
    return { valid: true, symbol: upper };
  }

  // Try to resolve as company name
  const lower = trimmed.toLowerCase();
  if (SYMBOL_MAP[lower]) {
    return { valid: true, symbol: SYMBOL_MAP[lower] };
  }

  // Try partial match
  for (const [name, ticker] of Object.entries(SYMBOL_MAP)) {
    if (name.includes(lower) || lower.includes(name)) {
      return { valid: true, symbol: ticker };
    }
  }

  return { valid: false, symbol: null, error: 'unknown_symbol' };
}

/**
 * Get the error message for invalid symbols (Azerbaijani)
 */
function getInvalidSymbolMessage(userInput) {
  return `⚠️ "${userInput}" tanınmadı.

Zəhmət olmasa düzgün ticker simvolu yazın.
Məsələn: AAPL, MSFT, TSLA, GOOGL, AMZN, META, NVDA, NFLX, AMD, INTC

Və ya şirkət adını yazın: Apple, Microsoft, Tesla, Google, Amazon`;
}

module.exports = { resolveSymbol, getInvalidSymbolMessage };

/**
 * TwelveData API Service
 * Fetches stock price data across multiple timeframes (4h, 1day, 1week)
 */

const API_BASE = 'https://api.twelvedata.com/time_series';

/**
 * Fetch time series data for a given symbol and interval
 */
async function fetchTimeSeries(symbol, interval, outputsize = 100) {
  const params = new URLSearchParams({
    symbol,
    interval,
    outputsize: String(outputsize),
    apikey: process.env.TWELVEDATA_API_KEY,
  });

  const url = `${API_BASE}?${params}`;
  console.log(`[TwelveData] Fetching ${interval} data for ${symbol}...`);

  const response = await fetch(url, {
    headers: { 'User-Agent': 'StockAnalysisBot/1.0' },
  });

  if (!response.ok) {
    throw new Error(`TwelveData API error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();

  // TwelveData returns error in body, not as HTTP status
  if (data.code && data.code !== 200) {
    throw new Error(`TwelveData error: ${data.message || JSON.stringify(data)}`);
  }

  if (data.status === 'error') {
    throw new Error(`TwelveData error: ${data.message || 'Unknown error'}`);
  }

  return data;
}

/**
 * Fetch all three timeframes for a symbol concurrently
 * Returns { data4h, data1d, data1w }
 */
async function fetchAllTimeframes(symbol) {
  const [data4h, data1d, data1w] = await Promise.all([
    fetchTimeSeries(symbol, '4h', 100),
    fetchTimeSeries(symbol, '1day', 100),
    fetchTimeSeries(symbol, '1week', 100),
  ]);

  return { data4h, data1d, data1w };
}

module.exports = { fetchTimeSeries, fetchAllTimeframes };

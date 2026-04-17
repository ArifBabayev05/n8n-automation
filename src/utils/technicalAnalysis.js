/**
 * Technical Analysis Utilities
 * Processes raw stock data into clean, structured format with indicators
 * Direct port of the n8n Code Node logic
 */

// Helper function to format numbers
function formatNumber(value, decimals = 2) {
  if (value === null || value === undefined) return null;
  return parseFloat(parseFloat(value).toFixed(decimals));
}

// Helper function to format dates
function formatDate(dateString) {
  if (!dateString) return null;
  return new Date(dateString).toISOString().split('T')[0];
}

// Helper function to format datetime
function formatDateTime(dateString) {
  if (!dateString) return null;
  return new Date(dateString).toLocaleString('en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/New_York',
  });
}

// Calculate Simple Moving Average
function calculateSMA(closes, period) {
  if (closes.length < period) return null;
  const slice = closes.slice(-period);
  return formatNumber(slice.reduce((a, b) => a + b, 0) / period);
}

// Calculate Relative Strength Index
function calculateRSI(closes, period = 14) {
  if (closes.length < period + 1) return null;
  let gains = 0,
    losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) gains += diff;
    else losses += Math.abs(diff);
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return formatNumber(100 - 100 / (1 + rs));
}

// Analyze volume patterns
function getVolumeAnalysis(data) {
  if (data.length < 5) return 'Insufficient data';
  const recent = data.slice(0, 5);
  const volumes = recent.map((d) => d.volume).filter((v) => v !== null && v > 0);
  if (volumes.length < 3) return 'Insufficient data';
  const avgVolume = volumes.reduce((sum, v) => sum + v, 0) / volumes.length;
  const latestVolume = volumes[0];
  if (latestVolume > avgVolume * 1.5) return 'High volume activity';
  if (latestVolume < avgVolume * 0.5) return 'Low volume activity';
  return 'Normal volume activity';
}

// Detect support/resistance levels
function findKeyLevels(candles) {
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const closes = candles.map((c) => c.close);

  return {
    resistance: formatNumber(Math.max(...highs)),
    support: formatNumber(Math.min(...lows)),
    avg_close: formatNumber(closes.reduce((a, b) => a + b, 0) / closes.length),
  };
}

// Process a single timeframe of data
function processTimeframe(data, label) {
  const resolved = data.meta ? data : data.data || data.body || data;
  const meta = resolved.meta || {};
  const values = resolved.values || [];

  if (!Array.isArray(values) || values.length === 0) {
    return { error: `No ${label} data`, available_keys: Object.keys(data) };
  }

  // Parse and clean candle data
  const candles = values
    .map((c) => ({
      datetime: c.datetime,
      date: formatDate(c.datetime),
      open: formatNumber(c.open),
      high: formatNumber(c.high),
      low: formatNumber(c.low),
      close: formatNumber(c.close),
      volume: parseInt(c.volume),
    }))
    .reverse();

  const latest = candles[candles.length - 1];
  const oldest = candles[0];
  const closes = candles.map((c) => c.close);

  // Technical indicators
  const sma5 = calculateSMA(closes, 5);
  const sma10 = calculateSMA(closes, 10);
  const sma20 = calculateSMA(closes, 20);
  const rsi = calculateRSI(closes, 14);

  // Key levels
  const keyLevels = findKeyLevels(candles);

  // Volume analysis
  const volumeStatus = getVolumeAnalysis(candles.slice().reverse());

  // Trend determination
  let trend = 'insufficient data';
  if (sma5 && sma10 && sma20) {
    if (sma5 > sma10 && sma10 > sma20) trend = 'strong bullish';
    else if (sma5 > sma10) trend = 'bullish';
    else if (sma5 < sma10 && sma10 < sma20) trend = 'strong bearish';
    else if (sma5 < sma10) trend = 'bearish';
    else trend = 'neutral';
  } else if (sma5 && sma10) {
    trend = sma5 > sma10 ? 'bullish' : 'bearish';
  }

  // Clean recent candles for output
  const recentCandles = candles.slice(-10).map((c) => ({
    datetime: formatDateTime(c.datetime),
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
    volume_m: formatNumber(c.volume / 1e6, 1),
  }));

  return {
    timeframe: label,
    symbol: meta.symbol || 'UNKNOWN',
    current_price: latest.close,
    period_high: keyLevels.resistance,
    period_low: keyLevels.support,
    change_pct: formatNumber(((latest.close - oldest.close) / oldest.close) * 100) + '%',
    indicators: {
      sma5,
      sma10,
      sma20,
      rsi,
      trend,
      volume_status: volumeStatus,
    },
    key_levels: keyLevels,
    candle_count: candles.length,
    recent_candles: recentCandles,
  };
}

/**
 * Process all three timeframes and return structured data
 */
function processAllTimeframes(data4h, data1d, data1w) {
  return {
    timeframe_4h: processTimeframe(data4h, '4h'),
    timeframe_1day: processTimeframe(data1d, '1day'),
    timeframe_1week: processTimeframe(data1w, '1week'),
  };
}

module.exports = { processAllTimeframes, processTimeframe };

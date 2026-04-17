/**
 * NewsAPI Service
 * Fetches recent news articles for a given stock symbol
 */

const API_BASE = 'https://newsapi.org/v2/everything';

/**
 * Fetch news articles for a symbol/query from the last 7 days
 */
async function fetchNews(query) {
  const fromDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split('T')[0];

  const params = new URLSearchParams({
    q: query,
    from: fromDate,
    sortBy: 'popularity',
    apiKey: process.env.NEWSAPI_KEY,
    language: 'en',
    pageSize: '10',
  });

  const url = `${API_BASE}?${params}`;
  console.log(`[NewsAPI] Fetching news for "${query}"...`);

  const response = await fetch(url, {
    headers: { 'User-Agent': 'StockAnalysisBot/1.0' },
  });

  if (!response.ok) {
    throw new Error(`NewsAPI error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();

  if (data.status === 'error') {
    throw new Error(`NewsAPI error: ${data.message || 'Unknown error'}`);
  }

  return data;
}

module.exports = { fetchNews };

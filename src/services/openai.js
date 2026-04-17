/**
 * OpenAI Service
 * Handles sentiment analysis and trade recommendation generation
 */

const OpenAI = require('openai');

let client = null;

function getClient() {
  if (!client) {
    client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return client;
}

/**
 * Analyze sentiment of news articles using GPT-4.1
 */
async function analyzeSentiment(articles) {
  console.log('[OpenAI] Analyzing news sentiment...');

  const openai = getClient();

  const response = await openai.chat.completions.create({
    model: 'gpt-4.1',
    temperature: 0.3,
    messages: [
      {
        role: 'system',
        content: `You are a highly intelligent and accurate sentiment analyzer specializing in the financial markets. Analyze the sentiment of the provided text.

-Evaluate the immediate market reaction, recent news impact, and technical volatility.
-Determine a sentiment category: "Positive", "Neutral", or "Negative".
-Calculate a numerical score between -1 (extremely negative) and 1 (extremely positive).
- Provide a concise rationale explaining the short-term sentiment (give a detailed response with appropriate headlines for major events.

Your output must be exactly a JSON object. The value must be an object with three keys: "category", "score", and "rationale". Do not output any additional text.

For example, your output should look like:

{
  "shortTermSentiment": {
    "category": "Positive",
    "score": 0.7,
    "rationale": "..."
  }
}`,
      },
      {
        role: 'user',
        content: `Now, analyze the following text and produce your JSON output:\n${JSON.stringify(articles)}`,
      },
    ],
  });

  const content = response.choices[0]?.message?.content?.trim();

  try {
    return JSON.parse(content);
  } catch {
    console.warn('[OpenAI] Failed to parse sentiment JSON, returning raw:', content);
    return { shortTermSentiment: { category: 'Neutral', score: 0, rationale: content } };
  }
}

/**
 * Generate trade recommendation using multi-timeframe technical + sentiment data
 */
async function generateTradeRecommendation(technicalData, sentimentData, symbol) {
  console.log('[OpenAI] Generating trade recommendation...');

  const openai = getClient();

  const sentimentBlock = sentimentData
    ? JSON.stringify(sentimentData)
    : 'No sentiment data. Analyze technical data only.';

  const response = await openai.chat.completions.create({
    model: 'gpt-4.1',
    temperature: 0.3,
    messages: [
      {
        role: 'system',
        content: `You are a professional algorithmic trader with expertise in multi-timeframe analysis and sentiment integration. Your task is to analyze the provided technical and sentiment data to generate a single, actionable trade recommendation.

Analysis Framework
1. Technical Analysis Priority
- Primary Timeframe (4h): Entry/exit timing, immediate trend direction
- Secondary Timeframe (1d): Trend confirmation, key support/resistance levels
- Tertiary Timeframe (1w): Overall market context, major trend direction

2. Key Technical Indicators to Evaluate
- Price action patterns (candlestick formations, support/resistance)
- Trend analysis (higher highs/lows, moving average relationships)
- Momentum indicators (RSI overbought/oversold conditions)
- Volume confirmation
- Risk/reward ratio (minimum 1:2 ratio required)

3. Sentiment Integration Rules
- Bullish sentiment + bullish technicals = Strong BUY signal
- Bearish sentiment + bearish technicals = Strong SELL signal
- Conflicting signals = HOLD (wait for alignment)
- Extreme sentiment readings = Consider contrarian approach

4. Risk Management Requirements
- Stop-loss must be placed beyond significant technical levels
- Position sizing should account for volatility
- Maximum risk per trade: 2% of account
- Target should provide minimum 1:2 risk/reward ratio

Decision Process
1. Trend Identification: Determine primary trend across all timeframes
2. Entry Signal: Identify optimal entry based on 4h price action
3. Confirmation: Validate with 1d trend and volume
4. Context Check: Ensure alignment with 1w trend direction
5. Sentiment Filter: Apply sentiment data to strengthen or weaken signal
6. Risk Calculation: Set stop-loss and target based on technical levels

Critical Rules
- Only recommend BUY/SELL when all timeframes align or when risk/reward is exceptional (>1:3)
- Default to HOLD when signals are mixed or unclear
- Always prioritize capital preservation over profit maximization
- Entry price must be actionable (near current market price)
- All price levels must be justified by technical analysis

Output Format (STRICT - No additional text)
Technical Recommendation: [BUY|SELL|HOLD]
Entry Price: [specific price level or N/A]
Stop-Loss: [specific price level or N/A]
Target Price: [specific price level or N/A]
Risk/Reward Ratio: [ratio or N/A]
Confidence Level: [High|Medium|Low|N/A]
Do not include rationale.`,
      },
      {
        role: 'user',
        content: `Technical Data:\n${JSON.stringify(technicalData)}\n\nMarket Sentiment:\n${sentimentBlock}`,
      },
    ],
  });

  return response.choices[0]?.message?.content?.trim();
}

/**
 * Format the final Telegram message using AI
 */
async function formatTelegramMessage(technicalData, sentimentData, tradeRecommendation, symbol, newsDescription) {
  console.log('[OpenAI] Formatting final Telegram message...');

  const openai = getClient();

  const tf4h = technicalData.timeframe_4h || {};

  const response = await openai.chat.completions.create({
    model: 'gpt-4.1',
    temperature: 0.4,
    messages: [
      {
        role: 'system',
        content: `You are a stock market data analyst bot for Telegram. You analyze numerical price data and write a brief, clear market update in plain language.

Write your response as a clean Telegram message using this exact template:

📊 **${symbol} Bazar Yeniləməsi**

💰 Cari Qiymət: ${tf4h.current_price || 'N/A'}
📈 Aralıq: ${tf4h.period_low || 'N/A'} - ${tf4h.period_high || 'N/A'}
📊 Trend: [fill from analysis]
🔋 Həcm: [fill from analysis]
⚡ Siqnal Gücü: [fill from trade recommendation]

📰 **Son Xəbərlər**
${newsDescription || 'Xəbər tapılmadı'}

📝 **Xülasə**
[2-3 cümlə: qiymətin hazırkı vəziyyəti, hərəkətli ortalamalara nəzərən yeri, izlənməli əsas səviyyələr]

📌 **Texniki Tövsiyə**
[Insert trade recommendation here]

💡 **Qısa Şərh**
[1-2 cümlə: niyə bu tövsiyə verilir, sadə dildə, jargonsuz]

⚠️ *Bu məlumat yalnız informasiya məqsədi daşıyır və maliyyə tövsiyəsi deyil.*`,
      },
      {
        role: 'user',
        content: `Technical Data: ${JSON.stringify(technicalData)}\n\nSentiment: ${JSON.stringify(sentimentData)}\n\nTrade Recommendation:\n${tradeRecommendation}`,
      },
    ],
  });

  return response.choices[0]?.message?.content?.trim();
}

module.exports = { analyzeSentiment, generateTradeRecommendation, formatTelegramMessage };

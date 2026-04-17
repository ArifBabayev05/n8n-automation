/**
 * Stock Analysis Telegram Bot
 * ===========================
 * Converted from n8n workflow to standalone Node.js application
 *
 * Flow:
 * 1. Telegram message received (ticker symbol)
 * 2. Validate symbol
 * 3. Fetch stock data (4h, 1day, 1week) from TwelveData
 * 4. Fetch news from NewsAPI
 * 5. Process technical indicators (SMA, RSI, Support/Resistance)
 * 6. Analyze news sentiment via GPT-4.1
 * 7. Generate trade recommendation via GPT-4.1
 * 8. Format and send final message to Telegram
 */

require('dotenv').config();

const TelegramBot = require('node-telegram-bot-api');
const { fetchAllTimeframes } = require('./services/twelvedata');
const { fetchNews } = require('./services/newsapi');
const { analyzeSentiment, generateTradeRecommendation, formatTelegramMessage } = require('./services/openai');
const { processAllTimeframes } = require('./utils/technicalAnalysis');
const { resolveSymbol, getInvalidSymbolMessage } = require('./utils/symbolValidator');

// ─── Configuration ───────────────────────────────────────────────────────────

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

if (!BOT_TOKEN) {
  console.error('❌ TELEGRAM_BOT_TOKEN is not set!');
  process.exit(1);
}

// ─── Bot Initialization ─────────────────────────────────────────────────────

// Use polling for development, webhook for production can be added later
const bot = new TelegramBot(BOT_TOKEN, { polling: true });

console.log('🚀 Stock Analysis Bot is running...');
console.log('📊 Listening for ticker symbols...');

// Track active requests to prevent duplicate processing
const activeRequests = new Set();

// ─── Message Handler ─────────────────────────────────────────────────────────

bot.on('message', async (msg) => {
  const chatId = msg.chat.id;
  const userText = msg.text;

  // Ignore non-text messages, commands, and bot messages
  if (!userText || userText.startsWith('/') || msg.from?.is_bot) return;

  // Prevent duplicate processing
  const requestKey = `${chatId}-${userText}-${Date.now()}`;
  if (activeRequests.has(`${chatId}-${userText}`)) {
    return;
  }

  const dedupeKey = `${chatId}-${userText}`;
  activeRequests.add(dedupeKey);

  try {
    // Step 1: Validate symbol
    const { valid, symbol, error } = resolveSymbol(userText);

    if (!valid) {
      await bot.sendMessage(chatId, getInvalidSymbolMessage(userText), { parse_mode: 'Markdown' });
      return;
    }

    // Step 2: Send "analyzing" status
    const statusMsg = await bot.sendMessage(
      chatId,
      `⏳ *${symbol}* analiz edilir...\n\n📊 Qiymət məlumatları yüklənir...\n📰 Xəbərlər axtarılır...\n🤖 AI analiz hazırlanır...`,
      { parse_mode: 'Markdown' }
    );

    console.log(`\n${'='.repeat(60)}`);
    console.log(`📨 New request: ${symbol} from chat ${chatId}`);
    console.log(`${'='.repeat(60)}`);

    // Step 3: Fetch data in parallel (stock data + news)
    const startTime = Date.now();

    let technicalData, newsData;

    try {
      const [stockResult, newsResult] = await Promise.allSettled([
        fetchAllTimeframes(symbol),
        fetchNews(symbol),
      ]);

      if (stockResult.status === 'rejected') {
        throw new Error(`Stock data fetch failed: ${stockResult.reason.message}`);
      }

      technicalData = stockResult.value;
      newsData = newsResult.status === 'fulfilled' ? newsResult.value : null;

      if (newsResult.status === 'rejected') {
        console.warn(`[Warning] News fetch failed: ${newsResult.reason.message}`);
      }
    } catch (fetchError) {
      console.error(`[Error] Data fetch failed:`, fetchError.message);
      await bot.editMessageText(
        `❌ *${symbol}* üçün məlumat alına bilmədi.\n\nXəta: ${fetchError.message}\n\nZəhmət olmasa bir az sonra yenidən cəhd edin.`,
        { chat_id: chatId, message_id: statusMsg.message_id, parse_mode: 'Markdown' }
      );
      return;
    }

    // Step 4: Process technical indicators
    await bot.editMessageText(
      `⏳ *${symbol}* analiz edilir...\n\n✅ Qiymət məlumatları yükləndi\n📰 Xəbərlər analiz edilir...\n🤖 AI analiz hazırlanır...`,
      { chat_id: chatId, message_id: statusMsg.message_id, parse_mode: 'Markdown' }
    );

    const processedData = processAllTimeframes(
      technicalData.data4h,
      technicalData.data1d,
      technicalData.data1w
    );

    console.log(`[Technical] Processed ${symbol} data in ${Date.now() - startTime}ms`);

    // Step 5: Sentiment analysis + Trade recommendation (parallel)
    await bot.editMessageText(
      `⏳ *${symbol}* analiz edilir...\n\n✅ Qiymət məlumatları yükləndi\n✅ Texniki göstəricilər hesablandı\n🤖 AI analiz hazırlanır...`,
      { chat_id: chatId, message_id: statusMsg.message_id, parse_mode: 'Markdown' }
    );

    let sentimentResult = null;
    let newsDescription = '';

    // Run sentiment analysis if we have news
    if (newsData?.articles?.length > 0) {
      try {
        sentimentResult = await analyzeSentiment(newsData.articles.slice(0, 10));
        newsDescription = newsData.articles
          .slice(0, 3)
          .map((a) => `• ${a.title}`)
          .join('\n');
      } catch (sentimentError) {
        console.warn(`[Warning] Sentiment analysis failed:`, sentimentError.message);
      }
    }

    // Step 6: Generate trade recommendation
    let tradeRecommendation;
    try {
      tradeRecommendation = await generateTradeRecommendation(processedData, sentimentResult, symbol);
    } catch (tradeError) {
      console.error(`[Error] Trade recommendation failed:`, tradeError.message);
      tradeRecommendation = 'Technical Recommendation: HOLD\nConfidence Level: N/A\nReason: Analysis error';
    }

    // Step 7: Format final message
    let finalMessage;
    try {
      finalMessage = await formatTelegramMessage(
        processedData,
        sentimentResult,
        tradeRecommendation,
        symbol,
        newsDescription
      );
    } catch (formatError) {
      console.error(`[Error] Message formatting failed:`, formatError.message);
      // Fallback to a basic message
      finalMessage = buildFallbackMessage(symbol, processedData, tradeRecommendation);
    }

    // Step 8: Send final message
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`[Done] ${symbol} analysis completed in ${elapsed}s`);

    // Delete the status message and send the final result
    try {
      await bot.deleteMessage(chatId, statusMsg.message_id);
    } catch {
      // Ignore delete errors
    }

    // Split message if too long (Telegram limit is 4096 chars)
    if (finalMessage.length > 4000) {
      const parts = splitMessage(finalMessage, 4000);
      for (const part of parts) {
        await bot.sendMessage(chatId, part, { parse_mode: 'Markdown' });
      }
    } else {
      await bot.sendMessage(chatId, finalMessage, { parse_mode: 'Markdown' });
    }

    console.log(`✅ Response sent to chat ${chatId}`);
  } catch (error) {
    console.error(`[Fatal Error]`, error);

    try {
      await bot.sendMessage(
        chatId,
        `❌ Xəta baş verdi. Zəhmət olmasa bir az sonra yenidən cəhd edin.\n\nXəta: ${error.message?.slice(0, 200)}`,
        { parse_mode: 'Markdown' }
      );
    } catch {
      // If even the error message fails, just log it
      console.error('Failed to send error message to user');
    }
  } finally {
    activeRequests.delete(`${chatId}-${userText}`);
  }
});

// ─── /start Command ──────────────────────────────────────────────────────────

bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;
  await bot.sendMessage(
    chatId,
    `🤖 *Stock Analysis Bot*\n\nSalam! Mən stock analiz botuyam.\n\nBir ticker simvolu və ya şirkət adı yazın, mən sizə:\n\n📊 Texniki analiz\n📰 Xəbər analizi\n📌 Ticarət tövsiyəsi\n\ntəqdim edəcəyəm.\n\n*Nümunələr:*\nTSLA, AAPL, MSFT, NVDA\nTesla, Apple, Microsoft\n\n⚠️ *Bu məlumat yalnız informasiya məqsədi daşıyır və maliyyə tövsiyəsi deyil.*`,
    { parse_mode: 'Markdown' }
  );
});

// ─── /help Command ───────────────────────────────────────────────────────────

bot.onText(/\/help/, async (msg) => {
  const chatId = msg.chat.id;
  await bot.sendMessage(
    chatId,
    `📋 *Kömək*\n\n*İstifadə:*\nSadəcə ticker simvolu yazın (TSLA, AAPL, və s.)\n\n*Dəstəklənən əmrlər:*\n/start - Başla\n/help - Kömək\n\n*Nə analiz edilir:*\n• 4 saatlıq, günlük, həftəlik qiymət məlumatları\n• SMA (5, 10, 20), RSI göstəriciləri\n• Dəstək/müqavimət səviyyələri\n• Xəbər sentimenti\n• AI əsaslı ticarət tövsiyəsi\n\n*Nümunə tickerlər:*\nAAPL, MSFT, TSLA, GOOGL, AMZN, META, NVDA, NFLX, AMD, INTC`,
    { parse_mode: 'Markdown' }
  );
});

// ─── Utility Functions ───────────────────────────────────────────────────────

/**
 * Build a fallback message when AI formatting fails
 */
function buildFallbackMessage(symbol, data, recommendation) {
  const tf4h = data.timeframe_4h || {};
  return `📊 *${symbol} Bazar Yeniləməsi*

💰 Cari Qiymət: ${tf4h.current_price || 'N/A'}
📈 Aralıq: ${tf4h.period_low || 'N/A'} - ${tf4h.period_high || 'N/A'}
📊 Trend: ${tf4h.indicators?.trend || 'N/A'}
🔋 RSI: ${tf4h.indicators?.rsi || 'N/A'}

📌 *Texniki Tövsiyə*
${recommendation || 'N/A'}

⚠️ *Bu məlumat yalnız informasiya məqsədi daşıyır.*`;
}

/**
 * Split a long message into parts
 */
function splitMessage(text, maxLength) {
  const parts = [];
  let remaining = text;

  while (remaining.length > maxLength) {
    let splitIndex = remaining.lastIndexOf('\n', maxLength);
    if (splitIndex === -1 || splitIndex < maxLength * 0.5) {
      splitIndex = maxLength;
    }
    parts.push(remaining.slice(0, splitIndex));
    remaining = remaining.slice(splitIndex);
  }

  if (remaining.length > 0) {
    parts.push(remaining);
  }

  return parts;
}

// ─── Error Handling ──────────────────────────────────────────────────────────

bot.on('polling_error', (error) => {
  console.error('[Polling Error]', error.code, error.message);
});

process.on('uncaughtException', (error) => {
  console.error('[Uncaught Exception]', error);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Unhandled Rejection]', reason);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Bot stopping...');
  bot.stopPolling();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Bot stopping (SIGTERM)...');
  bot.stopPolling();
  process.exit(0);
});

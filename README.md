# Stock Analysis Telegram Bot 📊

A Node.js Telegram bot that provides real-time stock analysis with technical indicators and AI-powered trade recommendations.

## Features

- 📊 Multi-timeframe technical analysis (4h, 1day, 1week)
- 📈 SMA, RSI, Support/Resistance indicators
- 📰 News sentiment analysis via GPT-4.1
- 🤖 AI-powered trade recommendations
- 💬 Telegram bot interface (Azerbaijani language)

## Setup

1. Clone the repository
2. Copy `.env.example` to `.env` and fill in your API keys
3. Install dependencies: `npm install`
4. Run: `npm start`

## Environment Variables

| Variable | Description |
|----------|-------------|
| `TELEGRAM_BOT_TOKEN` | Telegram Bot API token |
| `TWELVEDATA_API_KEY` | TwelveData API key for stock data |
| `NEWSAPI_KEY` | NewsAPI key for news articles |
| `OPENAI_API_KEY` | OpenAI API key for GPT-4.1 |

## Deploy to Railway

1. Push code to GitHub
2. Connect repo in Railway
3. Add environment variables in Railway dashboard
4. Deploy!

## Usage

Send a ticker symbol (e.g., `TSLA`, `AAPL`) or company name (e.g., `Tesla`, `Apple`) to the bot on Telegram.

## Architecture

```
Telegram Message → Symbol Validation → [TwelveData API + NewsAPI] (parallel)
→ Technical Analysis → Sentiment Analysis (GPT-4.1)
→ Trade Recommendation (GPT-4.1) → Format Message → Telegram Response
```

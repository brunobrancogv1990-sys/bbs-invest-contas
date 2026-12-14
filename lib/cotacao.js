'use strict';
// Cotação histórica buscada no servidor (sem CORS do navegador).
// Fontes em ordem: Yahoo Finance, Brapi (sem chave), Stooq.
// Nunca inventa dado: se nenhuma fonte liberar, devolve erro honesto.

const RANGES = new Set(['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', 'max']);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function validTicker(t) {
  return /^[A-Z0-9]{2,12}(\.[A-Z]{1,3})?$/.test(t);
}

async function fetchComTimeout(url, ms = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json,text/csv,*/*' }, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

function candlesValidos(candles) {
  return (candles || []).filter((c) => c && Number.isFinite(c.t) && Number.isFinite(c.c));
}

function parseYahoo(data) {
  const r = data && data.chart && data.chart.result && data.chart.result[0];
  if (!r || !Array.isArray(r.timestamp)) return [];
  const q = (r.indicators && r.indicators.quote && r.indicators.quote[0]) || {};
  return candlesValidos(r.timestamp.map((t, i) => ({
    t,
    o: q.open ? q.open[i] : null,
    h: q.high ? q.high[i] : null,
    l: q.low ? q.low[i] : null,
    c: q.close ? q.close[i] : null,
    v: q.volume ? q.volume[i] : null,
  })));
}

function parseBrapi(data) {
  const r = data && data.results && data.results[0];
  const hist = (r && r.historicalDataPrice) || [];
  return candlesValidos(hist.map((p) => ({
    t: Math.floor(Number(p.date) > 1e12 ? Number(p.date) / 1000 : Number(p.date)),
    o: p.open, h: p.high, l: p.low, c: p.close, v: p.volume,
  })));
}

function parseStooq(csv) {
  const linhas = String(csv || '').trim().split(/\r?\n/);
  if (linhas.length < 2 || !/^date/i.test(linhas[0])) return [];
  return candlesValidos(linhas.slice(1).map((linha) => {
    const [date, open, high, low, close, volume] = linha.split(',');
    return {
      t: Math.floor(Date.parse(date + 'T00:00:00Z') / 1000),
      o: Number(open), h: Number(high), l: Number(low), c: Number(close), v: Number(volume),
    };
  }));
}

async function buscarCotacao(tickerBruto, rangeBruto, fetchFn) {
  const ticker = String(tickerBruto || '').trim().toUpperCase();
  if (!validTicker(ticker)) {
    return { status: 400, corpo: { erro: 'Ticker inválido. Exemplo: /api/cotacao?ticker=ABEV3' } };
  }
  const range = RANGES.has(rangeBruto) ? rangeBruto : '1y';
  const doFetch = fetchFn || fetchComTimeout;
  const tentativas = [];
  const simbolosYahoo = ticker.includes('.') ? [ticker] : [ticker + '.SA', ticker];
  for (const simbolo of simbolosYahoo) {
    try {
      const resp = await doFetch('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(simbolo) + '?range=' + range + '&interval=1d');
      if (resp.ok) {
        const candles = parseYahoo(await resp.json());
        if (candles.length) return { status: 200, corpo: { ticker, fonte: 'Yahoo Finance (' + simbolo + ')', candles } };
        tentativas.push('Yahoo ' + simbolo + ': sem candles');
      } else {
        tentativas.push('Yahoo ' + simbolo + ': HTTP ' + resp.status);
      }
    } catch (e) {
      tentativas.push('Yahoo ' + simbolo + ': ' + (e && e.message ? e.message : 'falha'));
    }
  }
  try {
    const resp = await doFetch('https://brapi.dev/api/quote/' + encodeURIComponent(ticker) + '?range=' + range + '&interval=1d');
    if (resp.ok) {
      const candles = parseBrapi(await resp.json());
      if (candles.length) return { status: 200, corpo: { ticker, fonte: 'Brapi', candles } };
      tentativas.push('Brapi: sem candles');
    } else {
      tentativas.push('Brapi: HTTP ' + resp.status);
    }
  } catch (e) {
    tentativas.push('Brapi: ' + (e && e.message ? e.message : 'falha'));
  }
  const simbolosStooq = ticker.includes('.') ? [ticker.toLowerCase()] : [ticker.toLowerCase() + '.sa', ticker.toLowerCase() + '.us'];
  for (const simbolo of simbolosStooq) {
    try {
      const resp = await doFetch('https://stooq.com/q/d/l/?s=' + encodeURIComponent(simbolo) + '&i=d');
      if (resp.ok) {
        let candles = parseStooq(await resp.text());
        if (candles.length) {
          const dias = { '1d': 2, '5d': 7, '1mo': 31, '3mo': 93, '6mo': 186, '1y': 366, '2y': 731, '5y': 1827 }[range];
          if (dias) candles = candles.slice(-dias);
          return { status: 200, corpo: { ticker, fonte: 'Stooq (' + simbolo + ')', candles } };
        }
        tentativas.push('Stooq ' + simbolo + ': sem candles');
      } else {
        tentativas.push('Stooq ' + simbolo + ': HTTP ' + resp.status);
      }
    } catch (e) {
      tentativas.push('Stooq ' + simbolo + ': ' + (e && e.message ? e.message : 'falha'));
    }
  }
  return {
    status: 502,
    corpo: { erro: 'Nenhuma fonte liberou o histórico de ' + ticker + ' agora.', tentativas },
  };
}

module.exports = { buscarCotacao, parseYahoo, parseBrapi, parseStooq, validTicker };

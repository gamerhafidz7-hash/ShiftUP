// Crypto Portfolio card — read-only Coinbase/OKX public market prices + 24h sparklines.
// Fetches lazily when viewed and refreshes at most every 60s (0% network when hidden).

import { h, clear } from "./dom";
import { Bridge, type CryptoSnapshot } from "../core/bridge";
import { tl } from "../i18n/i18n";

export const CRYPTO_ID = "integration_crypto";

export interface CryptoCardHost {
  el: HTMLElement;
  sync(): void;
}

function formatPrice(price: number, currency: string): string {
  const sym = currency === "EUR" ? "€" : "$";
  if (price >= 1000) return `${sym}${price.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
  if (price >= 1) return `${sym}${price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `${sym}${price.toFixed(4)}`;
}

function sparkSvg(points: number[], positive: boolean): SVGSVGElement | null {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const w = 64;
  const ht = 20;
  const coords = points
    .map((p, i) => {
      const x = (i / (points.length - 1)) * w;
      const y = ht - 2 - ((p - min) / span) * (ht - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${w} ${ht}`);
  svg.setAttribute("class", "crypto-spark");
  const poly = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
  poly.setAttribute("fill", "none");
  poly.setAttribute("stroke", positive ? "#34d399" : "#f87171");
  poly.setAttribute("stroke-width", "1.6");
  poly.setAttribute("stroke-linecap", "round");
  poly.setAttribute("stroke-linejoin", "round");
  poly.setAttribute("points", coords);
  svg.append(poly);
  return svg;
}

export function buildCryptoCard(): CryptoCardHost {
  const el = h("div", { class: "int-card crypto-card" });
  let snap: CryptoSnapshot | null = null;
  let loading = false;
  let errorMsg: string | null = null;
  let lastFetchMs = 0;

  async function refresh(force = false) {
    if (loading) return;
    const now = Date.now();
    if (!force && snap && now - lastFetchMs < 60_000) return;
    loading = true;
    errorMsg = null;
    render();
    try {
      const res = await Bridge.cryptoSnapshot();
      if (res) {
        snap = res;
        lastFetchMs = Date.now();
      }
    } catch (err) {
      errorMsg = String(err);
    } finally {
      loading = false;
      render();
    }
  }

  function render() {
    clear(el);
    const head = h(
      "div",
      { class: "int-head" },
      h("b", { text: "Crypto" }),
      snap ? h("span", { text: `${snap.exchange.toUpperCase()} · ${snap.currency}` }) : null,
      h("button", {
        class: "hs-mini-btn crypto-refresh",
        title: tl("Refresh"),
        onclick: () => void refresh(true),
        text: loading ? "…" : "↻",
      }),
    );
    el.append(head);

    if (loading && !snap) {
      el.append(h("div", { class: "int-status", text: tl("Loading…") }));
      return;
    }
    if (errorMsg && !snap) {
      el.append(h("div", { class: "int-status", text: errorMsg }));
      return;
    }
    if (!snap || snap.quotes.length === 0) {
      el.append(h("div", { class: "int-status", text: tl("No quotes available") }));
      return;
    }

    const rows = h("div", { class: "int-rows crypto-rows" });
    for (const q of snap.quotes) {
      const pos = q.changePct >= 0;
      const sign = pos ? "+" : "";
      const row = h(
        "div",
        { class: "crypto-row tabular-nums" },
        h("span", { class: "crypto-sym", text: q.symbol }),
        sparkSvg(q.spark, pos),
        h("span", { class: "crypto-price", text: formatPrice(q.price, snap.currency) }),
        h("span", {
          class: `crypto-chg ${pos ? "pos" : "neg"}`,
          text: `${sign}${q.changePct.toFixed(2)}%`,
        }),
      );
      rows.append(row);
    }
    el.append(rows);
  }

  return {
    el,
    sync() {
      void refresh(false);
      render();
    },
  };
}

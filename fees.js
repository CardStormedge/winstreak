// What Novig and ProphetX charge to take a price, in one place. Loaded by index.html, tested in test/fees.test.js.
// P = the price as a chance (0 to 1), which is also what $1 of payout costs before the fee.
// Rates checked Dec 17, 2026. They change often, so re-check before editing anything else:
//   Novig     https://docs.novig.com/api/concepts/fees (pre-game game lines, 0.03 since Dec 1, 2026).
//             Parlays use 0.10, and Novig builds that into the price it quotes.
//   ProphetX  https://www.prophetx.co/t-c/trading-fees (straight v1.1, Dec 9, 2026; parlay v1.4, Dec 2, 2026)
// These are pre-game fees for someone who takes the posted price. Orders that wait to be filled pay less or nothing.
globalThis.FEES = (() => {
  const RATES = {
    novig: { straight: P => 0.03 * P * (1 - P), parlay: P => 0.10 * P * (1 - P) },
    px: { straight: P => 0.025 * P * (1 - P), parlay: P => P * (0.025 * (1 - P) / (0.27 + P) + 0.006) },
  };
  // All-in cost of $1 of payout, which is also the win rate needed to break even.
  const cost = (k, P, parlay = false) => Math.min(0.9999, P + RATES[k][parlay ? 'parlay' : 'straight'](P));
  // The pricier of the two exchanges, so a starred pick holds up on either button.
  const worst = (P, parlay = false) => Math.max(...Object.keys(RATES).map(k => cost(k, P, parlay)));
  // Decimal payout after the fee, on one exchange (k) or the pricier one (no k).
  const net = (D, parlay = false, k = null) => 1 / (k ? cost(k, 1 / D, parlay) : worst(1 / D, parlay));
  return { RATES, cost, worst, net };
})();

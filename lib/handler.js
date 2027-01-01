const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { URL } = require("url");

const BLOB_KEY = "spendee-apple-pay/store.json";
const DATA_DIR = path.join(__dirname, "..", "data");
const STORE_PATH = path.join(DATA_DIR, "store.json");

const CATEGORIES = [
  { name: "Food & Drink", color: "#f97316", icon: "coffee", type: "expense" },
  { name: "Groceries", color: "#22c55e", icon: "shopping-bag", type: "expense" },
  { name: "Transport", color: "#3b82f6", icon: "car", type: "expense" },
  { name: "Shopping", color: "#a855f7", icon: "tag", type: "expense" },
  { name: "Subscriptions", color: "#ec4899", icon: "repeat", type: "expense" },
  { name: "Entertainment", color: "#eab308", icon: "film", type: "expense" },
  { name: "Bills & Fees", color: "#ef4444", icon: "file-text", type: "expense" },
  { name: "Health", color: "#14b8a6", icon: "heart", type: "expense" },
  { name: "Travel", color: "#06b6d4", icon: "plane", type: "expense" },
  { name: "Salary", color: "#10b981", icon: "briefcase", type: "income" },
  { name: "Freelance", color: "#34d399", icon: "zap", type: "income" },
  { name: "Refund / Cashback", color: "#2dd4bf", icon: "rotate-ccw", type: "income" },
  { name: "Other", color: "#64748b", icon: "circle", type: "expense" },
];

const CATEGORY_RULES = [
  {
    category: "Food & Drink",
    keywords: [
      "food", "dining", "restaurant", "cafe", "coffee", "tea", "boba", "bakery", "bistro", "kitchen", "grill",
      "bar", "pub", "izakaya", "sushi", "sushiro", "ramen", "noodle", "dim sum", "hotpot", "bbq", "pizza",
      "burger", "steak", "pasta", "salad", "poke", "curry", "dessert", "ice cream", "gelato", "cake", "donut",
      "thai", "japanese", "korean", "vietnamese", "italian", "french", "indian", "mexican", "chinese", "cantonese",
      "eatery", "canteen", "deli", "brunch", "diner", "roast", "chicken", "seafood", "dumpling", "congee", "bun",
      "starbucks", "blue bottle", "pacific coffee", "pret", "mcdonald", "kfc", "jollibee", "five guys", "shake shack",
      "genki", "tamjai", "fairwood", "cafe de coral", "maxims", "yoshinoya", "saizeriya", "pizza hut", "outback",
      "nando", "subway", "popeyes", "uber eats", "deliveroo", "foodpanda", "keeta", "openrice", "thong lor",
      "茶餐廳", "餐廳", "咖啡", "燒肉", "拉麵", "壽司", "火鍋", "冰室", "酒家", "麵包", "甜品",
    ],
  },
  {
    category: "Entertainment",
    keywords: [
      "bowl", "bowling", "cinema", "movie", "theatre", "theater", "mcl", "broadway", "emperor", "golden harvest",
      "karaoke", "ktv", "neway", "redmr", "arcade", "namco", "game", "steam", "playstation", "nintendo", "xbox",
      "concert", "ticket", "urbtix", "cityline", "hkticketing", "museum", "exhibition", "theme park", "ocean park",
      "disneyland", "billiard", "snooker", "golf", "escape room", "amusement", "club", "lounge",
    ],
  },
  {
    category: "Groceries",
    keywords: [
      "grocery", "groceries", "supermarket", "market", "mart", "fresh", "organic", "butcher", "fruit", "produce",
      "lidl", "wellcome", "parknshop", "fusion", "taste", "marketplace", "citysuper", "city'super", "donki", "aeon",
      "yataan", "sogo", "apita", "uny", "7-eleven", "759", "circle k", "ok convenience", "marks & spencer",
      "whole foods", "trader joe", "costco", "walmart", "tesco", "sainsbury", "百佳", "惠康", "超市",
    ],
  },
  {
    category: "Transport",
    keywords: [
      "mtr", "uber", "lyft", "taxi", "cab", "bus", "kmb", "citybus", "tram", "ferry", "star ferry", "octopus",
      "shell", "esso", "caltex", "sinopec", "petrol", "fuel", "gas station", "parking", "carpark", "tunnel",
      "toll", "train", "metro", "subway", "grab", "gojek", "didi", "hktaxi", "港鐵", "巴士", "的士", "停車場",
    ],
  },
  {
    category: "Subscriptions",
    keywords: [
      "spotify", "netflix", "apple.com/bill", "icloud", "youtube", "chatgpt", "openai", "claude", "anthropic",
      "adobe", "amazon prime", "disney", "hbo", "max", "github", "vercel", "google one", "dropbox", "notion",
      "microsoft 365", "linkedin", "patreon", "substack", "medium", "membership", "subscription",
    ],
  },
  {
    category: "Shopping",
    keywords: [
      "amazon", "uniqlo", "gu ", "zara", "h&m", "cos ", "apple store", "taobao", "tmall", "jd.com", "hktvmall",
      "nike", "adidas", "new balance", "lululemon", "decathlon", "ikea", "muji", "log-on", "fortress", "broadway photo",
      "wilson", "sephora", "sasa", "bonjour", "colourmix", "lane crawford", "harbour city", "target", "store",
      "boutique", "fashion", "apparel", "shoes", "electronics", "book", "eslite", "commercial press",
    ],
  },
  {
    category: "Health",
    keywords: [
      "pharmacy", "drugstore", "mannings", "watsons", "clinic", "doctor", "dental", "dentist", "hospital",
      "medical", "optician", "optical", "glasses", "gym", "fitness", "pure", "24/7", "anytime fitness", "yoga",
      "pilates", "physio", "massage", "spa", "salon", "barber", "hair", "萬寧", "屈臣氏", "診所", "藥房",
    ],
  },
  {
    category: "Bills & Fees",
    keywords: [
      "electric", "water", "internet", "broadband", "mobile", "telecom", "phone", "rent", "management fee",
      "insurance", "clp", "hkelectric", "towngas", "hkbn", "netvigator", "pccw", "csl", "smartone", "3hk", "cmhk",
      "tax", "government", "utility", "bill", "fee", "bank charge",
    ],
  },
  {
    category: "Travel",
    keywords: [
      "cathay", "hk express", "hong kong airlines", "ana ", "jal ", "airline", "airways", "flight", "airport",
      "hotel", "resort", "inn ", "hostel", "airbnb", "agoda", "booking.com", "expedia", "klook", "kkday", "trip.com",
      "trivago", "lounge", "luggage", "visa fee", "immigration",
    ],
  },
];

const EXTERNAL_CATEGORY_MAP = [
  { target: "Food & Drink", match: /food|drink|restaurant|dining|cafe|coffee|bar|bakery|fast food/i },
  { target: "Entertainment", match: /entertain|movie|cinema|game|bowling|amusement|recreation|sport|music/i },
  { target: "Groceries", match: /grocer|supermarket|market|convenience/i },
  { target: "Transport", match: /transport|transit|taxi|fuel|gas|parking|auto|commute/i },
  { target: "Shopping", match: /shop|retail|cloth|apparel|electron|department|merchandise/i },
  { target: "Subscriptions", match: /subscri|digital|software|stream/i },
  { target: "Health", match: /health|medical|pharmacy|fitness|wellness|personal care|beauty/i },
  { target: "Bills & Fees", match: /bill|utilit|telecom|insurance|fee|service|rent/i },
  { target: "Travel", match: /travel|hotel|airline|flight|lodging|vacation/i },
];

function normalizeCategory(rawCat) {
  if (!rawCat) return "";
  const trimmed = String(rawCat).trim();
  const exact = CATEGORIES.find((c) => c.name.toLowerCase() === trimmed.toLowerCase());
  if (exact) return exact.name;
  for (const m of EXTERNAL_CATEGORY_MAP) {
    if (m.match.test(trimmed)) return m.target;
  }
  return "";
}

const CURRENCY_SYMBOLS = { HKD: "HK$", USD: "$", EUR: "€", GBP: "£", JPY: "¥" };

function symbolFor(code) {
  return CURRENCY_SYMBOLS[code] || code || "HK$";
}

function getApiKey() {
  return process.env.API_KEY || "dev-apple-pay-key";
}

function defaultSeed() {
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  return {
    schema_version: 2,
    currency: "HKD",
    labels: ["Coffee ☕", "Lunch", "Must Haves", "Wants", "Work", "Apple Pay"],
    accounts: [
      { id: "acc_monthly", name: "Monthly expenses", type: "Wallet", currency: "HKD", color: "#12c48b", initial_balance: 0, is_apple_pay: false },
      { id: "acc_visa_1234", name: "Visa •••• 1234", type: "Apple Pay Card", currency: "HKD", color: "#4c6ef5", initial_balance: 0, is_apple_pay: true },
      { id: "acc_mc_5678", name: "Mastercard •••• 5678", type: "Apple Pay Card", currency: "HKD", color: "#f97316", initial_balance: 0, is_apple_pay: true },
    ],
    budgets: [
      { id: "bud_total", category: "Total Monthly", month: ym, limit: 12000 },
      { id: "bud_food", category: "Food & Drink", month: ym, limit: 2800 },
      { id: "bud_groceries", category: "Groceries", month: ym, limit: 2500 },
      { id: "bud_transport", category: "Transport", month: ym, limit: 1200 },
      { id: "bud_shopping", category: "Shopping", month: ym, limit: 3000 },
      { id: "bud_subs", category: "Subscriptions", month: ym, limit: 600 },
    ],
    transactions: [],
  };
}

let blobModPromise = null;
function loadBlobModule() {
  if (!blobModPromise) blobModPromise = import("@vercel/blob");
  return blobModPromise;
}

function useBlobStorage() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

async function readStore() {
  if (useBlobStorage()) {
    const { get } = await loadBlobModule();
    try {
      const res = await get(BLOB_KEY, { access: "private", useCache: false });
      if (res && res.statusCode === 200 && res.stream) {
        const text = await new Response(res.stream).text();
        if (text) return JSON.parse(text);
      }
    } catch (err) {
      // Blob not created yet (404 / BlobNotFoundError) -> seed fresh store
      if (!/not\s*found|404/i.test(String(err?.message || err))) {
        console.error("Blob read warning:", err?.message || err);
      }
    }
    const seed = defaultSeed();
    await writeStore(seed);
    return seed;
  }

  // Local filesystem fallback for dev
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STORE_PATH)) {
    const seed = defaultSeed();
    fs.writeFileSync(STORE_PATH, JSON.stringify(seed, null, 2));
    return seed;
  }
  return JSON.parse(fs.readFileSync(STORE_PATH, "utf8"));
}

async function writeStore(store) {
  const json = JSON.stringify(store, null, 2);
  if (useBlobStorage()) {
    const { put } = await loadBlobModule();
    await put(BLOB_KEY, json, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
    return;
  }
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STORE_PATH, json);
}

function parseAmount(raw) {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return { amount: Math.abs(raw), currency: null };
  }
  if (typeof raw !== "string") return { amount: NaN, currency: null };
  const trimmed = raw.trim();
  let currency = null;
  if (/HK\$|HKD/i.test(trimmed)) currency = "HKD";
  else if (/US\$|USD|\$/i.test(trimmed)) currency = "USD";
  else if (/€|EUR/i.test(trimmed)) currency = "EUR";
  else if (/£|GBP/i.test(trimmed)) currency = "GBP";
  else if (/¥|JPY/i.test(trimmed)) currency = "JPY";

  let numeric = trimmed.replace(/[^0-9,.-]/g, "");
  if (numeric.includes(",") && !numeric.includes(".")) {
    const parts = numeric.split(",");
    if (parts[parts.length - 1].length === 2) numeric = numeric.replace(",", ".");
    else numeric = numeric.replace(/,/g, "");
  } else {
    numeric = numeric.replace(/,/g, "");
  }
  return { amount: Math.abs(parseFloat(numeric)), currency };
}

function autoCategorize(merchant, name, note, store = null) {
  const mKey = String(merchant || "").trim().toLowerCase();
  if (store && store.merchant_categories && mKey && store.merchant_categories[mKey]) {
    return store.merchant_categories[mKey];
  }
  const haystack = `${merchant || ""} ${name || ""} ${note || ""}`.toLowerCase();
  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) return rule.category;
  }
  return "Other";
}

function parseNotificationPayload(body) {
  const title = String(body.title || "").trim();
  const subtitle = String(body.subtitle || "").trim();
  const msgBody = String(body.body || body.text || "").trim();
  const app = String(body.app || "").trim();
  const combined = [title, subtitle, msgBody].filter(Boolean).join(" · ");

  // Strip "Remaining value / Balance: HK$..." suffix so we don't mistakenly parse the balance as the spend
  const spendSegment = combined.split(/remaining\s*(?:value|balance)|balance\s*[:is]|餘額/i)[0] || combined;

  // Match currency amounts like HK$12.50, -$24.80, $45, HKD 18.50, 12.50 HKD
  const amtMatch =
    spendSegment.match(/(?:HK\$|US\$|HKD|USD|\$|€|£|¥)\s*[-−]?\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)/i) ||
    spendSegment.match(/[-−]\s*(?:HK\$|US\$|\$|€|£|¥)?\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)/i) ||
    spendSegment.match(/([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)\s*(?:HKD|USD|EUR|GBP|JPY)/i);

  if (!amtMatch) {
    return { skip: true, reason: "No transaction amount found (e.g., tap-in or promo alert)" };
  }
  const amount = Math.abs(parseFloat(amtMatch[1].replace(/,/g, "")));
  if (!Number.isFinite(amount) || amount <= 0) {
    return { skip: true, reason: "Amount is zero or invalid" };
  }

  let currency = "HKD";
  if (/US\$|USD/i.test(amtMatch[0])) currency = "USD";
  else if (/€|EUR/i.test(amtMatch[0])) currency = "EUR";
  else if (/£|GBP/i.test(amtMatch[0])) currency = "GBP";
  else if (/¥|JPY/i.test(amtMatch[0])) currency = "JPY";

  const isTopUp = /\+\s*(?:HK\$|US\$|HKD|USD|\$)|\bcredit\b|top[\s-]?up|add\s*value|reload|aavs|fare\s*subsidy|增值/i.test(spendSegment);
  const isOctopus = /octopus|八達通/i.test(`${app} ${combined}`);

  // Skip Octopus top-ups / credits / fare subsidies so they don't get double-counted as expenses
  if (isTopUp && isOctopus) {
    return { skip: true, reason: "Octopus credit/top-up skipped to avoid double-counting" };
  }

  const isExplicitTransit = /\b(?:for\s+train|for\s+bus|mtr|kmb|citybus|minibus|tram|ferry|taxi)\b|港鐵|巴士|小巴|電車|渡輪|的士/i.test(spendSegment);

  // Extract merchant / station name
  let merchant = "";
  const atMatch = spendSegment.match(/\b(?:at|to|from)\s+([A-Za-z0-9 '&.\-()/]+?)(?:\.|,|;|$|\s+on\b|\s+for\b|\s+via\b)/i);
  if (atMatch && atMatch[1].trim().length >= 2) {
    merchant = atMatch[1].trim();
  } else if (title && !/^(octopus|wallet|apple pay|notification|transaction|payment)/i.test(title)) {
    merchant = title;
  } else if (/for\s+train|mtr|港鐵/i.test(spendSegment)) {
    merchant = "MTR Corporation Limited";
  } else if (/for\s+bus|kmb|citybus|bus|巴士/i.test(spendSegment)) {
    merchant = "Bus";
  } else {
    merchant = isOctopus ? "Octopus Payment" : (app || "Wallet Payment");
  }

  const card = isOctopus ? "Octopus" : (app || "Apple Pay");
  const type = "expense";
  let category;
  if (isExplicitTransit) {
    category = "Transport";
  } else if (isOctopus && merchant === "Octopus Payment") {
    // User's default Octopus purchase rule: under HK$20 -> Transport, HK$20+ -> Food & Drink
    category = amount < 20 ? "Transport" : "Food & Drink";
  } else {
    category = autoCategorize(merchant, combined, "");
  }

  return {
    skip: false,
    type,
    merchant,
    amount: Number(amount.toFixed(2)),
    currency,
    card,
    category,
    note: combined.slice(0, 140),
    isOctopus,
  };
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, x-api-key",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  if (req.body && typeof req.body === "object") return Promise.resolve(req.body);
  if (typeof req.body === "string") {
    try { return Promise.resolve(JSON.parse(req.body)); }
    catch { return Promise.reject(new Error("Invalid JSON body")); }
  }
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 2e6) {
        req.destroy();
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try { resolve(JSON.parse(body)); }
      catch { reject(new Error("Invalid JSON body")); }
    });
    req.on("error", reject);
  });
}

function isSameOriginBrowser(req) {
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").toLowerCase();
  const origin = String(req.headers.origin || req.headers.referer || "").toLowerCase();
  if (!host || !origin) return false;
  try {
    return new URL(origin).host.toLowerCase() === host;
  } catch {
    return false;
  }
}

function computeSummary(store, month, categoryFilter, accountFilter) {
  const txAll = [...store.transactions].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const accountStats = store.accounts.map((acc) => {
    const accTx = store.transactions.filter((t) => t.card === acc.name);
    const inflow = accTx.filter((t) => t.type === "income").reduce((s, t) => s + Number(t.amount || 0), 0);
    const outflow = accTx.filter((t) => t.type !== "income").reduce((s, t) => s + Number(t.amount || 0), 0);
    const monthOutflow = accTx
      .filter((t) => t.type !== "income" && (!month || month === "all" || (t.created_at || "").startsWith(month)))
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    const balance = Number((Number(acc.initial_balance || 0) + inflow - outflow).toFixed(2));
    return { ...acc, inflow, outflow, month_outflow: Number(monthOutflow.toFixed(2)), balance, tx_count: accTx.length };
  });

  const totalWealth = Number(accountStats.reduce((s, a) => s + a.balance, 0).toFixed(2));
  let filtered = txAll;
  if (month && month !== "all") filtered = filtered.filter((t) => (t.created_at || "").startsWith(month));
  if (categoryFilter && categoryFilter !== "all") filtered = filtered.filter((t) => t.category === categoryFilter);
  if (accountFilter && accountFilter !== "all") filtered = filtered.filter((t) => t.card === accountFilter);

  const inflow = Number(filtered.filter((t) => t.type === "income").reduce((s, t) => s + Number(t.amount || 0), 0).toFixed(2));
  const outflow = Number(filtered.filter((t) => t.type !== "income").reduce((s, t) => s + Number(t.amount || 0), 0).toFixed(2));
  const cashFlow = Number((inflow - outflow).toFixed(2));

  const byCategory = {};
  const byIncomeCategory = {};
  const byMerchant = {};
  for (const t of filtered) {
    const amt = Number(t.amount || 0);
    if (t.type === "income") {
      byIncomeCategory[t.category] = Number(((byIncomeCategory[t.category] || 0) + amt).toFixed(2));
    } else {
      byCategory[t.category] = Number(((byCategory[t.category] || 0) + amt).toFixed(2));
      const mKey = t.merchant || "Unknown";
      if (!byMerchant[mKey]) byMerchant[mKey] = { merchant: mKey, total: 0, count: 0, category: t.category, card: t.card, source: t.source, last_at: t.created_at };
      byMerchant[mKey].total = Number((byMerchant[mKey].total + amt).toFixed(2));
      byMerchant[mKey].count += 1;
      if (new Date(t.created_at) > new Date(byMerchant[mKey].last_at)) byMerchant[mKey].last_at = t.created_at;
    }
  }

  const merchants = Object.values(byMerchant).sort((a, b) => b.total - a.total);
  const scheduled = store.transactions.filter((t) => t.repeat && t.repeat !== "none");
  const activeMonth = month && month !== "all" ? month : new Date().toISOString().slice(0, 7);
  const totalBudgetRow = store.budgets.find((b) => b.category === "Total Monthly" && b.month === activeMonth) || store.budgets.find((b) => b.category === "Total Monthly");
  const totalBudget = totalBudgetRow ? Number(totalBudgetRow.limit) : 12000;

  return {
    currency: store.currency,
    currency_symbol: symbolFor(store.currency),
    month: month || "all",
    total_wealth: totalWealth,
    inflow,
    outflow,
    cash_flow: cashFlow,
    total_spent: outflow,
    total_budget: totalBudget,
    transaction_count: filtered.length,
    apple_pay_count: filtered.filter((t) => t.source === "apple_pay").length,
    by_category: byCategory,
    by_income_category: byIncomeCategory,
    merchants,
    accounts: accountStats,
    budgets: store.budgets,
    scheduled,
    categories: CATEGORIES,
    labels: store.labels || [],
  };
}

async function handleApi(req, res) {
  if (req.method === "OPTIONS") return sendJson(res, 204, {});

  const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost";
  const url = new URL(req.url, `https://${host}`);
  const rewrittenRoute = url.searchParams.get("__route");
  const pathname = rewrittenRoute ? `/api/${rewrittenRoute.replace(/^\/+/, "")}` : url.pathname;
  const apiKey = getApiKey();

  try {
    if (pathname === "/api/config" && req.method === "GET") {
      const store = await readStore();
      return sendJson(res, 200, {
        webhook_path: "/api/transactions",
        currency: store.currency,
        currency_symbol: symbolFor(store.currency),
        api_key_header: "x-api-key",
        api_key_hint: apiKey === "dev-apple-pay-key" ? "dev-apple-pay-key" : "(configured via Vercel API_KEY env)",
        storage: useBlobStorage() ? "vercel-blob-private" : "local-json",
        categories: CATEGORIES,
      });
    }

    if (pathname === "/api/summary" && req.method === "GET") {
      const store = await readStore();
      const month = url.searchParams.get("month") || "";
      const category = url.searchParams.get("category") || "all";
      const account = url.searchParams.get("account") || "all";
      return sendJson(res, 200, computeSummary(store, month, category, account));
    }

    if (pathname === "/api/transactions" && req.method === "GET") {
      const store = await readStore();
      const month = url.searchParams.get("month");
      const card = url.searchParams.get("card");
      const category = url.searchParams.get("category");
      let list = [...store.transactions].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      if (month && month !== "all") list = list.filter((t) => (t.created_at || "").startsWith(month));
      if (card && card !== "all") list = list.filter((t) => t.card === card);
      if (category && category !== "all") list = list.filter((t) => t.category === category);
      return sendJson(res, 200, { transactions: list, currency: store.currency, currency_symbol: symbolFor(store.currency) });
    }

    if (pathname === "/api/notification" && req.method === "POST") {
      const reqKey = req.headers["x-api-key"];
      const sameOrigin = isSameOriginBrowser(req);
      if (reqKey !== undefined) {
        if (reqKey !== apiKey) return sendJson(res, 401, { error: "Invalid x-api-key" });
      } else if (!sameOrigin && process.env.API_KEY) {
        return sendJson(res, 401, { error: "Missing x-api-key header" });
      }

      const body = await readBody(req);
      console.log("[notification]", JSON.stringify({ app: body.app, title: body.title, body: body.body }));
      const parsed = parseNotificationPayload(body);
      if (parsed.skip) {
        return sendJson(res, 200, { ok: true, skipped: true, reason: parsed.reason });
      }

      const store = await readStore();
      const tx = {
        id: `tx_${crypto.randomBytes(6).toString("hex")}`,
        type: parsed.type,
        merchant: parsed.merchant,
        amount: parsed.amount,
        currency: parsed.currency || store.currency,
        card: parsed.card,
        category: parsed.category,
        source: "apple_pay",
        note: parsed.note,
        labels: parsed.isOctopus ? ["Octopus", "Apple Pay"] : ["Apple Pay"],
        repeat: "none",
        created_at: body.date ? new Date(body.date).toISOString() : new Date().toISOString(),
      };

      store.transactions.unshift(tx);
      store.labels = store.labels || [];
      for (const lbl of tx.labels) {
        if (!store.labels.includes(lbl)) store.labels.push(lbl);
      }
      if (tx.card && !store.accounts.some((a) => a.name === tx.card)) {
        const color = parsed.isOctopus ? "#f97316" : "#12c48b";
        store.accounts.push({
          id: `acc_${crypto.randomBytes(4).toString("hex")}`,
          name: tx.card,
          type: parsed.isOctopus ? "Transit Card" : "Apple Pay Card",
          currency: tx.currency,
          color,
          initial_balance: 0,
          is_apple_pay: true,
        });
      }

      await writeStore(store);
      return sendJson(res, 201, { ok: true, transaction: tx });
    }

    if (pathname === "/api/transactions" && req.method === "POST") {
      const reqKey = req.headers["x-api-key"];
      const sameOrigin = isSameOriginBrowser(req);
      // Enforce API key whenever x-api-key header is sent OR request comes from outside the browser UI (e.g., iOS Shortcuts / curl)
      if (reqKey !== undefined) {
        if (reqKey !== apiKey) return sendJson(res, 401, { error: "Invalid x-api-key" });
      } else if (!sameOrigin && process.env.API_KEY) {
        return sendJson(res, 401, { error: "Missing x-api-key header" });
      }

      const body = await readBody(req);
      const merchant = (body.merchant || body.name || body.note || "").trim() || "Unknown Merchant";
      const parsed = parseAmount(body.amount);
      if (!Number.isFinite(parsed.amount) || parsed.amount <= 0) {
        return sendJson(res, 400, {
          error: "Invalid amount. Provide a positive number or currency string like '$5.75' or 'HK$48.00'.",
          received: body.amount,
        });
      }

      const store = await readStore();
      const type = ["expense", "income", "transfer"].includes(body.type) ? body.type : "expense";
      const card = (body.card || body.wallet || "Visa •••• 1234").trim();
      const normalizedIncomingCat = normalizeCategory(body.category);
      const category = normalizedIncomingCat || (type === "income" ? "Salary" : autoCategorize(body.merchant, body.name, body.note, store));
      const source = body.source || (reqKey ? "apple_pay" : "manual");
      const createdAt = body.timestamp || body.date ? new Date(body.timestamp || body.date).toISOString() : new Date().toISOString();
      const labels = Array.isArray(body.labels)
        ? body.labels.map((l) => String(l).trim()).filter(Boolean)
        : source === "apple_pay"
        ? ["Apple Pay"]
        : [];
      const repeat = ["none", "weekly", "monthly", "yearly"].includes(body.repeat) ? body.repeat : "none";

      const tx = {
        id: `tx_${crypto.randomBytes(6).toString("hex")}`,
        type,
        merchant,
        amount: Number(parsed.amount.toFixed(2)),
        currency: body.currency || parsed.currency || store.currency,
        card,
        category,
        source,
        note: (body.note || "").trim(),
        labels,
        repeat,
        created_at: createdAt,
      };

      store.transactions.unshift(tx);
      store.labels = store.labels || [];
      for (const lbl of labels) {
        if (!store.labels.includes(lbl)) store.labels.push(lbl);
      }

      if (card && !store.accounts.some((a) => a.name === card)) {
        const colors = ["#12c48b", "#4c6ef5", "#f97316", "#ec4899", "#a855f7"];
        store.accounts.push({
          id: `acc_${crypto.randomBytes(4).toString("hex")}`,
          name: card,
          type: source === "apple_pay" ? "Apple Pay Card" : "Wallet",
          currency: tx.currency,
          color: colors[store.accounts.length % colors.length],
          initial_balance: 0,
          is_apple_pay: source === "apple_pay",
        });
      }

      await writeStore(store);
      return sendJson(res, 201, { ok: true, transaction: tx });
    }

    if (pathname === "/api/import" && req.method === "POST") {
      const body = await readBody(req);
      const rows = Array.isArray(body.rows) ? body.rows : [];
      const store = await readStore();
      let imported = 0;
      for (const r of rows) {
        const parsed = parseAmount(r.amount);
        if (!Number.isFinite(parsed.amount) || parsed.amount <= 0) continue;
        const merchant = String(r.merchant || r.description || "Imported Item").trim();
        const card = String(r.card || r.account || "Monthly expenses").trim();
        const type = r.type === "income" || String(r.amount).trim().startsWith("+") ? "income" : "expense";
        store.transactions.unshift({
          id: `tx_${crypto.randomBytes(6).toString("hex")}`,
          type,
          merchant,
          amount: Number(parsed.amount.toFixed(2)),
          currency: r.currency || parsed.currency || store.currency,
          card,
          category: (r.category || "").trim() || autoCategorize(merchant, "", ""),
          source: "csv",
          note: String(r.note || "Imported from CSV").trim(),
          labels: [],
          repeat: "none",
          created_at: r.date ? new Date(r.date).toISOString() : new Date().toISOString(),
        });
        imported++;
      }
      await writeStore(store);
      return sendJson(res, 200, { ok: true, imported });
    }

    if (pathname === "/api/accounts" && req.method === "POST") {
      const body = await readBody(req);
      const name = String(body.name || "").trim();
      if (!name) return sendJson(res, 400, { error: "Account name is required" });
      const store = await readStore();
      const colors = ["#12c48b", "#4c6ef5", "#f97316", "#ec4899", "#a855f7"];
      const acc = {
        id: `acc_${crypto.randomBytes(4).toString("hex")}`,
        name,
        type: String(body.type || "Apple Pay Card").trim(),
        currency: String(body.currency || store.currency).trim(),
        color: body.color || colors[store.accounts.length % colors.length],
        initial_balance: Number(body.initial_balance || 0),
        is_apple_pay: body.type === "Apple Pay Card" || Boolean(body.is_apple_pay),
      };
      store.accounts.push(acc);
      await writeStore(store);
      return sendJson(res, 201, { ok: true, account: acc });
    }

    if (pathname.startsWith("/api/transactions/") && req.method === "PATCH") {
      const id = pathname.split("/")[3];
      const body = await readBody(req);
      const store = await readStore();
      const tx = store.transactions.find((t) => t.id === id);
      if (!tx) return sendJson(res, 404, { error: "Transaction not found" });
      if (body.category !== undefined) {
        tx.category = String(body.category).trim();
        if (tx.merchant && tx.category && tx.category !== "Other") {
          store.merchant_categories = store.merchant_categories || {};
          store.merchant_categories[tx.merchant.trim().toLowerCase()] = tx.category;
        }
      }
      if (body.note !== undefined) tx.note = String(body.note).trim();
      if (body.merchant !== undefined) tx.merchant = String(body.merchant).trim();
      if (body.card !== undefined) tx.card = String(body.card).trim();
      if (body.type !== undefined) tx.type = String(body.type).trim();
      if (body.repeat !== undefined) tx.repeat = String(body.repeat).trim();
      if (body.date) tx.created_at = new Date(body.date).toISOString();
      if (Array.isArray(body.labels)) tx.labels = body.labels;
      if (body.amount !== undefined) {
        const parsed = parseAmount(body.amount);
        if (Number.isFinite(parsed.amount) && parsed.amount > 0) tx.amount = Number(parsed.amount.toFixed(2));
      }
      await writeStore(store);
      return sendJson(res, 200, { ok: true, transaction: tx });
    }

    if (pathname.startsWith("/api/transactions/") && req.method === "DELETE") {
      const id = pathname.split("/")[3];
      const store = await readStore();
      const before = store.transactions.length;
      store.transactions = store.transactions.filter((t) => t.id !== id);
      if (store.transactions.length === before) return sendJson(res, 404, { error: "Transaction not found" });
      await writeStore(store);
      return sendJson(res, 200, { ok: true, deleted_id: id });
    }

    if (pathname === "/api/budgets" && req.method === "POST") {
      const body = await readBody(req);
      const store = await readStore();
      const category = String(body.category || "").trim();
      const limit = Number(body.limit);
      const month = String(body.month || new Date().toISOString().slice(0, 7));
      if (!category || !Number.isFinite(limit) || limit <= 0) {
        return sendJson(res, 400, { error: "Provide valid category and positive limit." });
      }
      const existing = store.budgets.find((b) => b.category === category && b.month === month);
      if (existing) existing.limit = limit;
      else store.budgets.push({ id: `bud_${crypto.randomBytes(4).toString("hex")}`, category, month, limit });
      await writeStore(store);
      return sendJson(res, 200, { ok: true, budgets: store.budgets });
    }

    return sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    console.error("API error:", err);
    return sendJson(res, 500, { error: err.message || "Internal server error" });
  }
}

module.exports = { handleApi };

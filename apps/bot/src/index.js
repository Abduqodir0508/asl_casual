import 'dotenv/config';
import { Telegraf, Markup, session } from 'telegraf';
import { formatUZS, BRAND } from '@asl/shared';
import { api } from './api.js';

const TOKEN = String(process.env.TELEGRAM_BOT_TOKEN || process.env.BOT_TOKEN || '').trim();
const WEB_APP_URL = String(process.env.WEB_APP_URL || 'http://localhost:3000').trim();
const BOT_MODE = String(process.env.BOT_MODE || 'polling').trim().toLowerCase();

// Prevent polling conflicts inside Vercel/serverless or webhook mode
if (process.env.VERCEL || BOT_MODE === 'webhook') {
  console.log(
    '[ASL Bot] Skipping long-polling bot.launch() because BOT_MODE=webhook or running on Vercel. Use /api/telegram/webhook instead.'
  );
  process.exit(0);
}

// Fail-fast startup diagnostics listing exact missing keys
const ADMIN_IDS = new Set(
  [
    process.env.ADMIN_TG_IDS,
    process.env.ADMIN_USER_ID,
    process.env.ADMIN_CHAT_IDS,
    process.env.ADMIN_CHAT_ID,
  ]
    .filter(Boolean)
    .flatMap((val) => String(val).split(','))
    .map((s) => s.trim())
    .filter((s) => /^-?\d+$/.test(s))
    .map((s) => {
      try {
        return BigInt(s).toString();
      } catch {
        return s;
      }
    })
);

const missingEnv = [];
if (!TOKEN) missingEnv.push('TELEGRAM_BOT_TOKEN');
if (ADMIN_IDS.size === 0) missingEnv.push('ADMIN_TG_IDS');
if (!String(process.env.ADMIN_API_KEY || '').trim()) missingEnv.push('ADMIN_API_KEY');

if (!TOKEN) {
  console.error(`[ASL Bot] Startup aborted. Missing env keys: ${missingEnv.join(', ')}`);
  console.error('[ASL Bot] Copy .env.example to apps/bot/.env and fill in the required keys.');
  process.exit(1);
}
if (missingEnv.length > 0) {
  console.warn(`[ASL Bot] Warning — missing optional/admin env keys: ${missingEnv.join(', ')}`);
}

const bot = new Telegraf(TOKEN);
bot.use(session());

const isAdmin = (ctx) => {
  const id = String(ctx.from?.id || '').trim();
  return Boolean(id && ADMIN_IDS.has(id));
};

const requireAdmin = (ctx) => {
  if (!isAdmin(ctx)) {
    ctx.reply('⛔ Bu buyruq faqat ASL CASUAL adminlari uchun.');
    return false;
  }
  return true;
};

const storeButton = (label = '🛍 Do‘konni ochish') =>
  WEB_APP_URL.startsWith('https://')
    ? Markup.button.webApp(label, WEB_APP_URL)
    : Markup.button.url(label, WEB_APP_URL);

// Role-based INLINE keyboard (never shows Admin Panel to regular users)
const mainInlineKeyboard = (ctx) => {
  const buttons = [
    [storeButton('🛍 Do‘konni ochish')],
    [
      Markup.button.callback('🧥 Kolleksiya', 'cmd_catalog'),
      Markup.button.callback('📦 Buyurtmalarim', 'cmd_orders'),
    ],
    [
      Markup.button.url('📞 Admin bilan aloqa', `tel:${BRAND.phoneRaw}`),
      Markup.button.url('📸 Instagram', BRAND.instagramUrl),
    ],
  ];
  if (isAdmin(ctx)) {
    buttons.push([Markup.button.callback('🔐 Admin Panel', 'cmd_admin')]);
  }
  return Markup.inlineKeyboard(buttons);
};

// Role-based PERSISTENT reply keyboard (never shows Admin Panel to regular users)
const persistentReplyKeyboard = (ctx) => {
  const storeBtn = WEB_APP_URL.startsWith('https://')
    ? Markup.button.webApp('🛍 Do‘konni ochish', WEB_APP_URL)
    : '🛍 Do‘konni ochish';

  const rows = [
    [storeBtn],
    ['🧥 Kolleksiya', '📦 Buyurtmalarim'],
  ];
  if (isAdmin(ctx)) {
    rows.push(['🔐 Admin Panel']);
  }
  return Markup.keyboard(rows).resize();
};

// Format rich HTML order notification (shared format with apps/web/src/lib/db.js)
function formatOrderHtml(order, heading = 'YANGI BUYURTMA — ASL CASUAL') {
  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const coords = order.coordinates?.lat && order.coordinates?.lng ? order.coordinates : null;
  const gmapsUrl = coords
    ? `https://maps.google.com/?q=${coords.lat},${coords.lng}`
    : null;
  const yandexUrl = coords
    ? `https://yandex.uz/maps/?pt=${coords.lng},${coords.lat}&z=16&l=map`
    : null;

  const userLines = [
    `👤 <b>Mijoz:</b> ${esc(order.customer_name)}`,
    `📞 <b>Telefon:</b> ${esc(order.phone)}`,
    order.tg_username ? `💬 <b>Telegram:</b> @${esc(String(order.tg_username).replace(/^@/, ''))}` : null,
    order.tg_user_id ? `🪪 <b>TG ID:</b> <code>${esc(order.tg_user_id)}</code>` : null,
    order.user_id ? `🔑 <b>User ID:</b> <code>${esc(order.user_id)}</code>` : null,
  ].filter(Boolean);

  const itemLines = (order.items_json || []).map(
    (i, idx) =>
      `${idx + 1}. <b>${esc(i.title)}</b>\n    O‘lcham: ${esc(i.size)} | Rang: ${esc(i.color)} | ${i.qty} dona × ${Number(i.unit_price_uzs || 0).toLocaleString('ru-RU')} = <b>${Number(i.line_total_uzs || 0).toLocaleString('ru-RU')} so'm</b>`
  );

  return [
    `🛍 <b>${esc(heading)}</b>`,
    `━━━━━━━━━━━━━━━━━━`,
    `🆔 <b>Buyurtma:</b> <code>${esc(order.id)}</code>`,
    `📍 <b>Manba:</b> ${esc(String(order.source || 'web').toUpperCase())}`,
    ``,
    ...userLines,
    ``,
    order.address ? `🏠 <b>Manzil:</b> ${esc(order.address)}` : null,
    coords
      ? `🗺 <b>Xarita:</b> <a href="${gmapsUrl}">Google Maps</a> · <a href="${yandexUrl}">Yandex Maps</a>\n📌 <code>${coords.lat}, ${coords.lng}</code>`
      : null,
    order.notes ? `📝 <b>Izoh:</b> ${esc(order.notes)}` : null,
    ``,
    `<b>Buyurtma tarkibi:</b>`,
    ...itemLines,
    ``,
    `💰 <b>JAMI: ${Number(order.total_uzs || 0).toLocaleString('ru-RU')} so'm</b>`,
  ]
    .filter((l) => l !== null)
    .join('\n');
}

// =============================================================================
// /start
// =============================================================================
bot.start(async (ctx) => {
  const welcome = [
    `*${BRAND.name}* — Premium Menswear`,
    `━━━━━━━━━━━━━━━━━━`,
    `Erkaklar uchun premium kurtkalar va klassik kundalik ustki kiyimlar.`,
    `Xitoydan import • Klassik bichim • Kundalik qulaylik`,
    ``,
    `📞 Admin: ${BRAND.phone}`,
    ``,
    `Buyurtma berish uchun «Do‘konni ochish» tugmasini bosing:`,
  ].join('\n');

  await ctx.replyWithMarkdown(welcome, persistentReplyKeyboard(ctx));
  await ctx.reply('Tezkor menyu:', mainInlineKeyboard(ctx));
});

// Handle persistent keyboard button taps
bot.hears('🧥 Kolleksiya', sendCatalog);
bot.hears('📦 Buyurtmalarim', sendOrders);
bot.hears('🛍 Do‘konni ochish', (ctx) =>
  ctx.reply(`Do‘kon manzili: ${WEB_APP_URL}`, mainInlineKeyboard(ctx))
);
bot.hears('🔐 Admin Panel', (ctx) => {
  if (!isAdmin(ctx)) return; // Silently ignore unauthorized tap
  return sendAdminHelp(ctx);
});

// =============================================================================
// /catalog
// =============================================================================
async function sendCatalog(ctx) {
  try {
    const products = await api.listProducts();
    if (products.length === 0) {
      return ctx.reply('Hozircha kolleksiya bo‘sh.');
    }

    const lines = [
      `🧥 *ASL CASUAL — JONLI KATALOG*`,
      `━━━━━━━━━━━━━━━━━━`,
      ...products.slice(0, 12).map((p, idx) => {
        const old =
          p.compare_price_uzs && p.compare_price_uzs > p.price_uzs
            ? ` ~${formatUZS(p.compare_price_uzs)}~`
            : '';
        const stockText = p.stock > 0 ? `✅ ${p.stock} dona` : '❌ Tugagan';
        return [
          `*${idx + 1}. ${p.title}*`,
          `   💰 *${formatUZS(p.price_uzs)}*${old} | ${stockText}`,
          `   📐 O‘lchamlar: ${(p.sizes || []).join(', ')}`,
          `   🆔 \`${p.slug}\``,
        ].join('\n');
      }),
      ``,
      `🛒 Buyurtma berish uchun Mini App’ni oching yoki admin bilan bog‘laning: ${BRAND.phone}`,
    ];

    const buttons = products.slice(0, 6).map((p) => [
      Markup.button.callback(`⚡ Tez buyurtma: ${p.title}`, `quick_order:${p.id}`),
    ]);

    buttons.unshift([storeButton('🛍 3D Vitrina (Do‘konni ochish)')]);

    await ctx.replyWithMarkdown(lines.join('\n'), Markup.inlineKeyboard(buttons));
  } catch (err) {
    await ctx.reply(`❌ Katalog yuklanmadi: ${err.message}`);
  }
}

bot.command('catalog', sendCatalog);
bot.action('cmd_catalog', async (ctx) => {
  await ctx.answerCbQuery();
  await sendCatalog(ctx);
});

// Quick order via bot callback
bot.action(/^quick_order:(.+)$/, async (ctx) => {
  await ctx.answerCbQuery();
  const productId = ctx.match[1];
  ctx.session = ctx.session || {};
  ctx.session.quickOrder = { productId, step: 'phone' };
  await ctx.reply(
    '📞 Telefon raqamingizni yuboring (masalan: +998 94 123 45 67) yoki /cancel yozing:'
  );
});

// =============================================================================
// /orders
// =============================================================================
async function sendOrders(ctx) {
  try {
    const admin = isAdmin(ctx);
    const orders = await api.listOrders(admin ? undefined : String(ctx.from.id));

    if (orders.length === 0) {
      return ctx.reply('📦 Buyurtmalar topilmadi.');
    }

    const lines = [
      admin ? `📦 *BARCHA BUYURTMALAR (ADMIN)*` : `📦 *MENING BUYURTMALARIM*`,
      `━━━━━━━━━━━━━━━━━━`,
      ...orders.slice(0, 10).map((o) => {
        const items = (o.items_json || [])
          .map((i) => `${i.title} (${i.size}) ×${i.qty}`)
          .join(', ');
        return [
          `🆔 \`${o.id}\` • *${String(o.status || 'new').toUpperCase()}* (${o.source})`,
          `👤 ${o.customer_name} | ${o.phone}`,
          `🧥 ${items}`,
          o.address ? `🏠 ${o.address}` : null,
          `💰 *${formatUZS(o.total_uzs)}*`,
          `────────────`,
        ]
          .filter(Boolean)
          .join('\n');
      }),
    ];

    await ctx.replyWithMarkdown(lines.join('\n'));
  } catch (err) {
    await ctx.reply(`❌ Buyurtmalar yuklanmadi: ${err.message}`);
  }
}

bot.command('orders', sendOrders);
bot.action('cmd_orders', async (ctx) => {
  await ctx.answerCbQuery();
  await sendOrders(ctx);
});

// =============================================================================
// ADMIN COMMANDS (Strictly role-protected via env vars)
// =============================================================================
function sendAdminHelp(ctx) {
  if (!requireAdmin(ctx)) return;
  return ctx.replyWithMarkdown(
    [
      `🔐 *ASL CASUAL — ADMIN BUYRUQLAR*`,
      `━━━━━━━━━━━━━━━━━━`,
      `• \`/add_product\` — Yangi mahsulot qo‘shish (bosqichma-bosqich)`,
      `• \`/add_product Nomi | 1050000 | 10 | kurtka\` — Tez qo‘shish`,
      `• \`/price <id_or_slug> <yangi_narx> [eski_narx]\` — Narx yangilash`,
      `• \`/stock <id_or_slug> <qoldiq>\` — Qoldiq yangilash`,
      `• \`/delete <id_or_slug>\` — Mahsulot o‘chirish`,
      `• \`/orders\` — Barcha buyurtmalar`,
      ``,
      `✨ Har bir o‘zgarish Web va Mini App’ga DARHOL sinxronlanadi!`,
    ].join('\n')
  );
}

bot.command('admin', sendAdminHelp);
bot.action('cmd_admin', async (ctx) => {
  if (!isAdmin(ctx)) {
    return ctx.answerCbQuery('⛔ Ruxsat yo‘q', { show_alert: true });
  }
  await ctx.answerCbQuery();
  await sendAdminHelp(ctx);
});

// /cancel wizard
bot.command('cancel', async (ctx) => {
  ctx.session = {};
  await ctx.reply('Bekor qilindi.');
});

// /add_product (supports both quick 1-line and guided wizard)
bot.command('add_product', async (ctx) => {
  if (!requireAdmin(ctx)) return;
  const rawArgs = ctx.message.text.replace(/^\/add_product\s*/i, '').trim();

  if (rawArgs.includes('|')) {
    const [title, price, stock = '10', category = 'kurtka'] = rawArgs
      .split('|')
      .map((s) => s.trim());
    try {
      const product = await api.createProduct({
        title,
        price_uzs: Number(price),
        stock: Number(stock),
        category,
        sizes: ['S', 'M', 'L', 'XL', 'XXL'],
        colors: [{ name: 'Obsidian Black', hex: '#111317' }],
        images: ['/products/asl-wool-stone.jpg'],
        is_featured: true,
      });
      return ctx.replyWithMarkdown(
        `✅ *Mahsulot qo‘shildi va sinxronlandi!*\n\n*${product.title}*\n💰 ${formatUZS(product.price_uzs)} | 📦 ${product.stock} dona\n🆔 \`${product.slug}\``
      );
    } catch (err) {
      return ctx.reply(`❌ Xatolik: ${err.message}`);
    }
  }

  ctx.session = ctx.session || {};
  ctx.session.addProduct = { step: 'title', data: {} };
  await ctx.reply('➕ Yangi mahsulot nomini yuboring (bekor qilish uchun /cancel):');
});

// /price <id_or_slug> <new_price> [compare_price]
bot.command('price', async (ctx) => {
  if (!requireAdmin(ctx)) return;
  const parts = ctx.message.text.trim().split(/\s+/);
  const [, idOrSlug, newPrice, comparePrice] = parts;
  if (!idOrSlug || !newPrice) {
    return ctx.reply('Foydalanish: /price <id_or_slug> <yangi_narx> [eski_narx]');
  }
  try {
    const updates = { price_uzs: Number(newPrice) };
    if (comparePrice) updates.compare_price_uzs = Number(comparePrice);
    const updated = await api.updateProduct(idOrSlug, updates);
    await ctx.replyWithMarkdown(
      `✅ Narx yangilandi:\n*${updated.title}* → *${formatUZS(updated.price_uzs)}*`
    );
  } catch (err) {
    await ctx.reply(`❌ Xatolik: ${err.message}`);
  }
});

// /stock <id_or_slug> <new_stock>
bot.command('stock', async (ctx) => {
  if (!requireAdmin(ctx)) return;
  const [, idOrSlug, stock] = ctx.message.text.trim().split(/\s+/);
  if (!idOrSlug || stock === undefined) {
    return ctx.reply('Foydalanish: /stock <id_or_slug> <qoldiq>');
  }
  try {
    const updated = await api.updateProduct(idOrSlug, { stock: Number(stock) });
    await ctx.replyWithMarkdown(
      `✅ Qoldiq yangilandi:\n*${updated.title}* → *${updated.stock} dona*`
    );
  } catch (err) {
    await ctx.reply(`❌ Xatolik: ${err.message}`);
  }
});

// /delete <id_or_slug>
bot.command('delete', async (ctx) => {
  if (!requireAdmin(ctx)) return;
  const [, idOrSlug] = ctx.message.text.trim().split(/\s+/);
  if (!idOrSlug) {
    return ctx.reply('Foydalanish: /delete <id_or_slug>');
  }
  await ctx.reply(
    `Rostdan ham "${idOrSlug}" mahsulotini o‘chirmoqchimisiz?`,
    Markup.inlineKeyboard([
      [
        Markup.button.callback('✅ Ha, o‘chirish', `confirm_del:${idOrSlug}`),
        Markup.button.callback('❌ Bekor qilish', 'cancel_del'),
      ],
    ])
  );
});

bot.action(/^confirm_del:(.+)$/, async (ctx) => {
  if (!isAdmin(ctx)) return ctx.answerCbQuery('⛔ Ruxsat yo‘q', { show_alert: true });
  const idOrSlug = ctx.match[1];
  try {
    const deleted = await api.deleteProduct(idOrSlug);
    await ctx.answerCbQuery('O‘chirildi');
    await ctx.editMessageText(`🗑 O‘chirildi: ${deleted.title} (${deleted.slug})`);
  } catch (err) {
    await ctx.answerCbQuery('Xatolik');
    await ctx.reply(`❌ Xatolik: ${err.message}`);
  }
});

bot.action('cancel_del', async (ctx) => {
  await ctx.answerCbQuery('Bekor qilindi');
  await ctx.editMessageText('O‘chirish bekor qilindi.');
});

// Text handler for active wizard / quick order sessions
bot.on('text', async (ctx) => {
  const sessionData = ctx.session || {};
  const text = ctx.message.text.trim();

  if (sessionData.quickOrder?.step === 'phone') {
    const { productId } = sessionData.quickOrder;
    try {
      const order = await api.createOrder({
        source: 'bot',
        customer_name:
          [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' ') ||
          'Telegram User',
        phone: text,
        tg_user_id: ctx.from.id,
        tg_username: ctx.from.username,
        items: [{ product_id: productId, size: 'L', color: 'Classic', qty: 1 }],
      });
      ctx.session.quickOrder = null;
      return ctx.replyWithMarkdown(
        `✅ *Buyurtma qabul qilindi!*\n🆔 \`${order.id}\`\n💰 ${formatUZS(order.total_uzs)}\nAdmin tez orada bog‘lanadi: ${BRAND.phone}`
      );
    } catch (err) {
      return ctx.reply(`❌ Xatolik: ${err.message}`);
    }
  }

  const wiz = sessionData.addProduct;
  if (!wiz || !isAdmin(ctx)) return;

  if (wiz.step === 'title') {
    wiz.data.title = text;
    wiz.step = 'price';
    return ctx.reply('💰 Narxini kiriting (UZS, masalan: 1050000):');
  }
  if (wiz.step === 'price') {
    const price = Number(text.replace(/\s+/g, ''));
    if (!Number.isFinite(price) || price <= 0) return ctx.reply('To‘g‘ri raqam kiriting:');
    wiz.data.price_uzs = price;
    wiz.step = 'stock';
    return ctx.reply('📦 Qoldiq sonini kiriting (masalan: 10):');
  }
  if (wiz.step === 'stock') {
    const stock = Math.max(0, Math.floor(Number(text) || 0));
    wiz.data.stock = stock;
    wiz.step = 'category';
    return ctx.reply('🏷 Kategoriya (kurtka / wool / coat / bomber):');
  }
  if (wiz.step === 'category') {
    wiz.data.category = text.toLowerCase();
    wiz.step = 'description';
    return ctx.reply('📝 Qisqacha tavsif kiriting (yoki "-" yuboring):');
  }
  if (wiz.step === 'description') {
    wiz.data.description = text === '-' ? '' : text;
    try {
      const created = await api.createProduct({
        ...wiz.data,
        sizes: ['S', 'M', 'L', 'XL', 'XXL'],
        colors: [{ name: 'Obsidian Black', hex: '#111317' }],
        images: ['/products/asl-wool-stone.jpg'],
        is_featured: true,
      });
      ctx.session.addProduct = null;
      return ctx.replyWithMarkdown(
        `🎉 *Yangi mahsulot qo‘shildi va Web/Mini App’ga sinxronlandi!*\n\n*${created.title}*\n💰 ${formatUZS(created.price_uzs)} | 📦 ${created.stock} dona\n🆔 \`${created.slug}\``
      );
    } catch (err) {
      ctx.session.addProduct = null;
      return ctx.reply(`❌ Xatolik: ${err.message}`);
    }
  }
});

// =============================================================================
// Realtime SSE Listener -> Full Admin Order Alerts
// =============================================================================
const seenOrders = new Set();

async function startEventListener() {
  if (ADMIN_IDS.size === 0) return;

  while (true) {
    try {
      const res = await fetch(`${api.baseUrl}/api/events`, {
        headers: { Accept: 'text/event-stream' },
      });
      if (!res.ok || !res.body) throw new Error(`SSE status ${res.status}`);
      console.log(`[ASL Bot] Realtime SSE connected -> ${api.baseUrl}/api/events`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';

        for (const chunk of parts) {
          const line = chunk.trim();
          if (!line.startsWith('data:')) continue;
          try {
            const evt = JSON.parse(line.slice(5).trim());
            if (evt.type === 'order.created' && evt.payload?.id) {
              const o = evt.payload;
              if (seenOrders.has(o.id)) continue;
              seenOrders.add(o.id);
              const html = formatOrderHtml(o, 'YANGI BUYURTMA (JONLI)');
              for (const adminId of ADMIN_IDS) {
                bot.telegram
                  .sendMessage(adminId, html, {
                    parse_mode: 'HTML',
                    disable_web_page_preview: true,
                  })
                  .catch(() => {});
              }
            }
          } catch {
            // Ignore malformed SSE chunk
          }
        }
      }
    } catch {
      // Retry SSE after short delay
    }
    await new Promise((r) => setTimeout(r, 5000));
  }
}

async function configureBotMenus() {
  // Public command list: NO admin commands exposed to regular users
  await bot.telegram
    .setMyCommands([
      { command: 'start', description: 'Botni boshlash va do‘konni ochish' },
      { command: 'catalog', description: 'Kurtkalar katalogi' },
      { command: 'orders', description: 'Mening buyurtmalarim' },
    ])
    .catch(() => {});

  // Set bottom-left Telegram Menu Button to open Mini App when HTTPS URL is configured
  if (WEB_APP_URL.startsWith('https://')) {
    await bot.telegram
      .setChatMenuButton({
        menuButton: {
          type: 'web_app',
          text: 'Do‘konni ochish',
          web_app: { url: WEB_APP_URL },
        },
      })
      .catch(() => {});
  }
}

bot.launch().then(async () => {
  console.log(`[ASL Bot] Running as @${bot.botInfo?.username || 'aslcasual_bot'}`);
  console.log(`[ASL Bot] Connected to shared API: ${api.baseUrl}`);
  await configureBotMenus();
  startEventListener();
});

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));

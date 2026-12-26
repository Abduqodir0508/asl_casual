import 'dotenv/config';
import { Telegraf, Markup, session } from 'telegraf';
import { formatUZS, BRAND } from '@asl/shared';
import { api } from './api.js';

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const WEB_APP_URL = process.env.WEB_APP_URL || 'http://localhost:3000';
const ADMIN_IDS = new Set(
  (process.env.ADMIN_TG_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);

if (!TOKEN) {
  console.error('[ASL Bot] Missing TELEGRAM_BOT_TOKEN in environment.');
  console.error('[ASL Bot] Copy .env.example to apps/bot/.env and add your bot token from @BotFather.');
  process.exit(1);
}

const bot = new Telegraf(TOKEN);
bot.use(session());

const isAdmin = (ctx) => {
  const id = String(ctx.from?.id || '');
  return id && ADMIN_IDS.has(id);
};

const requireAdmin = (ctx) => {
  if (!isAdmin(ctx)) {
    ctx.reply('⛔ Bu buyruq faqat ASL CASUAL adminlari uchun.');
    return false;
  }
  return true;
};

const mainKeyboard = (ctx) => {
  const buttons = [
    [
      WEB_APP_URL.startsWith('https://')
        ? Markup.button.webApp('🛍 Do‘konni ochish (Mini App)', WEB_APP_URL)
        : Markup.button.url('🛍 Do‘konni ochish', WEB_APP_URL),
    ],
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
    `Buyurtma berish uchun Mini App yoki /catalog bo‘limini tanlang:`,
  ].join('\n');

  await ctx.replyWithMarkdown(welcome, mainKeyboard(ctx));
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

    if (WEB_APP_URL.startsWith('https://')) {
      buttons.unshift([Markup.button.webApp('🛍 3D Vitrina (Mini App)', WEB_APP_URL)]);
    }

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
          `🆔 \`${o.id}\` • *${o.status.toUpperCase()}* (${o.source})`,
          `👤 ${o.customer_name} | ${o.phone}`,
          `🧥 ${items}`,
          `💰 *${formatUZS(o.total_uzs)}*`,
          `────────────`,
        ].join('\n');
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
// ADMIN COMMANDS (Role-protected via ADMIN_TG_IDS)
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

  // Quick 1-line format: /add_product Title | price | stock | category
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
        images: ['/products/obsidian-classic.jpg'],
        is_featured: true,
      });
      return ctx.replyWithMarkdown(
        `✅ *Mahsulot qo‘shildi va sinxronlandi!*\n\n*${product.title}*\n💰 ${formatUZS(product.price_uzs)} | 📦 ${product.stock} dona\n🆔 \`${product.slug}\``
      );
    } catch (err) {
      return ctx.reply(`❌ Xatolik: ${err.message}`);
    }
  }

  // Interactive wizard
  ctx.session = ctx.session || {};
  ctx.session.addProduct = { step: 'title', data: {} };
  await ctx.reply(
    '➕ Yangi mahsulot nomini yuboring (bekor qilish uchun /cancel):'
  );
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
  if (!requireAdmin(ctx)) return ctx.answerCbQuery('Denied');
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

  // Quick Order flow
  if (sessionData.quickOrder?.step === 'phone') {
    const { productId } = sessionData.quickOrder;
    try {
      const order = await api.createOrder({
        source: 'bot',
        customer_name: [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' ') || 'Telegram User',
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

  // Add Product Wizard (Admin)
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
        images: ['/products/obsidian-classic.jpg'],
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
// Realtime SSE Listener -> Instant Admin Alerts
// (Deduplicates with server push if TELEGRAM_BOT_TOKEN is shared)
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
              const msg = [
                `🔔 *YANGI BUYURTMA (JONLI)*`,
                `🆔 \`${o.id}\` | Manba: *${String(o.source).toUpperCase()}*`,
                `👤 ${o.customer_name} • ${o.phone}`,
                `💰 *${formatUZS(o.total_uzs)}*`,
              ].join('\n');
              for (const adminId of ADMIN_IDS) {
                bot.telegram.sendMessage(adminId, msg, { parse_mode: 'Markdown' }).catch(() => {});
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

bot.launch().then(() => {
  console.log(`[ASL Bot] Running as @${bot.botInfo?.username || 'asl_casual_bot'}`);
  console.log(`[ASL Bot] Connected to shared API: ${api.baseUrl}`);
  startEventListener();
});

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));

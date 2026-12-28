import {
  listProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  listOrders,
  updateOrderStatus,
  updateOrderPayment,
  listUsers,
  listCategories,
} from './db.js';
import { formatUZS, BRAND, ORDER_STATUSES } from '@asl/shared';
import { signAdminMagicToken } from './auth.js';

const PROCESSED_UPDATES_KEY = '__asl_tg_processed_updates__';

function getProcessedUpdates() {
  if (!globalThis[PROCESSED_UPDATES_KEY]) {
    globalThis[PROCESSED_UPDATES_KEY] = new Set();
  }
  return globalThis[PROCESSED_UPDATES_KEY];
}

function markUpdateProcessed(updateId) {
  if (updateId === undefined || updateId === null) return true;
  const set = getProcessedUpdates();
  if (set.has(updateId)) return false; // Duplicate retry
  set.add(updateId);
  if (set.size > 500) {
    const oldest = set.values().next().value;
    set.delete(oldest);
  }
  return true;
}

/**
 * Safely parse a Telegram numeric user/chat ID using BigInt validation.
 */
export function normalizeTgId(raw) {
  const s = String(raw || '').trim();
  if (!/^-?\d+$/.test(s)) return null;
  try {
    return BigInt(s).toString();
  } catch {
    return null;
  }
}

/**
 * Unified Telegram configuration & diagnostics.
 * Never returns raw secret values in diagnostic responses.
 */
export function getTelegramConfig() {
  const token = String(
    process.env.TELEGRAM_BOT_TOKEN || process.env.BOT_TOKEN || ''
  ).trim();

  const rawAdmins = [
    process.env.ADMIN_TG_IDS,
    process.env.ADMIN_USER_ID,
    process.env.ADMIN_CHAT_IDS,
    process.env.ADMIN_CHAT_ID,
  ]
    .filter(Boolean)
    .flatMap((v) => String(v).split(','));

  const adminIds = [...new Set(rawAdmins.map(normalizeTgId).filter(Boolean))];
  const webhookSecret = String(process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  const webAppUrl = String(
    process.env.WEB_APP_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : 'https://aslcasualuz.vercel.app')
  )
    .trim()
    .replace(/\/$/, '');

  const missing = [];
  if (!token) missing.push('TELEGRAM_BOT_TOKEN');
  if (adminIds.length === 0) missing.push('ADMIN_TG_IDS');
  if (!String(process.env.ADMIN_API_KEY || '').trim()) missing.push('ADMIN_API_KEY');

  return {
    token,
    adminIds,
    webhookSecret,
    webAppUrl,
    missing,
    isConfigured: Boolean(token && adminIds.length > 0),
  };
}

export function isAdminTgId(tgUserId) {
  const normalized = normalizeTgId(tgUserId);
  if (!normalized) return false;
  const { adminIds } = getTelegramConfig();
  return adminIds.includes(normalized);
}

// =============================================================================
// Low-level Telegram Bot API helpers (8s timeout + structured error logging)
// =============================================================================

async function callTelegram(method, payload) {
  const { token } = getTelegramConfig();
  if (!token) {
    console.error(`[TG:${method}] Missing TELEGRAM_BOT_TOKEN`);
    return { ok: false, description: 'Missing TELEGRAM_BOT_TOKEN' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }));
    if (!res.ok || !data.ok) {
      console.error(`[TG:${method}] API error:`, data.description || res.status);
    }
    return data;
  } catch (err) {
    console.error(`[TG:${method}] Network/timeout error:`, err.message);
    return { ok: false, description: err.message };
  } finally {
    clearTimeout(timer);
  }
}

export const sendMessage = (chatId, text, extra = {}) =>
  callTelegram('sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...extra,
  });

export const editMessageText = (chatId, messageId, text, extra = {}) =>
  callTelegram('editMessageText', {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...extra,
  });

export const editMessageCaption = (chatId, messageId, caption, extra = {}) =>
  callTelegram('editMessageCaption', {
    chat_id: chatId,
    message_id: messageId,
    caption,
    parse_mode: 'HTML',
    ...extra,
  });

export const answerCallbackQuery = (callbackQueryId, text = '', showAlert = false) =>
  callTelegram('answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    text,
    show_alert: showAlert,
  });

// =============================================================================
// Role-based keyboards (Admin Panel strictly hidden from non-admins)
// =============================================================================

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function storeInlineButton(label = '🛍 Do‘konni ochish') {
  const { webAppUrl } = getTelegramConfig();
  return webAppUrl.startsWith('https://')
    ? { text: label, web_app: { url: webAppUrl } }
    : { text: label, url: webAppUrl };
}

function adminPanelButton(tgUserId, label = '🔐 Admin Panel') {
  const { webAppUrl } = getTelegramConfig();
  const magic = signAdminMagicToken(tgUserId);
  const url = `${webAppUrl}/console-ac9?tg_auth=${encodeURIComponent(magic)}`;
  return webAppUrl.startsWith('https://')
    ? { text: label, web_app: { url } }
    : { text: label, url };
}

function adminReplyKeyboard(tgUserId) {
  const { webAppUrl } = getTelegramConfig();
  const magic = signAdminMagicToken(tgUserId);
  const adminUrl = `${webAppUrl}/console-ac9?tg_auth=${encodeURIComponent(magic)}`;
  const adminBtn = webAppUrl.startsWith('https://')
    ? { text: '🔐 Admin Panel', web_app: { url: adminUrl } }
    : '🔐 Admin Panel';
  const storeBtn = webAppUrl.startsWith('https://')
    ? { text: '🛍 Do‘konni ko‘rish', web_app: { url: webAppUrl } }
    : '🛍 Do‘konni ko‘rish';

  return {
    keyboard: [[adminBtn], [storeBtn, '📦 Buyurtmalar']],
    resize_keyboard: true,
  };
}

function userReplyKeyboard() {
  const { webAppUrl } = getTelegramConfig();
  const storeBtn = webAppUrl.startsWith('https://')
    ? { text: '🛍 Do‘konni ochish', web_app: { url: webAppUrl } }
    : '🛍 Do‘konni ochish';

  return {
    keyboard: [[storeBtn], ['🧥 Kolleksiya', '📦 Buyurtmalarim']],
    resize_keyboard: true,
  };
}

function adminCrudGuide() {
  return [
    `📖 <b>CRUD BUYRUQLAR INSTRUKTSIYASI:</b>`,
    `• <b>Qo‘shish (Create):</b>`,
    `  <code>/add_product Qora Palto | 1250000 | 10 | coat</code>`,
    `• <b>Narxni o‘zgartirish (Edit Price):</b>`,
    `  <code>/price stone-wool-field-jacket 990000 1800000</code>`,
    `• <b>Qoldiqni o‘zgartirish (Edit Stock):</b>`,
    `  <code>/stock stone-wool-field-jacket 15</code>`,
    `• <b>O‘chirish (Delete):</b>`,
    `  <code>/delete stone-wool-field-jacket</code>`,
    `• <b>Buyurtmalar (Read & Status):</b>`,
    `  <code>/orders</code> — tugmalar bilan statusni o‘zgartiring`,
  ].join('\n');
}

function mainInlineKeyboard(isAdmin, tgUserId = null) {
  const rows = [
    [storeInlineButton('🛍 Do‘konni ochish')],
    [
      { text: '🧥 Kolleksiya', callback_data: 'cmd_catalog' },
      { text: '📦 Buyurtmalarim', callback_data: 'cmd_orders' },
    ],
    [
      { text: 'ℹ️ Yordam', callback_data: 'cmd_help' },
      { text: '📸 Instagram', url: BRAND.instagramUrl },
    ],
  ];
  if (isAdmin && tgUserId) {
    rows.push([adminPanelButton(tgUserId, '🔐 Admin Panelga kirish')]);
  }
  return { inline_keyboard: rows };
}

function orderStatusKeyboard(orderId, currentStatus) {
  const map = [
    { status: 'confirmed', label: '✅ Tasdiqlash' },
    { status: 'shipped', label: '🚚 Kuryerda' },
    { status: 'delivered', label: '📦 Yetkazildi' },
    { status: 'cancelled', label: '❌ Bekor qilish' },
  ];
  const buttons = map
    .filter((b) => b.status !== currentStatus)
    .map((b) => ({
      text: b.label,
      callback_data: `ord_status:${orderId}:${b.status}`,
    }));
  return {
    inline_keyboard: [buttons.slice(0, 2), buttons.slice(2, 4)].filter((r) => r.length > 0),
  };
}

// =============================================================================
// Command & Action Handlers (direct MongoDB/DB layer — no HTTP self-call)
// =============================================================================

async function handleStart(chatId, isAdmin, fromId) {
  if (isAdmin) {
    const text = [
      `👋 <b>Salom admin!</b>`,
      `<b>${esc(BRAND.name)}</b> boshqaruv tizimi faol.`,
      `━━━━━━━━━━━━━━━━━━`,
      `Pastdagi <b>«Admin Panel»</b> tugmasi orqali sayt admin paneliga parolsiz avtomatik kirasiz (ichidan do‘konga ham o‘tish mumkin).`,
      ``,
      adminCrudGuide(),
    ].join('\n');

    await sendMessage(chatId, text, {
      reply_markup: adminReplyKeyboard(fromId),
    });
    await sendMessage(chatId, 'Tezkor boshqaruv:', {
      reply_markup: mainInlineKeyboard(true, fromId),
    });
    return;
  }

  const text = [
    `<b>${esc(BRAND.name)}</b> — Premium Menswear`,
    `━━━━━━━━━━━━━━━━━━`,
    `Erkaklar uchun premium kurtkalar va klassik kundalik ustki kiyimlar.`,
    `Xitoydan import • Klassik bichim • Kundalik qulaylik`,
    ``,
    `📞 Admin: ${esc(BRAND.phone)}`,
    ``,
    `Buyurtma berish uchun «Do‘konni ochish» tugmasini bosing:`,
  ].join('\n');

  await sendMessage(chatId, text, {
    reply_markup: userReplyKeyboard(),
  });
  await sendMessage(chatId, 'Tezkor menyu:', {
    reply_markup: mainInlineKeyboard(false, null),
  });
}

async function handleHelp(chatId, isAdmin) {
  const lines = [
    `ℹ️ <b>${esc(BRAND.name)} — Yordam</b>`,
    `━━━━━━━━━━━━━━━━━━`,
    `• /start — Botni boshlash va do‘konni ochish`,
    `• /catalog — Jonli kurtkalar katalogi`,
    `• /orders — Buyurtmalaringiz ro‘yxati`,
    `• /help — Yordam oynasi`,
    ``,
    `📞 Aloqa: ${esc(BRAND.phone)}`,
  ];

  if (isAdmin) {
    lines.push(
      ``,
      `🔐 <b>ADMIN BUYRUQLARI:</b>`,
      `• /admin — Statistika va boshqaruv`,
      `• <code>/add_product Nomi | 1050000 | 10 | kurtka</code>`,
      `• <code>/price &lt;id_or_slug&gt; &lt;yangi_narx&gt; [eski_narx]</code>`,
      `• <code>/stock &lt;id_or_slug&gt; &lt;qoldiq&gt;</code>`,
      `• <code>/delete &lt;id_or_slug&gt;</code>`
    );
  }

  await sendMessage(chatId, lines.join('\n'), {
    reply_markup: mainInlineKeyboard(isAdmin),
  });
}

async function handleCatalog(chatId) {
  const products = await listProducts();
  if (products.length === 0) {
    return sendMessage(chatId, 'Hozircha kolleksiya bo‘sh.');
  }

  const lines = [
    `🧥 <b>ASL CASUAL — JONLI KATALOG</b>`,
    `━━━━━━━━━━━━━━━━━━`,
    ...products.slice(0, 12).map((p, idx) => {
      const old =
        p.compare_price_uzs && p.compare_price_uzs > p.price_uzs
          ? ` <s>${esc(formatUZS(p.compare_price_uzs))}</s>`
          : '';
      return [
        `<b>${idx + 1}. ${esc(p.title)}</b>`,
        `   💰 <b>${esc(formatUZS(p.price_uzs))}</b>${old}`,
        `   📐 O‘lchamlar: ${esc((p.sizes || []).join(', '))}`,
        `   🆔 <code>${esc(p.slug)}</code>`,
      ].join('\n');
    }),
    ``,
    `Buyurtma berish uchun «Do‘konni ochish» tugmasini bosing:`,
  ];

  await sendMessage(chatId, lines.join('\n'), {
    reply_markup: { inline_keyboard: [[storeInlineButton('🛍 Do‘konni ochish')]] },
  });
}

async function handleOrders(chatId, userId, isAdmin) {
  const orders = await listOrders(isAdmin ? {} : { tgUserId: userId });
  if (orders.length === 0) {
    return sendMessage(chatId, '📦 Buyurtmalar topilmadi.');
  }

  if (!isAdmin) {
    const lines = [
      `📦 <b>MENING BUYURTMALARIM</b>`,
      `━━━━━━━━━━━━━━━━━━`,
      ...orders.slice(0, 10).map((o) => {
        const items = (o.items_json || [])
          .map((i) => `${esc(i.title)} (${esc(i.size)}) ×${i.qty}`)
          .join(', ');
        return [
          `🆔 <code>${esc(o.id)}</code> • <b>${esc(String(o.status || 'new').toUpperCase())}</b>`,
          `🧥 ${items}`,
          `💰 <b>${esc(formatUZS(o.total_uzs))}</b>`,
          `────────────`,
        ].join('\n');
      }),
    ];
    return sendMessage(chatId, lines.join('\n'));
  }

  // Admin: show latest 5 orders with inline status update buttons
  for (const o of orders.slice(0, 5)) {
    const items = (o.items_json || [])
      .map((i) => `• ${esc(i.title)} (${esc(i.size)} / ${esc(i.color)}) ×${i.qty}`)
      .join('\n');
    const coords = o.coordinates?.lat && o.coordinates?.lng ? o.coordinates : null;
    const text = [
      `🆔 <code>${esc(o.id)}</code> • <b>${esc(String(o.status || 'new').toUpperCase())}</b> (${esc(o.source)})`,
      `👤 ${esc(o.customer_name)} | ${esc(o.phone)}`,
      o.address ? `🏠 ${esc(o.address)}` : null,
      coords
        ? `🗺 <a href="https://maps.google.com/?q=${coords.lat},${coords.lng}">Google Maps</a> · <a href="https://yandex.uz/maps/?pt=${coords.lng},${coords.lat}&z=16&l=map">Yandex Maps</a>`
        : null,
      o.notes ? `📝 ${esc(o.notes)}` : null,
      items,
      `💰 <b>${esc(formatUZS(o.total_uzs))}</b>`,
    ]
      .filter(Boolean)
      .join('\n');

    await sendMessage(chatId, text, {
      reply_markup: orderStatusKeyboard(o.id, o.status),
    });
  }
}

async function handleAdminPanel(chatId, isAdmin, fromId) {
  if (!isAdmin) {
    console.warn(`[TG:admin] Unauthorized admin attempt from user_id=${fromId} chat_id=${chatId}`);
    return sendMessage(chatId, '⛔ Ruxsat yo‘q. Bu bo‘lim faqat admin uchun.', {
      reply_markup: userReplyKeyboard(),
    });
  }

  const [products, orders, users, categories] = await Promise.all([
    listProducts(),
    listOrders(),
    listUsers(),
    listCategories(),
  ]);
  const activeOrders = orders.filter((o) => ['new', 'confirmed', 'shipped'].includes(o.status)).length;

  const text = [
    `🔐 <b>Salom admin — ${esc(BRAND.name)}</b>`,
    `━━━━━━━━━━━━━━━━━━`,
    `👥 Foydalanuvchilar: <b>${users.length}</b>`,
    `📦 Jami buyurtmalar: <b>${orders.length}</b> (faol: <b>${activeOrders}</b>)`,
    `🧥 Mahsulotlar: <b>${products.length}</b> (${categories.length} kategoriya)`,
    ``,
    adminCrudGuide(),
  ].join('\n');

  await sendMessage(chatId, text, {
    reply_markup: {
      inline_keyboard: [
        [adminPanelButton(fromId, '🔐 Saytdagi Admin Panelni ochish')],
        [
          { text: '📦 Buyurtmalar', callback_data: 'cmd_orders' },
          { text: '🧥 Katalog', callback_data: 'cmd_catalog' },
        ],
      ],
    },
  });
}

// =============================================================================
// Main Idempotent Update Dispatcher (called by Vercel Webhook route)
// =============================================================================

export async function handleTelegramUpdate(update) {
  if (!update || typeof update !== 'object') {
    return { handled: false, reason: 'invalid_update' };
  }

  if (!markUpdateProcessed(update.update_id)) {
    return { handled: true, duplicate: true };
  }

  // 1. Handle inline callback_query buttons
  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = cq.message?.chat?.id ?? cq.from?.id;
    const messageId = cq.message?.message_id;
    const fromId = normalizeTgId(cq.from?.id);
    const admin = isAdminTgId(fromId);
    const data = String(cq.data || '');

    if (data === 'cmd_catalog') {
      await answerCallbackQuery(cq.id);
      await handleCatalog(chatId);
      return { handled: true, type: 'callback:catalog' };
    }
    if (data === 'cmd_orders') {
      await answerCallbackQuery(cq.id);
      await handleOrders(chatId, fromId, admin);
      return { handled: true, type: 'callback:orders' };
    }
    if (data === 'cmd_help') {
      await answerCallbackQuery(cq.id);
      await handleHelp(chatId, admin);
      return { handled: true, type: 'callback:help' };
    }
    if (data === 'cmd_admin') {
      if (!admin) {
        console.warn(`[TG:callback] Unauthorized cmd_admin from user_id=${fromId}`);
        await answerCallbackQuery(cq.id, '⛔ Ruxsat yo‘q', true);
        return { handled: true, denied: true };
      }
      await answerCallbackQuery(cq.id);
      await handleAdminPanel(chatId, true, fromId);
      return { handled: true, type: 'callback:admin' };
    }

    if (data.startsWith('pay_approve:') || data.startsWith('pay_reject:')) {
      if (!admin) {
        console.warn(`[TG:payment] Unauthorized payment review from user_id=${fromId}`);
        await answerCallbackQuery(cq.id, '⛔ Ruxsat yo‘q', true);
        return { handled: true, denied: true };
      }

      const isApprove = data.startsWith('pay_approve:');
      const orderId = data.slice(isApprove ? 'pay_approve:'.length : 'pay_reject:'.length);
      const updated = await updateOrderPayment(orderId, {
        paymentStatus: isApprove ? 'paid' : 'rejected',
        status: isApprove ? 'confirmed' : 'cancelled',
      });

      if (!updated) {
        await answerCallbackQuery(cq.id, 'Buyurtma topilmadi', true);
        return { handled: true, error: 'not_found' };
      }

      await answerCallbackQuery(
        cq.id,
        isApprove ? '✅ To‘lov tasdiqlandi!' : '❌ Chek rad etildi',
        true
      );

      const statusBanner = isApprove
        ? `\n\n✅ <b>TO‘LOV TASDIQLANDI (PAID)</b> — Admin tomonidan`
        : `\n\n❌ <b>CHEK RAD ETILDI (REJECTED)</b> — Admin tomonidan`;

      const originalText = cq.message?.caption || cq.message?.text || `Buyurtma: ${orderId}`;
      const newContent = `${originalText}${statusBanner}`.slice(0, cq.message?.caption ? 1020 : 4000);

      if (messageId) {
        // Remove inline buttons so admin cannot click twice
        if (cq.message?.caption !== undefined || cq.message?.photo) {
          await editMessageCaption(chatId, messageId, newContent, {
            reply_markup: { inline_keyboard: [] },
          });
        } else {
          await editMessageText(chatId, messageId, newContent, {
            reply_markup: { inline_keyboard: [] },
          });
        }
      }

      // Notify customer via Telegram if tg_user_id is attached
      if (updated.tg_user_id) {
        const customerMsg = isApprove
          ? `✅ <b>To‘lovingiz tasdiqlandi!</b>\nBuyurtma <code>${esc(updated.id)}</code> tayyorlanmoqda.\n💰 Summa: <b>${esc(formatUZS(updated.total_uzs))}</b>\nXaridingiz uchun rahmat — <b>${esc(BRAND.name)}</b>!`
          : `❌ <b>Chekingiz tasdiqlanmadi.</b>\nBuyurtma <code>${esc(updated.id)}</code> bo‘yicha to‘lov chekini tekshira olmadik.\nIltimos, to‘g‘ri chek yuboring yoki admin bilan bog‘laning: <b>${esc(BRAND.phone)}</b>.`;
        await sendMessage(updated.tg_user_id, customerMsg);
      }

      return {
        handled: true,
        type: isApprove ? 'callback:pay_approve' : 'callback:pay_reject',
        orderId,
      };
    }

    if (data.startsWith('ord_status:')) {
      if (!admin) {
        await answerCallbackQuery(cq.id, '⛔ Ruxsat yo‘q', true);
        return { handled: true, denied: true };
      }
      const [, orderId, nextStatus] = data.split(':');
      if (!ORDER_STATUSES.includes(nextStatus)) {
        await answerCallbackQuery(cq.id, 'Noto‘g‘ri status', true);
        return { handled: true, error: 'invalid_status' };
      }
      const updated = await updateOrderStatus(orderId, nextStatus);
      if (!updated) {
        await answerCallbackQuery(cq.id, 'Buyurtma topilmadi', true);
        return { handled: true, error: 'not_found' };
      }
      await answerCallbackQuery(cq.id, `Status: ${nextStatus.toUpperCase()}`);
      if (messageId) {
        const items = (updated.items_json || [])
          .map((i) => `• ${esc(i.title)} (${esc(i.size)} / ${esc(i.color)}) ×${i.qty}`)
          .join('\n');
        const text = [
          `🆔 <code>${esc(updated.id)}</code> • <b>${esc(nextStatus.toUpperCase())}</b>`,
          `👤 ${esc(updated.customer_name)} | ${esc(updated.phone)}`,
          updated.address ? `🏠 ${esc(updated.address)}` : null,
          items,
          `💰 <b>${esc(formatUZS(updated.total_uzs))}</b>`,
        ]
          .filter(Boolean)
          .join('\n');
        await editMessageText(chatId, messageId, text, {
          reply_markup: orderStatusKeyboard(updated.id, nextStatus),
        });
      }
      return { handled: true, type: 'callback:ord_status', orderId, nextStatus };
    }

    if (data.startsWith('confirm_del:')) {
      if (!admin) {
        await answerCallbackQuery(cq.id, '⛔ Ruxsat yo‘q', true);
        return { handled: true, denied: true };
      }
      const idOrSlug = data.slice('confirm_del:'.length);
      const removed = await deleteProduct(idOrSlug);
      await answerCallbackQuery(cq.id, removed ? 'O‘chirildi' : 'Topilmadi');
      if (messageId) {
        await editMessageText(
          chatId,
          messageId,
          removed
            ? `🗑 O‘chirildi: <b>${esc(removed.title)}</b> (<code>${esc(removed.slug)}</code>)`
            : `❌ Mahsulot topilmadi: <code>${esc(idOrSlug)}</code>`
        );
      }
      return { handled: true, type: 'callback:confirm_del' };
    }

    if (data === 'cancel_del') {
      await answerCallbackQuery(cq.id, 'Bekor qilindi');
      if (messageId) await editMessageText(chatId, messageId, 'O‘chirish bekor qilindi.');
      return { handled: true, type: 'callback:cancel_del' };
    }

    await answerCallbackQuery(cq.id);
    return { handled: true, type: 'callback:unknown' };
  }

  // 2. Handle text messages / commands
  const msg = update.message;
  if (!msg?.text) return { handled: false, reason: 'no_text_message' };

  const chatId = msg.chat.id;
  const fromId = normalizeTgId(msg.from?.id);
  const admin = isAdminTgId(fromId);
  const text = String(msg.text).trim();
  const cmd = text.split(/\s+/)[0].split('@')[0].toLowerCase();

  if (cmd === '/start') {
    await handleStart(chatId, admin, fromId);
    return { handled: true, cmd: '/start' };
  }
  if (text === '🧥 Kolleksiya') {
    await handleCatalog(chatId);
    return { handled: true, cmd: 'menu:catalog' };
  }
  if (text === '📦 Buyurtmalarim' || text === '📦 Buyurtmalar') {
    await handleOrders(chatId, fromId, admin);
    return { handled: true, cmd: 'menu:orders' };
  }
  if (text === '🔐 Admin Panel') {
    await handleAdminPanel(chatId, admin, fromId);
    return { handled: true, cmd: 'menu:admin', denied: !admin };
  }
  if (cmd === '/help') {
    await handleHelp(chatId, admin);
    return { handled: true, cmd: '/help' };
  }
  if (cmd === '/catalog') {
    await handleCatalog(chatId);
    return { handled: true, cmd: '/catalog' };
  }
  if (cmd === '/orders') {
    await handleOrders(chatId, fromId, admin);
    return { handled: true, cmd: '/orders' };
  }
  if (cmd === '/admin') {
    await handleAdminPanel(chatId, admin, fromId);
    return { handled: true, cmd: '/admin' };
  }

  // Admin CRUD commands
  if (cmd === '/add_product') {
    if (!admin) return sendMessage(chatId, '⛔ Bu buyruq faqat adminlar uchun.');
    const rawArgs = text.replace(/^\/add_product(@\S+)?\s*/i, '').trim();
    if (!rawArgs.includes('|')) {
      return sendMessage(
        chatId,
        'Foydalanish:\n<code>/add_product Nomi | 1050000 | 10 | kurtka</code>'
      );
    }
    const [title, price, stock = '10', category = 'kurtka'] = rawArgs
      .split('|')
      .map((s) => s.trim());
    const created = await createProduct({
      title,
      price_uzs: Number(price),
      stock: Number(stock),
      category,
      sizes: ['S', 'M', 'L', 'XL', 'XXL'],
      colors: [{ name: 'Obsidian Black', hex: '#111317' }],
      images: ['/products/asl-wool-stone.jpg'],
      is_featured: true,
    });
    await sendMessage(
      chatId,
      `✅ <b>Mahsulot qo‘shildi!</b>\n<b>${esc(created.title)}</b>\n💰 ${esc(formatUZS(created.price_uzs))} | 📦 ${created.stock} dona\n🆔 <code>${esc(created.slug)}</code>`
    );
    return { handled: true, cmd: '/add_product' };
  }

  if (cmd === '/price') {
    if (!admin) return sendMessage(chatId, '⛔ Bu buyruq faqat adminlar uchun.');
    const [, idOrSlug, newPrice, oldPrice] = text.split(/\s+/);
    if (!idOrSlug || !newPrice) {
      return sendMessage(chatId, 'Foydalanish: <code>/price &lt;slug&gt; &lt;yangi_narx&gt; [eski_narx]</code>');
    }
    const updates = { price_uzs: Number(newPrice) };
    if (oldPrice) updates.compare_price_uzs = Number(oldPrice);
    const updated = await updateProduct(idOrSlug, updates);
    await sendMessage(
      chatId,
      updated
        ? `✅ Narx yangilandi: <b>${esc(updated.title)}</b> → <b>${esc(formatUZS(updated.price_uzs))}</b>`
        : `❌ Mahsulot topilmadi: <code>${esc(idOrSlug)}</code>`
    );
    return { handled: true, cmd: '/price' };
  }

  if (cmd === '/stock') {
    if (!admin) return sendMessage(chatId, '⛔ Bu buyruq faqat adminlar uchun.');
    const [, idOrSlug, stock] = text.split(/\s+/);
    if (!idOrSlug || stock === undefined) {
      return sendMessage(chatId, 'Foydalanish: <code>/stock &lt;slug&gt; &lt;qoldiq&gt;</code>');
    }
    const updated = await updateProduct(idOrSlug, { stock: Number(stock) });
    await sendMessage(
      chatId,
      updated
        ? `✅ Qoldiq yangilandi: <b>${esc(updated.title)}</b> → <b>${updated.stock} dona</b>`
        : `❌ Mahsulot topilmadi: <code>${esc(idOrSlug)}</code>`
    );
    return { handled: true, cmd: '/stock' };
  }

  if (cmd === '/delete') {
    if (!admin) return sendMessage(chatId, '⛔ Bu buyruq faqat adminlar uchun.');
    const [, idOrSlug] = text.split(/\s+/);
    if (!idOrSlug) {
      return sendMessage(chatId, 'Foydalanish: <code>/delete &lt;slug&gt;</code>');
    }
    await sendMessage(chatId, `Rostdan ham <code>${esc(idOrSlug)}</code> mahsulotini o‘chirmoqchimisiz?`, {
      reply_markup: {
        inline_keyboard: [
          [
            { text: '✅ Ha, o‘chirish', callback_data: `confirm_del:${idOrSlug}` },
            { text: '❌ Bekor qilish', callback_data: 'cancel_del' },
          ],
        ],
      },
    });
    return { handled: true, cmd: '/delete' };
  }

  return { handled: false, reason: 'unmatched_text' };
}

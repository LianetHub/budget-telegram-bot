import type { Context, Telegraf } from "telegraf";
import { config } from "../../config.js";
import {
  getCategoryByName,
  getCategoryBySlug,
} from "../../services/categories.js";
import { hasAnyExpenses } from "../../services/expenseService.js";
import { formatAmount } from "../../services/expenseParser.js";
import {
  formatClock,
  formatDayWithWeekday,
  formatMonthTitle,
  parseDayKey,
  parseMonthKey,
  zonedDayKey,
} from "../../services/dates.js";
import {
  getAllTimeTotals,
  getCategoryBreakdown,
  getCurrentMonthParts,
  getNamedDayRange,
  getNamedMonthRange,
  getRangeTotals,
  getSpenders,
  listDaySummaries,
  listExpensesByCategory,
  listMonthSummaries,
} from "../../services/statsService.js";
import { showNamedDayScreen, showTodayScreen } from "../dayScreen.js";
import { clip, fitLines, monthsCount, recordsCount, share } from "../format.js";
import { log } from "../logger.js";
import { rememberMonthEntry } from "../monthNav.js";
import { presentMain } from "../presentMain.js";
import {
  CALLBACK,
  MONTH_BUTTON_LIMIT,
  backKeyboard,
  categoryStatsKeyboard,
  dayExpensesKeyboard,
  monthCategoriesCallback,
  monthCategoryCallback,
  monthDaysCallback,
  monthDaysKeyboard,
  monthHubBackCallback,
  monthHubCallback,
  monthHubKeyboard,
  monthListKeyboard,
  parseMonthEntry,
  statsMenuKeyboard,
  type MonthEntry,
} from "../keyboards.js";
import { safeAnswerCbQuery } from "../safeAnswerCbQuery.js";
import { dismissPending, showScreen } from "../screen.js";

const EMPTY = "Записей нет.";

function totalsBlock(total: number, count: number): string {
  return `Сумма: ${formatAmount(total)} — ${recordsCount(count)}`;
}

function shareLine(
  label: string,
  part: { total: number; count: number },
  total: number,
): string {
  return `• ${label}: ${formatAmount(part.total)} · ${share(part.total, total)} · ${recordsCount(part.count)}`;
}

function categoryLines(
  categories: { category: string; total: number; count: number }[],
  total: number,
): string[] {
  return categories.map((category) =>
    shareLine(category.category, category, total),
  );
}

async function renderMonth(year: number, month: number): Promise<string> {
  const range = getNamedMonthRange(year, month);
  const title = formatMonthTitle(year, month, config.timezone);
  const totals = await getRangeTotals(range);
  if (totals.count === 0) {
    return `${title}\n\n${EMPTY}`;
  }

  const categories = await getCategoryBreakdown(range);
  return fitLines(
    [title, "", totalsBlock(totals.total, totals.count)].join("\n"),
    ["По категориям:", ...categoryLines(categories, totals.total)],
  );
}

async function showMonthScreen(
  ctx: Context,
  year: number,
  month: number,
  entry: MonthEntry,
): Promise<void> {
  rememberMonthEntry(ctx.from?.id, entry);
  const range = getNamedMonthRange(year, month);
  const totals = await getRangeTotals(range);
  const text = await renderMonth(year, month);

  await showScreen(
    ctx,
    text,
    totals.count > 0
      ? monthHubKeyboard(year, month, entry, monthHubBackCallback(entry))
      : backKeyboard(monthHubBackCallback(entry)),
  );
}

async function showMonthDaysScreen(
  ctx: Context,
  year: number,
  month: number,
  entry: MonthEntry,
): Promise<void> {
  rememberMonthEntry(ctx.from?.id, entry);
  const range = getNamedMonthRange(year, month);
  const days = await listDaySummaries(range);
  const hub = monthHubCallback(year, month, entry);
  if (days.length === 0) {
    await showScreen(ctx, await renderMonth(year, month), backKeyboard(hub));
    return;
  }

  await showScreen(
    ctx,
    `${await renderMonth(year, month)}\n\nНажми дату — траты за день.`,
    monthDaysKeyboard(
      days.map((day) => {
        const anchor = getNamedDayRange(day.year, day.month, day.day).from;
        return {
          key: day.key,
          label: `${formatDayWithWeekday(anchor, config.timezone)} · ${formatAmount(day.total)}`,
        };
      }),
      hub,
      entry,
    ),
  );
}

async function renderAllTime(): Promise<string> {
  const totals = await getAllTimeTotals();
  if (totals.count === 0) {
    return `За всё время\n\n${EMPTY}`;
  }
  return ["За всё время", "", totalsBlock(totals.total, totals.count)].join(
    "\n",
  );
}

async function renderCategories(
  year: number,
  month: number,
): Promise<{
  text: string;
  buttons: { slug: string; label: string }[];
}> {
  const title = `По категориям — ${formatMonthTitle(year, month, config.timezone)}`;
  const categories = await getCategoryBreakdown(
    getNamedMonthRange(year, month),
  );
  if (categories.length === 0) {
    return { text: `${title}\n\n${EMPTY}`, buttons: [] };
  }
  const totals = categories.reduce(
    (sum, category) => ({
      total: sum.total + category.total,
      count: sum.count + category.count,
    }),
    { total: 0, count: 0 },
  );
  const text = fitLines(
    [title, "", totalsBlock(totals.total, totals.count)].join("\n"),
    [
      ...categoryLines(categories, totals.total),
      "",
      "Нажми категорию — кто и когда.",
    ],
  );
  const buttons = categories.flatMap((item) => {
    const known = getCategoryByName(item.category);
    if (!known) return [];
    return [
      {
        slug: known.slug,
        label: `${known.emoji} ${known.name} · ${formatAmount(item.total)}`,
      },
    ];
  });
  return { text, buttons };
}

async function showCategoryDetail(
  ctx: Context,
  slug: string,
  year: number,
  month: number,
  backCallback: string,
): Promise<boolean> {
  const category = getCategoryBySlug(slug);
  if (!category) return false;

  const title = `${category.emoji} ${category.name} — ${formatMonthTitle(year, month, config.timezone)}`;
  const expenses = await listExpensesByCategory(
    getNamedMonthRange(year, month),
    category.name,
  );
  if (expenses.length === 0) {
    await showScreen(ctx, `${title}\n\n${EMPTY}`, backKeyboard(backCallback));
    return true;
  }

  const total = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const text = [
    title,
    "",
    totalsBlock(total, expenses.length),
    "",
    "Нажми трату — изменить или удалить.",
  ].join("\n");

  await showScreen(
    ctx,
    text,
    dayExpensesKeyboard(
      expenses.map((expense) => {
        const day = zonedDayKey(expense.spentAt, config.timezone);
        const note = expense.note ? ` — ${clip(expense.note, 40)}` : "";
        return {
          id: expense.id,
          label: `${formatClock(expense.spentAt, config.timezone)} · ${formatAmount(expense.amount)}${note} · ${day.slice(8)}`,
        };
      }),
      backCallback,
    ),
  );
  return true;
}

async function renderPeople(year: number, month: number): Promise<string> {
  const title = `Кто потратил — ${formatMonthTitle(year, month, config.timezone)}`;
  const spenders = await getSpenders(getNamedMonthRange(year, month));
  if (spenders.length === 0) {
    return `${title}\n\n${EMPTY}`;
  }
  const total = spenders.reduce((sum, spender) => sum + spender.total, 0);
  const count = spenders.reduce((sum, spender) => sum + spender.count, 0);
  const lines = spenders.map((spender) =>
    shareLine(spender.name, spender, total),
  );
  return [title, "", totalsBlock(total, count), "", ...lines].join("\n");
}

async function showCategoriesScreen(
  ctx: Context,
  year: number,
  month: number,
  backCallback: string,
  categoryCallback?: (slug: string) => string,
): Promise<void> {
  const { text, buttons } = await renderCategories(year, month);
  await showScreen(
    ctx,
    text,
    buttons.length > 0
      ? categoryStatsKeyboard(buttons, backCallback, categoryCallback)
      : backKeyboard(backCallback),
  );
}

function parseMonthAction(
  monthValue: string | undefined,
  entryValue: string | undefined,
): { year: number; month: number; entry: MonthEntry } | null {
  const parts = monthValue ? parseMonthKey(monthValue) : null;
  const entry = parseMonthEntry(entryValue);
  if (!parts || !entry) return null;
  return { ...parts, entry };
}

export function registerStatsHandlers(bot: Telegraf<Context>) {
  bot.action(CALLBACK.STATS, async (ctx) => {
    await safeAnswerCbQuery(ctx);
    await dismissPending(ctx, ctx.from?.id);
    if (!(await hasAnyExpenses())) {
      await presentMain(ctx);
      return;
    }
    log("stats.menu", { telegramId: ctx.from?.id });
    await showScreen(
      ctx,
      "Что посмотреть?\nСегодня, месяц или вся история — и кто сколько потратил.",
      statsMenuKeyboard(),
    );
  });

  bot.action(CALLBACK.TODAY, async (ctx) => {
    await safeAnswerCbQuery(ctx);
    await dismissPending(ctx, ctx.from?.id);
    log("stats.today", { telegramId: ctx.from?.id });
    await showTodayScreen(ctx, CALLBACK.STATS);
  });

  bot.action(CALLBACK.MONTH, async (ctx) => {
    await safeAnswerCbQuery(ctx);
    await dismissPending(ctx, ctx.from?.id);
    const parts = getCurrentMonthParts();
    log("stats.month", { telegramId: ctx.from?.id });
    await showMonthScreen(ctx, parts.year, parts.month, "s");
  });

  bot.action(CALLBACK.ALL, async (ctx) => {
    await safeAnswerCbQuery(ctx);
    await dismissPending(ctx, ctx.from?.id);
    log("stats.all", { telegramId: ctx.from?.id });
    await showScreen(ctx, await renderAllTime(), backKeyboard(CALLBACK.STATS));
  });

  bot.action(CALLBACK.MONTHS, async (ctx) => {
    await safeAnswerCbQuery(ctx);
    await dismissPending(ctx, ctx.from?.id);
    const months = await listMonthSummaries();
    log("stats.months", { telegramId: ctx.from?.id, count: months.length });
    if (months.length === 0) {
      await showScreen(
        ctx,
        `По месяцам\n\n${EMPTY}`,
        backKeyboard(CALLBACK.STATS),
      );
      return;
    }

    const visible = months.slice(0, MONTH_BUTTON_LIMIT);
    const hidden = months.length - visible.length;
    const intro = [
      "По месяцам",
      "",
      hidden > 0
        ? `Показаны последние ${monthsCount(visible.length)}. Выбери месяц.`
        : "Выбери месяц.",
    ].join("\n");
    await showScreen(
      ctx,
      intro,
      monthListKeyboard(
        visible.map((month) => ({
          key: month.key,
          label: `${formatMonthTitle(month.year, month.month, config.timezone)} · ${formatAmount(month.total)}`,
        })),
      ),
    );
  });

  bot.action(CALLBACK.CATEGORIES, async (ctx) => {
    await safeAnswerCbQuery(ctx);
    await dismissPending(ctx, ctx.from?.id);
    log("stats.categories", { telegramId: ctx.from?.id });
    const parts = getCurrentMonthParts();
    await showCategoriesScreen(ctx, parts.year, parts.month, CALLBACK.STATS);
  });

  bot.action(/^st:cat:([a-z]+)$/u, async (ctx) => {
    await safeAnswerCbQuery(ctx);
    await dismissPending(ctx, ctx.from?.id);
    const slug = ctx.match[1];
    if (!slug) return;
    log("stats.category_detail", { telegramId: ctx.from?.id, slug });
    const parts = getCurrentMonthParts();
    const ok = await showCategoryDetail(
      ctx,
      slug,
      parts.year,
      parts.month,
      CALLBACK.CATEGORIES,
    );
    if (!ok) {
      await showCategoriesScreen(ctx, parts.year, parts.month, CALLBACK.STATS);
    }
  });

  bot.action(CALLBACK.PEOPLE, async (ctx) => {
    await safeAnswerCbQuery(ctx);
    await dismissPending(ctx, ctx.from?.id);
    log("stats.people", { telegramId: ctx.from?.id });
    const parts = getCurrentMonthParts();
    await showScreen(
      ctx,
      await renderPeople(parts.year, parts.month),
      backKeyboard(CALLBACK.STATS),
    );
  });

  bot.action(/^mo:(\d{4}-\d{2})$/u, async (ctx) => {
    await safeAnswerCbQuery(ctx);
    await dismissPending(ctx, ctx.from?.id);
    const key = ctx.match[1];
    const parts = key ? parseMonthKey(key) : null;
    if (!parts) return;
    log("stats.named_month", { telegramId: ctx.from?.id, key });
    await showMonthScreen(ctx, parts.year, parts.month, "m");
  });

  bot.action(/^st:mcats:(\d{4}-\d{2}):([sm])$/u, async (ctx) => {
    await safeAnswerCbQuery(ctx);
    await dismissPending(ctx, ctx.from?.id);
    const parsed = parseMonthAction(ctx.match[1], ctx.match[2]);
    if (!parsed) return;
    rememberMonthEntry(ctx.from?.id, parsed.entry);
    log("stats.month_categories", {
      telegramId: ctx.from?.id,
      key: ctx.match[1],
    });
    await showCategoriesScreen(
      ctx,
      parsed.year,
      parsed.month,
      monthHubCallback(parsed.year, parsed.month, parsed.entry),
      (slug) =>
        monthCategoryCallback(parsed.year, parsed.month, slug, parsed.entry),
    );
  });

  bot.action(/^st:mcat:(\d{4}-\d{2}):([a-z]+):([sm])$/u, async (ctx) => {
    await safeAnswerCbQuery(ctx);
    await dismissPending(ctx, ctx.from?.id);
    const parsed = parseMonthAction(ctx.match[1], ctx.match[3]);
    const slug = ctx.match[2];
    if (!parsed || !slug) return;
    rememberMonthEntry(ctx.from?.id, parsed.entry);
    log("stats.month_category_detail", {
      telegramId: ctx.from?.id,
      key: ctx.match[1],
      slug,
    });
    const back = monthCategoriesCallback(
      parsed.year,
      parsed.month,
      parsed.entry,
    );
    const ok = await showCategoryDetail(
      ctx,
      slug,
      parsed.year,
      parsed.month,
      back,
    );
    if (!ok) {
      await showCategoriesScreen(
        ctx,
        parsed.year,
        parsed.month,
        monthHubCallback(parsed.year, parsed.month, parsed.entry),
        (item) =>
          monthCategoryCallback(parsed.year, parsed.month, item, parsed.entry),
      );
    }
  });

  bot.action(/^st:mdays:(\d{4}-\d{2}):([sm])$/u, async (ctx) => {
    await safeAnswerCbQuery(ctx);
    await dismissPending(ctx, ctx.from?.id);
    const parsed = parseMonthAction(ctx.match[1], ctx.match[2]);
    if (!parsed) return;
    log("stats.month_days", { telegramId: ctx.from?.id, key: ctx.match[1] });
    await showMonthDaysScreen(ctx, parsed.year, parsed.month, parsed.entry);
  });

  bot.action(/^st:mpeo:(\d{4}-\d{2}):([sm])$/u, async (ctx) => {
    await safeAnswerCbQuery(ctx);
    await dismissPending(ctx, ctx.from?.id);
    const parsed = parseMonthAction(ctx.match[1], ctx.match[2]);
    if (!parsed) return;
    rememberMonthEntry(ctx.from?.id, parsed.entry);
    log("stats.month_people", { telegramId: ctx.from?.id, key: ctx.match[1] });
    await showScreen(
      ctx,
      await renderPeople(parsed.year, parsed.month),
      backKeyboard(monthHubCallback(parsed.year, parsed.month, parsed.entry)),
    );
  });

  bot.action(/^st:day:(\d{4}-\d{2}-\d{2})(?::([sm]))?$/u, async (ctx) => {
    await safeAnswerCbQuery(ctx);
    await dismissPending(ctx, ctx.from?.id);
    const key = ctx.match[1];
    const parts = key ? parseDayKey(key) : null;
    if (!parts) return;
    const entry = parseMonthEntry(ctx.match[2]) ?? "m";
    rememberMonthEntry(ctx.from?.id, entry);
    log("stats.day_detail", { telegramId: ctx.from?.id, key });
    await showNamedDayScreen(
      ctx,
      parts.year,
      parts.month,
      parts.day,
      monthDaysCallback(parts.year, parts.month, entry),
    );
  });
}

import { Markup } from "telegraf";
import type { InlineKeyboardButton } from "telegraf/types";
import { CATEGORIES } from "../services/categories.js";
import { styledCallback } from "./buttonStyle.js";
import { clip } from "./format.js";

export const CALLBACK = {
  MAIN: "nav:main",
  STATS: "nav:stats",
  ADD: "nav:add",
  TODAY: "st:today",
  MONTH: "st:month",
  ALL: "st:all",
  MONTHS: "st:months",
  CATEGORIES: "st:cats",
  PEOPLE: "st:people",
  WHEN_TODAY: "when:today",
  WHEN_PICK: "when:pick",
  WHEN_BACK: "when:back",
  DUP_YES: "cd:y",
  DUP_NO: "cd:n",
} as const;

export const MONTH_BUTTON_LIMIT = 96;

/** `s` — месяц открыт из «Месяц», `m` — из «По месяцам». */
export type MonthEntry = "s" | "m";

const DAY_BUTTON_LABEL_LIMIT = 32;

export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function parseMonthEntry(value: string | undefined): MonthEntry | null {
  if (value === "s" || value === "m") return value;
  return null;
}

export function monthHubCallback(
  year: number,
  month: number,
  entry: MonthEntry,
): string {
  return entry === "s" ? CALLBACK.MONTH : `mo:${monthKey(year, month)}`;
}

export function monthHubBackCallback(entry: MonthEntry): string {
  return entry === "s" ? CALLBACK.STATS : CALLBACK.MONTHS;
}

export function monthCategoriesCallback(
  year: number,
  month: number,
  entry: MonthEntry,
): string {
  return `st:mcats:${monthKey(year, month)}:${entry}`;
}

export function monthCategoryCallback(
  year: number,
  month: number,
  slug: string,
  entry: MonthEntry,
): string {
  return `st:mcat:${monthKey(year, month)}:${slug}:${entry}`;
}

export function monthDaysCallback(
  year: number,
  month: number,
  entry: MonthEntry,
): string {
  return `st:mdays:${monthKey(year, month)}:${entry}`;
}

export function monthPeopleCallback(
  year: number,
  month: number,
  entry: MonthEntry,
): string {
  return `st:mpeo:${monthKey(year, month)}:${entry}`;
}

export function dayDetailCallback(dayKey: string, entry: MonthEntry): string {
  return `st:day:${dayKey}:${entry}`;
}

export function monthEntryFromCallback(data: string): MonthEntry | null {
  const match = /:([sm])$/u.exec(data);
  if (!match?.[1]) return null;
  if (
    data.startsWith("st:day:") ||
    data.startsWith("st:mdays:") ||
    data.startsWith("st:mcats:") ||
    data.startsWith("st:mcat:") ||
    data.startsWith("st:mpeo:")
  ) {
    return match[1] as MonthEntry;
  }
  return null;
}

function twoColumnRows(
  buttons: InlineKeyboardButton[],
): InlineKeyboardButton[][] {
  const rows: InlineKeyboardButton[][] = [];
  for (let index = 0; index < buttons.length; index += 2) {
    rows.push(buttons.slice(index, index + 2));
  }
  return rows;
}

export function mainMenuKeyboard(hasExpenses: boolean) {
  const add = Markup.button.callback("➕ Добавить трату", CALLBACK.ADD);
  if (!hasExpenses) {
    return Markup.inlineKeyboard([[add]]);
  }

  return Markup.inlineKeyboard([
    [Markup.button.callback("📊 Статистика", CALLBACK.STATS)],
    [add],
  ]);
}

export function statsMenuKeyboard() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback("📅 Сегодня", CALLBACK.TODAY),
      Markup.button.callback("🗓️ Месяц", CALLBACK.MONTH),
    ],
    [
      Markup.button.callback("♾️ Всё время", CALLBACK.ALL),
      Markup.button.callback("📋 По месяцам", CALLBACK.MONTHS),
    ],
    [
      Markup.button.callback("🏷️ Категории", CALLBACK.CATEGORIES),
      Markup.button.callback("👥 Кто потратил", CALLBACK.PEOPLE),
    ],
    [Markup.button.callback("← Назад", CALLBACK.MAIN)],
  ]);
}

export function backKeyboard(callbackData: string) {
  return Markup.inlineKeyboard([
    [Markup.button.callback("← Назад", callbackData)],
  ]);
}

export function categoryKeyboard(backCallback = CALLBACK.MAIN) {
  const rows: InlineKeyboardButton[][] = [];
  for (let index = 0; index < CATEGORIES.length; index += 3) {
    rows.push(
      CATEGORIES.slice(index, index + 3).map((category) =>
        Markup.button.callback(
          `${category.emoji} ${category.name}`,
          `add:${category.slug}`,
        ),
      ),
    );
  }
  rows.push([Markup.button.callback("← Назад", backCallback)]);
  return Markup.inlineKeyboard(rows);
}

export function editCategoryKeyboard(expenseId: string) {
  const rows: InlineKeyboardButton[][] = [];
  for (let index = 0; index < CATEGORIES.length; index += 3) {
    rows.push(
      CATEGORIES.slice(index, index + 3).map((category) =>
        Markup.button.callback(
          `${category.emoji} ${category.name}`,
          `ex:catset:${expenseId}:${category.slug}`,
        ),
      ),
    );
  }
  rows.push([Markup.button.callback("← Назад", `ex:${expenseId}`)]);
  return Markup.inlineKeyboard(rows);
}

export function whenKeyboard() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback("Сегодня", CALLBACK.WHEN_TODAY),
      Markup.button.callback("Выбрать дату", CALLBACK.WHEN_PICK),
    ],
    [Markup.button.callback("← Назад", CALLBACK.WHEN_BACK)],
  ]);
}

export function monthListKeyboard(months: { key: string; label: string }[]) {
  const rows = months.map((month) => [
    Markup.button.callback(clip(month.label, 60), `mo:${month.key}`),
  ]);
  rows.push([Markup.button.callback("← Назад", CALLBACK.STATS)]);
  return Markup.inlineKeyboard(rows);
}

export const RETRY_PREFIX = "rt:";

export function retryKeyboard(id: string) {
  return Markup.inlineKeyboard([
    [Markup.button.callback("🔄 Повторить", `${RETRY_PREFIX}${id}`)],
  ]);
}

export function deleteConfirmKeyboard(id: string) {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback("Да", `ex:dy:${id}`),
      Markup.button.callback("Нет", `ex:dn:${id}`),
    ],
  ]);
}

export function dupConfirmKeyboard() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback("Да, добавить", CALLBACK.DUP_YES),
      Markup.button.callback("Нет", CALLBACK.DUP_NO),
    ],
  ]);
}

export function monthHubKeyboard(
  year: number,
  month: number,
  entry: MonthEntry,
  backCallback: string,
) {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback(
        "🏷️ Категории",
        monthCategoriesCallback(year, month, entry),
      ),
      Markup.button.callback(
        "📅 По дням",
        monthDaysCallback(year, month, entry),
      ),
    ],
    [
      Markup.button.callback(
        "👥 Кто потратил",
        monthPeopleCallback(year, month, entry),
      ),
    ],
    [Markup.button.callback("← Назад", backCallback)],
  ]);
}

export function categoryStatsKeyboard(
  categories: { slug: string; label: string }[],
  backCallback: string = CALLBACK.STATS,
  categoryCallback: (slug: string) => string = (slug) => `st:cat:${slug}`,
) {
  const rows = categories.map((category) => [
    Markup.button.callback(
      clip(category.label, 60),
      categoryCallback(category.slug),
    ),
  ]);
  rows.push([Markup.button.callback("← Назад", backCallback)]);
  return Markup.inlineKeyboard(rows);
}

export function monthDaysKeyboard(
  days: { key: string; label: string }[],
  backCallback: string,
  entry: MonthEntry,
) {
  const rows = twoColumnRows(
    days.map((day) =>
      Markup.button.callback(
        clip(day.label, DAY_BUTTON_LABEL_LIMIT),
        dayDetailCallback(day.key, entry),
      ),
    ),
  );
  rows.push([Markup.button.callback("← Назад", backCallback)]);
  return Markup.inlineKeyboard(rows);
}

export function dayExpensesKeyboard(
  expenses: { id: string; label: string }[],
  backCallback: string,
) {
  const rows = expenses.map((expense) => [
    Markup.button.callback(clip(expense.label, 60), `ex:${expense.id}`),
  ]);
  rows.push([Markup.button.callback("← Назад", backCallback)]);
  return Markup.inlineKeyboard(rows);
}

export function expenseCardKeyboard(expenseId: string, backCallback: string) {
  return Markup.inlineKeyboard([
    [Markup.button.callback("💰 Изменить сумму", `ex:amt:${expenseId}`)],
    [Markup.button.callback("🏷️ Изменить категорию", `ex:cat:${expenseId}`)],
    [Markup.button.callback("📝 Изменить заметку", `ex:note:${expenseId}`)],
    [Markup.button.callback("📅 Изменить дату", `ex:date:${expenseId}`)],
    [styledCallback("🗑 Удалить", `ex:del:${expenseId}`, "danger")],
    [Markup.button.callback("← Назад", backCallback)],
  ]);
}

import type { Context } from "telegraf";
import { monthEntryFromCallback, type MonthEntry } from "./keyboards.js";

const entryByUser = new Map<number, MonthEntry>();

export function rememberMonthEntry(
  telegramId: number | undefined,
  entry: MonthEntry,
): void {
  if (telegramId === undefined) return;
  entryByUser.set(telegramId, entry);
}

export function lastMonthEntry(telegramId: number | undefined): MonthEntry {
  if (telegramId === undefined) return "m";
  return entryByUser.get(telegramId) ?? "m";
}

export function monthEntryFromMessage(ctx: Context): MonthEntry | null {
  if (!ctx.callbackQuery || !("message" in ctx.callbackQuery)) return null;
  const message = ctx.callbackQuery.message;
  if (!message || !("reply_markup" in message) || !message.reply_markup) {
    return null;
  }
  for (const row of message.reply_markup.inline_keyboard) {
    for (const button of row) {
      if (!("callback_data" in button) || !button.callback_data) continue;
      const entry = monthEntryFromCallback(button.callback_data);
      if (entry) return entry;
    }
  }
  return null;
}

export function resolveMonthEntry(ctx: Context): MonthEntry {
  const recovered = monthEntryFromMessage(ctx);
  const entry = recovered ?? lastMonthEntry(ctx.from?.id);
  rememberMonthEntry(ctx.from?.id, entry);
  return entry;
}

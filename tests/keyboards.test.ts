import type { InlineKeyboardButton, Update } from "telegraf/types";
import { beforeEach, describe, expect, it } from "vitest";
import { mainScreen } from "../src/bot/copy.js";
import {
  CALLBACK,
  categoryKeyboard,
  categoryStatsKeyboard,
  deleteConfirmKeyboard,
  dupConfirmKeyboard,
  expenseCardKeyboard,
  mainMenuKeyboard,
  monthCategoryCallback,
  monthDaysKeyboard,
  monthHubKeyboard,
  retryKeyboard,
  statsMenuKeyboard,
  whenKeyboard,
} from "../src/bot/keyboards.js";
import {
  RETRY_MAX_ENTRIES,
  RETRY_TTL_MS,
  rememberFailedUpdate,
  resetFailedUpdates,
  takeFailedUpdate,
} from "../src/bot/retry.js";

const CALLBACK_LIMIT = 64;

function textUpdate(updateId: number): Update {
  return {
    update_id: updateId,
    message: {
      message_id: updateId,
      date: 0,
      chat: { id: 1, type: "private", first_name: "Test" },
      from: { id: 1, is_bot: false, first_name: "Test" },
      text: "Продукты 1500",
    },
  };
}

function callbackData(keyboard: {
  reply_markup: { inline_keyboard: InlineKeyboardButton[][] };
}): string[] {
  return keyboard.reply_markup.inline_keyboard.flatMap((row) =>
    row.flatMap((button) =>
      "callback_data" in button ? [button.callback_data] : [],
    ),
  );
}

describe("keyboards", () => {
  it("lays the stats menu out in two columns and keeps back full width", () => {
    const rows = statsMenuKeyboard().reply_markup.inline_keyboard;
    expect(
      rows.map((row) =>
        row.map((button) => ("text" in button ? button.text : "")),
      ),
    ).toEqual([
      ["📅 Сегодня", "🗓️ Месяц"],
      ["♾️ Всё время", "📋 По месяцам"],
      ["🏷️ Категории", "👥 Кто потратил"],
      ["← Назад"],
    ]);
    expect(rows[3]).toHaveLength(1);
  });

  it("shows only stats and add while the wallet has expenses", () => {
    const empty = mainMenuKeyboard(false).reply_markup.inline_keyboard;
    expect(empty).toHaveLength(1);
    expect(callbackData(mainMenuKeyboard(false))).toEqual(["nav:add"]);
    expect(mainScreen(undefined, false)).toContain("Записей пока нет");
    expect(mainScreen(undefined, false)).not.toContain("Статистика");

    const full = mainMenuKeyboard(true).reply_markup.inline_keyboard;
    expect(full).toHaveLength(2);
    expect(callbackData(mainMenuKeyboard(true))).toEqual([
      "nav:stats",
      "nav:add",
    ]);
    expect(mainScreen()).toContain("Статистика");
    expect(mainScreen()).not.toContain("Удалить запись");
  });

  it("keeps callback data within Telegram's 64-byte limit", () => {
    const keyboards = [
      categoryKeyboard(),
      statsMenuKeyboard(),
      mainMenuKeyboard(true),
      mainMenuKeyboard(false),
      deleteConfirmKeyboard("c".repeat(25)),
      dupConfirmKeyboard(),
      whenKeyboard(),
      expenseCardKeyboard("c".repeat(25), "st:day:2026-11-01:m"),
      categoryStatsKeyboard([
        { slug: "products", label: "🛒 Продукты · 1 500 ₽" },
        { slug: "taxi", label: "🚕 Такси · 400 ₽" },
      ]),
      categoryStatsKeyboard(
        [{ slug: "household", label: "🛠️ Дом и быт · 1 500 ₽" }],
        "st:mcats:2026-11:m",
        (slug) => monthCategoryCallback(2026, 11, slug, "m"),
      ),
      monthHubKeyboard(2026, 11, "s", CALLBACK.STATS),
      monthHubKeyboard(2026, 11, "m", CALLBACK.MONTHS),
      monthDaysKeyboard(
        [
          { key: "2026-11-01", label: "1 ноября, воскресенье · 1 500 ₽" },
          { key: "2026-11-15", label: "15 ноября, воскресенье · 400 ₽" },
        ],
        "mo:2026-11",
        "m",
      ),
      retryKeyboard(rememberFailedUpdate(textUpdate(1))),
    ];
    const data = keyboards.flatMap((keyboard) => callbackData(keyboard));
    expect(data.length).toBeGreaterThan(0);
    for (const item of data) {
      expect(Buffer.byteLength(item, "utf8")).toBeLessThanOrEqual(
        CALLBACK_LIMIT,
      );
    }
  });

  it("asks before saving a similar family expense", () => {
    expect(callbackData(dupConfirmKeyboard())).toEqual([
      CALLBACK.DUP_YES,
      CALLBACK.DUP_NO,
    ]);
  });

  it("opens month category details from the categories screen", () => {
    const data = callbackData(
      categoryStatsKeyboard([
        { slug: "products", label: "🛒 Продукты · 1 500 ₽" },
      ]),
    );
    expect(data).toEqual(["st:cat:products", CALLBACK.STATS]);
  });

  it("opens month analytics from the month hub", () => {
    const data = callbackData(monthHubKeyboard(2026, 11, "m", CALLBACK.MONTHS));
    expect(data).toEqual([
      "st:mcats:2026-11:m",
      "st:mdays:2026-11:m",
      "st:mpeo:2026-11:m",
      CALLBACK.MONTHS,
    ]);
    const rows = monthHubKeyboard(2026, 11, "s", CALLBACK.STATS).reply_markup
      .inline_keyboard;
    expect(rows[0]).toHaveLength(2);
    expect(rows[1]).toHaveLength(1);
    expect(rows[2]).toHaveLength(1);
  });

  it("opens day details from the days screen in two columns", () => {
    const keyboard = monthDaysKeyboard(
      [
        { key: "2026-11-01", label: "1 ноября, воскресенье · 1 500 ₽" },
        { key: "2026-11-02", label: "2 ноября, понедельник · 800 ₽" },
        { key: "2026-11-03", label: "3 ноября, вторник · 400 ₽" },
      ],
      "mo:2026-11",
      "m",
    );
    const rows = keyboard.reply_markup.inline_keyboard;
    expect(rows[0]).toHaveLength(2);
    expect(rows[1]).toHaveLength(1);
    expect(rows[2]).toHaveLength(1);
    expect(callbackData(keyboard)).toEqual([
      "st:day:2026-11-01:m",
      "st:day:2026-11-02:m",
      "st:day:2026-11-03:m",
      "mo:2026-11",
    ]);
  });

  it("opens month category details for the selected month", () => {
    const data = callbackData(
      categoryStatsKeyboard(
        [{ slug: "products", label: "🛒 Продукты · 1 500 ₽" }],
        "st:month",
        (slug) => monthCategoryCallback(2026, 12, slug, "s"),
      ),
    );
    expect(data).toEqual(["st:mcat:2026-12:products:s", "st:month"]);
  });

  it("asks when the expense happened before saving", () => {
    expect(callbackData(whenKeyboard())).toEqual([
      CALLBACK.WHEN_TODAY,
      CALLBACK.WHEN_PICK,
      CALLBACK.WHEN_BACK,
    ]);
  });

  it("labels expense card actions as edits", () => {
    const labels = expenseCardKeyboard(
      "abc",
      "st:day:2026-11-01:m",
    ).reply_markup.inline_keyboard.flatMap((row) =>
      row.flatMap((button) => ("text" in button ? [button.text] : [])),
    );
    expect(labels).toEqual([
      "💰 Изменить сумму",
      "🏷️ Изменить категорию",
      "📝 Изменить заметку",
      "📅 Изменить дату",
      "🗑 Удалить",
      "← Назад",
    ]);
  });
});

describe("retry button", () => {
  beforeEach(() => {
    resetFailedUpdates();
  });

  it("carries the id of the stored update", () => {
    const id = rememberFailedUpdate(textUpdate(42));
    expect(callbackData(retryKeyboard(id))).toEqual([`rt:${id}`]);
    expect(id).toMatch(/^[a-z0-9]+$/u);
  });

  it("gives the update back once", () => {
    const update = textUpdate(42);
    const id = rememberFailedUpdate(update);

    expect(takeFailedUpdate(id)).toBe(update);
    expect(takeFailedUpdate(id)).toBeUndefined();
  });

  it("forgets an update after the time limit", () => {
    const start = 5_000;
    const id = rememberFailedUpdate(textUpdate(1), start);

    expect(takeFailedUpdate(id, start + RETRY_TTL_MS + 1)).toBeUndefined();
  });

  it("keeps only the newest updates", () => {
    const first = rememberFailedUpdate(textUpdate(0));
    for (let index = 1; index <= RETRY_MAX_ENTRIES; index += 1) {
      rememberFailedUpdate(textUpdate(index));
    }

    expect(takeFailedUpdate(first)).toBeUndefined();
  });
});

/**
 * Seed для таблицы spreadsheets
 * После запуска приложения добавьте идентификаторы Google-таблиц через SQL:
 * INSERT INTO spreadsheets (spreadsheet_id) VALUES ('your-spreadsheet-id');
 * 
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function seed(knex) {
    // Таблица будет пустой по умолчанию
    // Пользователь должен добавить идентификаторы таблиц самостоятельно
}

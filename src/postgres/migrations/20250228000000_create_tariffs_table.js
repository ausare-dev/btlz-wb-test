/**
 * Миграция для создания таблицы тарифов
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function up(knex) {
    return knex.schema.createTable("tariffs", (table) => {
        table.increments("id").primary();
        table.date("date").notNullable().comment("Дата тарифа");
        table.integer("box_id").notNullable().comment("ID короба");
        table.string("box_name", 255).nullable().comment("Название короба");
        table.decimal("coef", 10, 4).notNullable().comment("Коэффициент тарифа");
        table.jsonb("raw_data").nullable().comment("Полные данные из API");
        table.timestamp("created_at").defaultTo(knex.fn.now()).notNullable();
        table.timestamp("updated_at").defaultTo(knex.fn.now()).notNullable();
        
        // Индекс для быстрого поиска по дате и box_id
        table.unique(["date", "box_id"], "unique_date_box");
        // Индекс для сортировки по коэффициенту
        table.index(["date", "coef"], "idx_date_coef");
    });
}

/**
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function down(knex) {
    return knex.schema.dropTable("tariffs");
}




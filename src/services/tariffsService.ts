import knex from "#postgres/knex.js";
import { WBTariff } from "./wbApi.js";
import log4js from "log4js";

const logger = log4js.getLogger("Tariffs Service");
logger.level = "info";

/**
 * Интерфейс для тарифа в БД
 */
export interface TariffRecord {
    id?: number;
    date: string; // YYYY-MM-DD
    box_id: number;
    box_name?: string;
    coef: number;
    raw_data: Record<string, unknown>;
    created_at?: Date;
    updated_at?: Date;
}

/**
 * Сервис для работы с тарифами в БД
 */
class TariffsService {
    private readonly tableName = "tariffs";

    /**
     * Сохранить или обновить тарифы на текущую дату
     * @param {WBTariff[]} tariffs - Массив тарифов из API
     * @returns {Promise<void>}
     */
    async saveOrUpdateTariffsForToday(tariffs: WBTariff[]): Promise<void> {
        const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
        
        logger.info(`Saving/updating ${tariffs.length} tariffs for date: ${today}`);

        try {
            // Используем транзакцию для атомарности операций
            await knex.transaction(async (trx) => {
                for (const tariff of tariffs) {
                    const tariffRecord: Partial<TariffRecord> = {
                        date: today,
                        box_id: tariff.boxId,
                        box_name: tariff.boxName,
                        coef: tariff.coef,
                        raw_data: tariff as Record<string, unknown>,
                        updated_at: new Date(),
                    };

                    // Используем upsert (insert ... on conflict update)
                    await trx(this.tableName)
                        .insert({
                            ...tariffRecord,
                            created_at: new Date(),
                        })
                        .onConflict(["date", "box_id"])
                        .merge({
                            box_name: tariffRecord.box_name,
                            coef: tariffRecord.coef,
                            raw_data: tariffRecord.raw_data,
                            updated_at: tariffRecord.updated_at,
                        });
                }
            });

            logger.info(`Successfully saved/updated tariffs for date: ${today}`);
        } catch (error) {
            logger.error(`Error saving tariffs for date ${today}:`, error);
            throw error;
        }
    }

    /**
     * Получить тарифы для конкретной даты, отсортированные по коэффициенту
     * @param {string} date - Дата в формате YYYY-MM-DD
     * @returns {Promise<TariffRecord[]>}
     */
    async getTariffsByDate(date: string): Promise<TariffRecord[]> {
        logger.debug(`Fetching tariffs for date: ${date}`);
        
        try {
            const tariffs = await knex(this.tableName)
                .where({ date })
                .orderBy("coef", "asc")
                .select("*");

            logger.debug(`Found ${tariffs.length} tariffs for date: ${date}`);
            return tariffs as TariffRecord[];
        } catch (error) {
            logger.error(`Error fetching tariffs for date ${date}:`, error);
            throw error;
        }
    }

    /**
     * Получить тарифы на сегодня, отсортированные по коэффициенту
     * @returns {Promise<TariffRecord[]>}
     */
    async getTodayTariffs(): Promise<TariffRecord[]> {
        const today = new Date().toISOString().split("T")[0];
        return this.getTariffsByDate(today);
    }

    /**
     * Получить все уникальные даты, для которых есть тарифы
     * @returns {Promise<string[]>}
     */
    async getAvailableDates(): Promise<string[]> {
        try {
            const dates = await knex(this.tableName)
                .distinct("date")
                .orderBy("date", "desc")
                .pluck("date");

            return dates;
        } catch (error) {
            logger.error("Error fetching available dates:", error);
            throw error;
        }
    }

    /**
     * Получить количество тарифов для конкретной даты
     * @param {string} date - Дата в формате YYYY-MM-DD
     * @returns {Promise<number>}
     */
    async getTariffCountByDate(date: string): Promise<number> {
        try {
            const count = await knex(this.tableName)
                .where({ date })
                .count("* as count")
                .first();

            return parseInt(count?.count as string || "0", 10);
        } catch (error) {
            logger.error(`Error counting tariffs for date ${date}:`, error);
            throw error;
        }
    }
}

export default new TariffsService();




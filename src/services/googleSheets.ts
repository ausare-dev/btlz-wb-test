import { google, sheets_v4 } from "googleapis";
import env from "#config/env/env.js";
import knex from "#postgres/knex.js";
import { TariffRecord } from "./tariffsService.js";
import log4js from "log4js";

const logger = log4js.getLogger("Google Sheets");
logger.level = "info";

/**
 * Сервис для работы с Google Sheets
 */
class GoogleSheetsService {
    private auth: any = null;
    private sheets: sheets_v4.Sheets | null = null;
    private readonly sheetName = "stocks_coefs"; // Название листа для тарифов

    /**
     * Инициализация аутентификации Google
     */
    private async initializeAuth(): Promise<void> {
        if (this.auth && this.sheets) {
            return;
        }

        try {
            if (!env.GOOGLE_SERVICE_ACCOUNT_EMAIL || !env.GOOGLE_PRIVATE_KEY) {
                logger.warn("Google credentials not provided. Google Sheets sync will be disabled.");
                return;
            }

            // Обработка приватного ключа (может быть в формате с \n)
            const privateKey = env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n");

            this.auth = new google.auth.JWT({
                email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
                key: privateKey,
                scopes: ["https://www.googleapis.com/auth/spreadsheets"],
            });

            await this.auth.authorize();

            this.sheets = google.sheets({ version: "v4", auth: this.auth });

            logger.info("Google Sheets authentication initialized successfully");
        } catch (error) {
            logger.error("Error initializing Google Sheets auth:", error);
            throw error;
        }
    }

    /**
     * Получить список всех spreadsheet_id из БД
     * @returns {Promise<string[]>}
     */
    private async getSpreadsheetIds(): Promise<string[]> {
        try {
            const spreadsheets = await knex("spreadsheets").select("spreadsheet_id");
            return spreadsheets.map((row) => row.spreadsheet_id);
        } catch (error) {
            logger.error("Error fetching spreadsheet IDs:", error);
            throw error;
        }
    }

    /**
     * Проверить существование листа в таблице
     * @param {string} spreadsheetId - ID таблицы
     * @returns {Promise<boolean>}
     */
    private async sheetExists(spreadsheetId: string): Promise<boolean> {
        if (!this.sheets) {
            return false;
        }

        try {
            const response = await this.sheets.spreadsheets.get({
                spreadsheetId,
            });

            const sheet = response.data.sheets?.find(
                (s) => s.properties?.title === this.sheetName
            );

            return !!sheet;
        } catch (error) {
            logger.error(`Error checking sheet existence for ${spreadsheetId}:`, error);
            return false;
        }
    }

    /**
     * Создать лист, если его нет
     * @param {string} spreadsheetId - ID таблицы
     */
    private async ensureSheetExists(spreadsheetId: string): Promise<void> {
        if (!this.sheets) {
            return;
        }

        const exists = await this.sheetExists(spreadsheetId);
        if (exists) {
            logger.debug(`Sheet ${this.sheetName} already exists in ${spreadsheetId}`);
            return;
        }

        try {
            await this.sheets.spreadsheets.batchUpdate({
                spreadsheetId,
                requestBody: {
                    requests: [
                        {
                            addSheet: {
                                properties: {
                                    title: this.sheetName,
                                },
                            },
                        },
                    ],
                },
            });

            logger.info(`Created sheet ${this.sheetName} in ${spreadsheetId}`);
        } catch (error) {
            logger.error(`Error creating sheet ${this.sheetName} in ${spreadsheetId}:`, error);
            throw error;
        }
    }

    /**
     * Обновить данные тарифов в Google таблице
     * @param {string} spreadsheetId - ID таблицы
     * @param {TariffRecord[]} tariffs - Массив тарифов
     */
    private async updateSheetData(
        spreadsheetId: string,
        tariffs: TariffRecord[]
    ): Promise<void> {
        if (!this.sheets) {
            logger.warn("Google Sheets not initialized. Skipping update.");
            return;
        }

        try {
            // Создаем лист, если его нет
            await this.ensureSheetExists(spreadsheetId);

            // Подготавливаем данные для вставки
            const headers = ["Дата", "ID короба", "Название короба", "Коэффициент"];
            const rows = tariffs.map((tariff) => {
                // Форматируем дату для читаемости (YYYY-MM-DD)
                const dateStr = typeof tariff.date === 'string' 
                    ? tariff.date 
                    : new Date(tariff.date).toISOString().split('T')[0];
                
                return [
                    dateStr,
                    tariff.box_id.toString(),
                    tariff.box_name || "",
                    tariff.coef.toString(),
                ];
            });

            // Очищаем лист перед обновлением
            await this.sheets.spreadsheets.values.clear({
                spreadsheetId,
                range: `${this.sheetName}!A:Z`,
            });

            // Вставляем заголовки
            await this.sheets.spreadsheets.values.update({
                spreadsheetId,
                range: `${this.sheetName}!A1:D1`,
                valueInputOption: "RAW",
                requestBody: {
                    values: [headers],
                },
            });

            // Вставляем данные
            if (rows.length > 0) {
                // Используем batchUpdate для более надежной записи
                const endRow = rows.length + 1;
                await this.sheets.spreadsheets.values.update({
                    spreadsheetId,
                    range: `${this.sheetName}!A2:D${endRow}`,
                    valueInputOption: "RAW",
                    requestBody: {
                        values: rows,
                    },
                });
                logger.debug(`Updated ${rows.length} rows in range A2:D${endRow}`);
            } else {
                logger.warn(`No rows to update for spreadsheet ${spreadsheetId}`);
            }

            logger.info(
                `Successfully updated sheet ${this.sheetName} in ${spreadsheetId} with ${tariffs.length} tariffs`
            );
        } catch (error) {
            logger.error(`Error updating sheet ${spreadsheetId}:`, error);
            throw error;
        }
    }

    /**
     * Обновить все Google таблицы актуальными тарифами
     * @param {TariffRecord[]} tariffs - Массив тарифов для обновления
     */
    async updateAllSpreadsheets(tariffs: TariffRecord[]): Promise<void> {
        try {
            await this.initializeAuth();

            if (!this.auth || !this.sheets) {
                logger.warn("Google Sheets not configured. Skipping update.");
                return;
            }

            const spreadsheetIds = await this.getSpreadsheetIds();

            if (spreadsheetIds.length === 0) {
                logger.info("No spreadsheets configured. Skipping update.");
                return;
            }

            logger.info(`Updating ${spreadsheetIds.length} spreadsheet(s) with tariffs...`);

            // Обновляем каждую таблицу
            for (const spreadsheetId of spreadsheetIds) {
                try {
                    await this.updateSheetData(spreadsheetId, tariffs);
                } catch (error) {
                    logger.error(`Failed to update spreadsheet ${spreadsheetId}:`, error);
                    // Продолжаем обновление других таблиц даже при ошибке
                }
            }

            logger.info("All spreadsheets updated successfully");
        } catch (error) {
            logger.error("Error updating spreadsheets:", error);
            throw error;
        }
    }

    /**
     * Обновить все Google таблицы тарифами на сегодня
     */
    async updateAllSpreadsheetsWithTodayTariffs(): Promise<void> {
        const { default: tariffsService } = await import("./tariffsService.js");
        const tariffs = await tariffsService.getTodayTariffs();
        await this.updateAllSpreadsheets(tariffs);
    }
}

export default new GoogleSheetsService();



import wbApi from "./wbApi.js";
import tariffsService from "./tariffsService.js";
import googleSheets from "./googleSheets.js";
import log4js from "log4js";

const logger = log4js.getLogger("Scheduler");
logger.level = "info";

/**
 * Сервис для планирования задач
 */
class SchedulerService {
    private wbFetchInterval: NodeJS.Timeout | null = null;
    private googleSheetsUpdateInterval: NodeJS.Timeout | null = null;
    private readonly WB_FETCH_INTERVAL_MS = 60 * 60 * 1000; // 1 час
    private readonly GOOGLE_SHEETS_UPDATE_INTERVAL_MS = 30 * 60 * 1000; // 30 минут

    /**
     * Выполнить получение тарифов из WB API
     */
    private async fetchTariffs(): Promise<void> {
        try {
            logger.info("Starting scheduled tariffs fetch from WB API...");
            
            // Получаем тарифы из API
            const tariffs = await wbApi.getTariffs();
            
            // Сохраняем/обновляем тарифы в БД
            await tariffsService.saveOrUpdateTariffsForToday(tariffs);
            
            logger.info("Scheduled tariffs fetch completed successfully");
        } catch (error) {
            logger.error("Error in scheduled tariffs fetch:", error);
            // Не выбрасываем ошибку, чтобы планировщик продолжал работать
        }
    }

    /**
     * Выполнить обновление Google таблиц
     */
    private async updateGoogleSheets(): Promise<void> {
        try {
            logger.info("Starting scheduled Google Sheets update...");
            
            // Обновляем все таблицы актуальными тарифами на сегодня
            await googleSheets.updateAllSpreadsheetsWithTodayTariffs();
            
            logger.info("Scheduled Google Sheets update completed successfully");
        } catch (error) {
            logger.error("Error in scheduled Google Sheets update:", error);
            // Не выбрасываем ошибку, чтобы планировщик продолжал работать
        }
    }

    /**
     * Запустить все планировщики
     */
    start(): void {
        logger.info("Starting schedulers...");

        // Запускаем получение тарифов сразу при старте
        this.fetchTariffs().catch((error) => {
            logger.error("Error in initial tariffs fetch:", error);
        });

        // Запускаем обновление Google таблиц сразу при старте
        this.updateGoogleSheets().catch((error) => {
            logger.error("Error in initial Google Sheets update:", error);
        });

        // Настраиваем ежечасное получение тарифов
        this.wbFetchInterval = setInterval(() => {
            this.fetchTariffs().catch((error) => {
                logger.error("Error in scheduled tariffs fetch:", error);
            });
        }, this.WB_FETCH_INTERVAL_MS);

        logger.info(`WB API fetch scheduled to run every ${this.WB_FETCH_INTERVAL_MS / 1000 / 60} minutes`);

        // Настраиваем регулярное обновление Google таблиц (каждые 30 минут)
        this.googleSheetsUpdateInterval = setInterval(() => {
            this.updateGoogleSheets().catch((error) => {
                logger.error("Error in scheduled Google Sheets update:", error);
            });
        }, this.GOOGLE_SHEETS_UPDATE_INTERVAL_MS);

        logger.info(`Google Sheets update scheduled to run every ${this.GOOGLE_SHEETS_UPDATE_INTERVAL_MS / 1000 / 60} minutes`);

        logger.info("All schedulers started successfully");
    }

    /**
     * Остановить все планировщики
     */
    stop(): void {
        logger.info("Stopping schedulers...");

        if (this.wbFetchInterval) {
            clearInterval(this.wbFetchInterval);
            this.wbFetchInterval = null;
        }

        if (this.googleSheetsUpdateInterval) {
            clearInterval(this.googleSheetsUpdateInterval);
            this.googleSheetsUpdateInterval = null;
        }

        logger.info("All schedulers stopped");
    }
}

export default new SchedulerService();




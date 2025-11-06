import { migrate, seed } from "#postgres/knex.js";
import scheduler from "./services/scheduler.js";
import log4js from "log4js";

// Настройка логирования
log4js.configure({
    appenders: {
        console: {
            type: "console",
            layout: {
                type: "pattern",
                pattern: "%[%d{yyyy-MM-dd hh:mm:ss} %p %c%] %m",
            },
        },
    },
    categories: {
        default: {
            appenders: ["console"],
            level: "info",
        },
    },
});

const logger = log4js.getLogger("App");
logger.level = "info";

/**
 * Главная функция приложения
 */
async function main() {
    try {
        logger.info("Starting application...");

        // Выполняем миграции
        logger.info("Running database migrations...");
await migrate.latest();
        logger.info("Database migrations completed");

        // Выполняем seeds
        logger.info("Running database seeds...");
await seed.run();
        logger.info("Database seeds completed");

        // Запускаем планировщики
        logger.info("Starting schedulers...");
        scheduler.start();
        logger.info("Schedulers started");

        logger.info("Application started successfully");

        // Обработка сигналов для корректного завершения
        process.on("SIGTERM", () => {
            logger.info("SIGTERM received, shutting down gracefully...");
            scheduler.stop();
            process.exit(0);
        });

        process.on("SIGINT", () => {
            logger.info("SIGINT received, shutting down gracefully...");
            scheduler.stop();
            process.exit(0);
        });

        // Обработка необработанных ошибок
        process.on("unhandledRejection", (reason, promise) => {
            logger.error("Unhandled Rejection at:", promise, "reason:", reason);
        });

        process.on("uncaughtException", (error) => {
            logger.error("Uncaught Exception:", error);
            scheduler.stop();
            process.exit(1);
        });
    } catch (error) {
        logger.error("Error starting application:", error);
        process.exit(1);
    }
}

// Запускаем приложение
main().catch((error) => {
    logger.error("Fatal error:", error);
    process.exit(1);
});

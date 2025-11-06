import axios, { AxiosInstance } from "axios";
import env from "#config/env/env.js";
import log4js from "log4js";

const logger = log4js.getLogger("WB API");
logger.level = "info";

/**
 * Интерфейс для тарифа из API WB
 */
export interface WBTariff {
    boxId: number;
    boxName?: string;
    coef: number;
    [key: string]: unknown; // Для хранения дополнительных полей
}

/**
 * Сервис для работы с API Wildberries
 */
class WBApiService {
    private client: AxiosInstance;
    private readonly baseURL = "https://common-api.wildberries.ru/api/v1/tariffs/box";

    constructor() {
        this.client = axios.create({
            baseURL: this.baseURL,
            timeout: 30000,
            headers: {
                Authorization: `Bearer ${env.WB_API_TOKEN || ""}`,
                "Content-Type": "application/json",
            },
        });

        // Логирование запросов
        this.client.interceptors.request.use(
            (config) => {
                logger.debug(`Making request to: ${config.url}`);
                return config;
            },
            (error) => {
                logger.error("Request error:", error);
                return Promise.reject(error);
            }
        );

        // Логирование ответов
        this.client.interceptors.response.use(
            (response) => {
                logger.debug(`Response received: ${response.status}`);
                return response;
            },
            (error) => {
                logger.error("Response error:", error.response?.data || error.message);
                return Promise.reject(error);
            }
        );
    }

    /**
     * Получить тарифы для коробов
     * @param {string} date - Дата в формате YYYY-MM-DD (опционально, по умолчанию текущая дата)
     * @returns {Promise<WBTariff[]>} Массив тарифов
     */
    async getTariffs(date?: string): Promise<WBTariff[]> {
        try {
            logger.info("Fetching tariffs from WB API...");
            
            if (!env.WB_API_TOKEN) {
                throw new Error("WB_API_TOKEN is not set in environment variables");
            }

            // Используем текущую дату, если не указана
            const requestDate = date || new Date().toISOString().split("T")[0];
            
            // Добавляем параметр date в query string
            const response = await this.client.get<unknown>("", {
                params: {
                    date: requestDate,
                },
            });
            
            // Проверяем структуру ответа API
            let tariffsData: any[] = [];
            const data = response.data as any;
            
            // API возвращает объект с warehouseList (список складов)
            // Структура может быть: data.data.warehouseList или data.response.data.warehouseList
            let warehouseList: any[] = [];
            if (data?.data?.warehouseList && Array.isArray(data.data.warehouseList)) {
                warehouseList = data.data.warehouseList;
            } else if (data?.response?.data?.warehouseList && Array.isArray(data.response.data.warehouseList)) {
                warehouseList = data.response.data.warehouseList;
            }
            
            if (warehouseList.length > 0) {
                // Обрабатываем каждый склад как отдельный тариф
                tariffsData = warehouseList.map((warehouse: any, index: number) => {
                    // Извлекаем коэффициент из boxStorageCoefExpr или boxDeliveryCoefExpr
                    const coefExpr = warehouse.boxStorageCoefExpr || warehouse.boxDeliveryCoefExpr || "0";
                    // Преобразуем строку в число (убираем запятые, если есть)
                    let coef = parseFloat(coefExpr.toString().replace(",", ".")) || 0;
                    // Если коэффициент больше 1, значит он уже в процентах (100, 200 и т.д.), делим на 100
                    // Если меньше 1, значит уже нормализован (0.75, 1.25 и т.д.)
                    if (coef > 1) {
                        coef = coef / 100;
                    }
                    
                    return {
                        boxId: index + 1, // ID короба = индекс + 1
                        boxName: warehouse.warehouseName || `Склад ${index + 1}`,
                        coef: coef,
                        geoName: warehouse.geoName || "",
                        warehouseName: warehouse.warehouseName || "",
                        boxStorageBase: warehouse.boxStorageBase || "",
                        boxDeliveryBase: warehouse.boxDeliveryBase || "",
                        boxStorageCoefExpr: warehouse.boxStorageCoefExpr || "",
                        boxDeliveryCoefExpr: warehouse.boxDeliveryCoefExpr || "",
                        ...warehouse, // Сохраняем все поля
                    };
                });
            } else if (Array.isArray(response.data)) {
                // Если data - массив (старый формат)
                tariffsData = response.data;
            } else if (data?.data && Array.isArray(data.data)) {
                tariffsData = data.data;
            } else if (data?.tariffs && Array.isArray(data.tariffs)) {
                tariffsData = data.tariffs;
            } else if (data?.items && Array.isArray(data.items)) {
                tariffsData = data.items;
            } else {
                // Если это объект с одним элементом, превращаем в массив
                tariffsData = [data];
            }
            
            logger.info(`Successfully fetched ${tariffsData.length} tariffs for date: ${requestDate}`);
            
            // Обрабатываем данные с гибкой структурой
            return tariffsData.map((tariff: any) => {
                // Поддерживаем разные варианты имен полей
                const boxId = tariff.boxId || tariff.box_id || tariff.id || 0;
                const boxName = tariff.boxName || tariff.box_name || tariff.warehouseName || tariff.name || `Box ${boxId}`;
                // Коэффициент уже обработан выше, иначе берем из стандартных полей
                let coef = tariff.coef;
                if (!coef || coef === 0) {
                    coef = tariff.coefficient || tariff.coefValue || 0;
                }
                
                return {
                    boxId: Number(boxId),
                    boxName: String(boxName),
                    coef: Number(coef),
                    ...tariff, // Сохраняем все поля для raw_data
                };
            });
        } catch (error) {
            logger.error("Error fetching tariffs:", error);
            throw error;
        }
    }
}

export default new WBApiService();


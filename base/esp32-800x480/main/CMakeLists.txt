idf_component_register(
    SRCS "main.c" "maru_home.c" "settings.c" "forecast.c" "service.c"
    INCLUDE_DIRS "."
    PRIV_REQUIRES nvs_flash json esp_timer esp_wifi esp_event esp_netif esp_http_client
                  mbedtls lwip esp_driver_uart esp_lcd esp_rom esp_system
    EMBED_FILES "maru_frames.bin" "maru_motion.bin")


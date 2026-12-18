#pragma once
#include <stdbool.h>
#include <stdint.h>
#include <time.h>


typedef struct {
    uint32_t version;
    int32_t utc_minutes;
    int32_t latitude_e2, longitude_e2;
    uint8_t weather;
    char ssid[33], password[64];
} settings_t;

#ifdef ESP_PLATFORM
#include "esp_err.h"
esp_err_t settings_load(settings_t *settings);
esp_err_t settings_save(const settings_t *settings);
#endif
typedef enum { BAD_REQUEST, SYNC_CLOCK, UPDATE, RESET_SETTINGS } change_t;
change_t settings_decode(const char *json, settings_t *next, time_t *utc);


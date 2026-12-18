#pragma once
#include <time.h>
#include <stdbool.h>
#include <stdint.h>

enum { FORECAST_HOURS = 96 };
typedef struct {
    time_t start, stamp;
    uint8_t count;
    int8_t code[FORECAST_HOURS], temp[FORECAST_HOURS], day[FORECAST_HOURS];
} forecast_t;

bool forecast_parse(const char *text, time_t now, forecast_t *out);
int forecast_slot(const forecast_t *data, time_t when);

